"""Exercise CI startup gates offline, without sleeping or contacting Maven."""

import os
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class StartupTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.cwd = Path(temp.name)
        self.stub('sleep', 'exit 0')
        self.stub('mvnw', 'echo "$@" >> calls; test $(wc -l < calls) -ge "$READY"')
        self.stub('curl', '''
            test "$2" = --max-time && test "$3" -gt 0 && test "$3" -le 180 || exit 2
            echo "$1 $4" >> calls
            test "$3" -ge "${RESPONSE_SECONDS:-0}" || exit 28
            test $(wc -l < calls) -ge "$READY"
        ''')
        (self.cwd / 'backend.log').write_text('startup detail\n')

    def stub(self, name, body):
        path = self.cwd / name
        path.write_text('#!/bin/sh\n' + body + '\n')
        path.chmod(0o755)

    def check(self, script, args, ready, status, error, calls):
        result = subprocess.run(
            ['bash', str(ROOT / script), *args], cwd=self.cwd, timeout=5,
            env=dict(os.environ, PATH=f"{self.cwd}:{os.environ['PATH']}", READY=str(ready)),
            capture_output=True, text=True, check=False,
        )
        self.assertEqual((result.returncode, result.stdout, result.stderr), (status, '', error))
        path = self.cwd / 'calls'
        self.assertEqual(path.read_text().splitlines() if path.exists() else [], calls)

    def test_bootstrap_retry(self):
        self.check('backend/docker/bootstrap-maven.sh', [], 2, 0,
                   'Maven bootstrap failed (1/3); retrying\n', ['--version'] * 2)

    def test_bootstrap_exhaustion(self):
        self.check('backend/docker/bootstrap-maven.sh', [], 4, 1,
                   'Maven bootstrap failed (1/3); retrying\n'
                   'Maven bootstrap failed (2/3); retrying\n'
                   'Maven bootstrap failed after 3 attempts\n', ['--version'] * 3)

    def readiness(self, ready, attempts, error='', pid=None):
        self.check('tools/ci/wait-backend.sh', [str(pid or os.getpid())], ready,
                   int(bool(error)), error,
                   ['-sf http://localhost:8080/api/lodgings'] * attempts)

    def test_four_second_response(self):
        from unittest.mock import patch
        with patch.dict(os.environ, RESPONSE_SECONDS='4'):
            self.readiness(1, 1)

    def test_immediate(self):
        self.readiness(1, 1)

    def test_stalled_first_request_leaves_time_for_retry(self):
        self.stub('curl', '''
            echo "$1 $4" >> calls
            if test "$(wc -l < calls)" -eq 1; then
                echo "$3" > first_timeout
                exit 28
            fi
        ''')
        self.readiness(2, 2)
        self.assertEqual((self.cwd / 'first_timeout').read_text(), '10\n')

    def test_deadline_caps_last_request_and_sleep_then_stops(self):
        from unittest.mock import patch

        # Unsetting Bash's special SECONDS makes it a deterministic clock.
        # Run both doubles in the same shell so elapsed time survives each call.
        clock = self.cwd / 'clock.bash'
        clock.write_text('''
            unset SECONDS
            SECONDS=175
            curl() {
                echo "curl $*" >> calls
                SECONDS=$((SECONDS + 4))
                return 28
            }
            sleep() {
                echo "sleep $1" >> calls
                SECONDS=$((SECONDS + $1))
            }
        ''')
        with patch.dict(os.environ, BASH_ENV=str(clock)):
            self.check('tools/ci/wait-backend.sh', [str(os.getpid())], 0, 1,
                       'Backend never became ready:\nBackend not ready within 180 seconds\nstartup detail\n',
                       ['curl -sf --max-time 5 http://localhost:8080/api/lodgings', 'sleep 1'])

    def test_slow_start(self):
        self.readiness(45, 45)

    def test_exited(self):
        self.readiness(1, 0, 'Backend never became ready:\nBackend exited before readiness\nstartup detail\n', 99999999)

    def test_timeout(self):
        self.readiness(61, 60, 'Backend never became ready:\nBackend not ready after 60 probes\nstartup detail\n')
