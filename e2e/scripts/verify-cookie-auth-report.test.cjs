'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const source = path.resolve(__dirname, '..');
const { randomUUID } = require('node:crypto');
const [password, access, xsrf] = [randomUUID(), randomUUID(), randomUUID()];
const markers = [password, access, xsrf];
const files = [
  'package.json', 'playwright.config.js', 'tests/verify-cookie-auth.spec.js',
  'tests/auth.setup.js', 'fixtures/fixtures.js', 'pages/BasePage.js',
  'pages/LoginPage.js', 'pages/HomePage.js', 'pages/RegisterPage.js',
];

// A separate synthetic server allows the Playwright child to run synchronously.
const serverSource = `
const http = require('node:http');
const fs = require('node:fs');
const html = \`<!doctype html><form><input name="email"><input name="password" type="password"><button type="submit">Login</button></form><script>
const form = document.querySelector('form');
form.onsubmit = async e => { e.preventDefault(); const submittedPassword = form.password.value; const r = await fetch('/api/auth/login', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({password:submittedPassword})}); if(r.ok) { history.replaceState(null,'','/'); document.body.innerHTML='<button>Cerrar sesión</button>'; } else { setTimeout(() => { form.password.value = submittedPassword; }, 50); } };
</script>\`;
http.createServer((req,res) => {
 let data=''; req.on('data', d => data += d); req.on('end', () => {
  const json=(status,body,headers={})=>{res.writeHead(status,{'Content-Type':'application/json',...headers});res.end(body === null ? '' : JSON.stringify(body));};
  if(req.url==='/api/auth/login') {
   if(JSON.parse(data).password !== process.env.TEST_ADMIN_PASSWORD) return json(400,{});
   fs.appendFileSync(process.env.LOGIN_LOG, 'login\\n');
   if(process.env.REJECT_LOGIN === '1') return json(401,{});
   return json(200,{}, {'Set-Cookie':['ACCESS_TOKEN=' + process.env.PROBE_ACCESS + '; Path=/; HttpOnly','XSRF-TOKEN=' + process.env.PROBE_XSRF + '; Path=/']});
  }
  if(req.url==='/api/auth/me') return json(200,{email:'admin@tuhospedaje.com'});
  if(req.url==='/api/auth/logout') return json(204,null,{'Set-Cookie':'ACCESS_TOKEN=; Path=/; Max-Age=0; HttpOnly'});
  if(req.url.startsWith('/api/favorites')) return json(403,{});
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
  res.end(req.url==='/login' ? html : req.url==='/admin' ? '<div data-testid="admin-nav-dashboard">Admin</div>' : '<button>Cerrar sesión</button><script>setTimeout(() => fetch("/api/auth/me"), 50)</script>');
 });
}).listen(0,'127.0.0.1',function(){fs.writeFileSync(process.env.PORT_FILE,String(this.address().port));});
`;

// Scan plain files, ZIP entries (including traces), and embedded HTML report ZIPs.
const scanner = `
import base64, io, os, re, sys, zipfile
root, markers = sys.argv[1], [value.encode() for value in sys.argv[2:]]
hits = []
def scan(name, data):
    if any(marker in data for marker in markers): hits.append(name)
    if data.startswith(b'PK\\x03\\x04'):
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            for entry in z.namelist(): scan(name + '!' + entry, z.read(entry))
    for value in re.findall(rb'data:application/zip;base64,([A-Za-z0-9+/=]+)', data):
        scan(name + '!embedded', base64.b64decode(value))
for directory in ('test-results', 'playwright-report'):
    for parent, dirs, files in os.walk(os.path.join(root, directory)):
        for f in files:
            p = os.path.join(parent, f)
            with open(p, 'rb') as stream: scan(os.path.relpath(p, root), stream.read())
if hits:
    print('credential present in report artifacts:', len(hits))
    sys.exit(1)
`;

async function probe(kind, rejected) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-report-probe-'));
  let server;
  try {
    for (const file of files) {
      const target = path.join(dir, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(path.join(source, file), target);
    }
    fs.symlinkSync(path.join(source, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
    fs.writeFileSync(path.join(dir, 'server.cjs'), serverSource);
    fs.writeFileSync(path.join(dir, 'scan.py'), scanner);
    const env = { PATH: process.env.PATH, HOME: process.env.HOME, TEST_ADMIN_PASSWORD: password,
      TEST_USER_EMAIL: 'synthetic-user@example.test', TEST_USER_PASSWORD: password,
      PROBE_ACCESS: access, PROBE_XSRF: xsrf,
      REJECT_LOGIN: rejected ? '1' : '0', PORT_FILE: path.join(dir, 'port'), LOGIN_LOG: path.join(dir, 'logins'),
      ...(process.env.PLAYWRIGHT_BROWSERS_PATH ? { PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH } : {}) };
    server = spawn(process.execPath, ['server.cjs'], { cwd: dir, env, stdio: 'ignore' });
    for (let i = 0; i < 100 && !fs.existsSync(env.PORT_FILE); i++) {
      if (server.exitCode !== null) throw new Error('synthetic server exited unexpectedly');
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.ok(fs.existsSync(env.PORT_FILE), 'synthetic server did not start');
    env.BASE_URL = `http://127.0.0.1:${fs.readFileSync(env.PORT_FILE, 'utf8')}`;
    env.API_BASE_URL = env.BASE_URL;
    const args = [require.resolve('@playwright/test/cli'), 'test', kind === 'cookie' ? 'verify-cookie-auth.spec.js' : 'auth.setup.js',
      `--project=${kind === 'cookie' ? 'chromium' : 'setup'}`, '--no-deps', '--workers=1', '--retries=0', '--timeout=3500'];
    if (kind !== 'cookie') args.push('--grep', `authenticate ${kind}`);
    const run = spawnSync(process.execPath, args, { cwd: dir, env, encoding: 'utf8', timeout: 60000 });
    assert.ifError(run.error);
    assert.equal(run.status, rejected ? 1 : 0, `unexpected Playwright exit for ${kind}/${rejected}`);
    const logins = fs.existsSync(env.LOGIN_LOG) ? fs.readFileSync(env.LOGIN_LOG, 'utf8').trim().split('\n').length : 0;
    assert.equal(logins, kind === 'cookie' ? 4 : 1, 'all expected logins must submit the synthetic password');
    assert.ok(!markers.some(value => (run.stdout + run.stderr).includes(value)), 'credential appeared in console output');
    assert.ok(fs.existsSync(path.join(dir, 'playwright-report', 'index.html')), 'HTML report missing');
    if (rejected) {
      const findContexts = directory => fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const p = path.join(directory, entry.name);
        return entry.isDirectory() ? findContexts(p) : entry.name === 'error-context.md' ? [p] : [];
      });
      assert.ok(findContexts(path.join(dir, 'test-results')).length, 'failure error context missing');
    }
    const scan = spawnSync('python3', ['-I', path.join(dir, 'scan.py'), dir, ...markers], { encoding: 'utf8' });
    assert.ifError(scan.error);
    assert.equal(scan.status, 0, scan.stdout || scan.stderr);
  } finally {
    if (server && server.exitCode === null) { server.kill(); await new Promise(resolve => server.once('exit', resolve)); }
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

for (const kind of ['cookie', 'admin', 'user']) {
  for (const rejected of [false, true]) {
    test(`${kind} ${rejected ? 'rejected' : 'successful'} login keeps password out of real reports`, async () => {
      await probe(kind, rejected);
    });
  }
}
