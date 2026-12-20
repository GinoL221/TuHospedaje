#!/usr/bin/env bash
set -eu

pid=${1:?Expected backend PID}
fail() {
    echo "Backend never became ready:" >&2
    echo "$1" >&2
    tail -n 200 backend.log >&2
    exit 1
}

# Allow cold Maven starts, but don't spend the entire budget on a dead JVM.
for ((probe = 1; probe <= 60; probe++)); do
    kill -0 "$pid" 2>/dev/null || fail "Backend exited before readiness"
    # Allow slow responses without losing the whole budget to a stalled probe.
    remaining=$((180 - SECONDS))
    ((remaining > 0)) || fail "Backend not ready within 180 seconds"
    timeout=$((remaining < 10 ? remaining : 10))
    if curl -sf --max-time "$timeout" http://localhost:8080/api/lodgings > /dev/null; then
        exit 0
    fi
    remaining=$((180 - SECONDS))
    if ((probe < 60 && remaining > 0)); then
        sleep "$((remaining < 3 ? remaining : 3))"
    fi
done
fail "Backend not ready after 60 probes"
