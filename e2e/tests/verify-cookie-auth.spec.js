// @ts-check
const { test, expect } = require('@playwright/test');

const FRONTEND = (
  process.env.BASE_URL || `http://localhost:${process.env.E2E_FRONTEND_PORT || '5173'}`
).replace(/\/+$/, '');
const BACKEND = (
  process.env.API_BASE_URL || `http://localhost:${process.env.E2E_BACKEND_PORT || '8080'}`
)
  .replace(/\/+$/, '')
  .replace(/\/api$/, '');
const EMAIL    = 'admin@tuhospedaje.com';
const PASS     = process.env.TEST_ADMIN_PASSWORD;
if (!PASS) throw new Error('TEST_ADMIN_PASSWORD must be set');

async function loginViaUI(page) {
  await page.goto(`${FRONTEND}/login`);
  await page.locator('input[name="email"]').fill(EMAIL);
  const password = page.locator('input[name="password"]');
  await expect(password).toBeVisible();
  await expect(password).toBeEditable();
  await password.evaluate((input, value) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, PASS);
  try {
    await page.locator('button[type="submit"]').click();
  } finally {
    // A rejected login leaves the form visible in Playwright's error context.
    await password.evaluateAll(inputs => { for (const input of inputs) input.value = ''; });
  }
  await page.waitForURL(`${FRONTEND}/`);
}

test.use({ trace: 'off', screenshot: 'off', video: 'off' });
test.afterEach(async ({ page }) => {
  // Clear a controlled value restored by a failed login before error snapshots.
  await page.locator('input[name="password"]').evaluateAll(inputs => {
    for (const input of inputs) input.value = '';
  });
});

test.describe('jwt-cookie-storage — browser verification', () => {

  // ── 1. Login: Set-Cookie present, no token in body ──────────────────────
  test('login sets ACCESS_TOKEN cookie and returns no token in body', async ({ page, context }) => {
    let loginResponse;
    page.on('response', res => {
      if (res.url().includes('/api/auth/login')) loginResponse = res;
    });

    await loginViaUI(page);

    expect(loginResponse, 'no login response captured').toBeTruthy();
    expect(loginResponse.status()).toBe(200);

    const body = await loginResponse.json();
    expect(!('token' in body), 'login body must not contain token').toBe(true);
    expect(!('accessToken' in body), 'login body must not contain accessToken').toBe(true);

    const cookies = await context.cookies();
    const accessToken = cookies.find(c => c.name === 'ACCESS_TOKEN');
    expect(Boolean(accessToken), 'ACCESS_TOKEN cookie must exist').toBe(true);
    expect(accessToken.httpOnly === true, 'must be httpOnly').toBe(true);
    expect(accessToken.value.length).toBeGreaterThan(10);
  });

  // ── 2. Reload: session persists via /me ─────────────────────────────────
  test('session survives page reload via /me', async ({ page }) => {
    await loginViaUI(page);

    const logoutButton = page.getByRole('button', { name: 'Cerrar sesión', exact: true });
    await expect(logoutButton).toBeVisible();

    const homeUrl = `${FRONTEND}/`;
    const meUrl = new URL('/api/auth/me', BACKEND);
    let reloadNavigationSeen = false;
    let reloadDocumentReady = false;
    const meRequests = new Set();

    const onRequest = request => {
      if (request.isNavigationRequest() && request.method() === 'GET' &&
          request.url() === homeUrl && request.frame() === page.mainFrame()) {
        reloadNavigationSeen = true;
      }

      const requestUrl = new URL(request.url());
      if (reloadDocumentReady && request.method() === 'GET' &&
          requestUrl.origin === meUrl.origin && requestUrl.pathname === meUrl.pathname &&
          request.frame() === page.mainFrame()) {
        meRequests.add(request);
      }
    };
    const onFrameNavigated = frame => {
      if (reloadNavigationSeen && frame === page.mainFrame() && frame.url() === homeUrl) {
        reloadDocumentReady = true;
      }
    };

    page.on('request', onRequest);
    page.on('framenavigated', onFrameNavigated);

    const meResponsePromise = page.waitForResponse(response => meRequests.has(response.request()));
    try {
      const [meResponse] = await Promise.all([
        meResponsePromise,
        page.reload({ waitUntil: 'domcontentloaded' }),
      ]);

      expect(meResponse.status()).toBe(200);
      const body = await meResponse.json();
      expect(body.email === EMAIL, '/me must return the logged-in email').toBe(true);
      await expect(logoutButton).toBeVisible();
      expect(page.url()).toBe(homeUrl);
    } finally {
      page.off('request', onRequest);
      page.off('framenavigated', onFrameNavigated);
    }
  });

  // ── 3. Logout: cookie cleared by backend ────────────────────────────────
  // Note: headless Chromium doesn't expose cookies from localhost:8080 in
  // document.cookie at localhost:5173 (cross-port limitation). The frontend's
  // getCsrfToken() reads document.cookie, so the UI logout button gets a 403
  // in headless. We bypass this by injecting the XSRF token directly from
  // Playwright's cookie store, which has full cross-port visibility.
  // This exercises the real backend behavior: POST /auth/logout clears the cookie.
  test('logout clears the ACCESS_TOKEN cookie', async ({ page, context }) => {
    await loginViaUI(page);

    const before = await context.cookies();
    expect(before.some(c => c.name === 'ACCESS_TOKEN'), 'must have cookie before logout').toBe(true);

    const xsrf = before.find(c => c.name === 'XSRF-TOKEN');
    expect(Boolean(xsrf), 'XSRF-TOKEN must exist after login').toBe(true);

    // Call logout directly with the CSRF token injected from Playwright's cookie store
    const logoutStatus = await page.evaluate(async ({ backendUrl, xsrfValue }) => {
      const res = await fetch(`${backendUrl}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-XSRF-TOKEN': xsrfValue,
        },
      });
      return res.status;
    }, { backendUrl: BACKEND, xsrfValue: xsrf.value });

    expect(logoutStatus, 'logout must return 204 No Content').toBe(204);

    const after = await context.cookies();
    const token = after.find(c => c.name === 'ACCESS_TOKEN');

    const cleared = !token || token.value === '' ||
      (token.expires !== -1 && token.expires < Date.now() / 1000);
    expect(cleared, 'ACCESS_TOKEN must be cleared after logout').toBe(true);
  });

  // ── 4. CSRF: mutating request without header → 403 ──────────────────────
  test('mutating request without CSRF header is rejected with 403', async ({ page, context }) => {
    await loginViaUI(page);

    const cookies = await context.cookies();
    const xsrf = cookies.find(c => c.name === 'XSRF-TOKEN');
    expect(Boolean(xsrf), 'XSRF-TOKEN cookie must exist').toBe(true);

    // POST without X-XSRF-TOKEN header — cookie IS sent, header is omitted
    const statusNoHeader = await page.evaluate(async ({ backendUrl }) => {
      const res = await fetch(`${backendUrl}/api/favorites/1`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      return res.status;
    }, { backendUrl: BACKEND });
    expect(statusNoHeader, `expected 403, got ${statusNoHeader}`).toBe(403);

    // POST with deliberately wrong CSRF token
    const statusWrongToken = await page.evaluate(async ({ backendUrl }) => {
      const res = await fetch(`${backendUrl}/api/favorites/1`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-XSRF-TOKEN': 'tampered-token',
        },
      });
      return res.status;
    }, { backendUrl: BACKEND });
    expect(statusWrongToken, `expected 403, got ${statusWrongToken}`).toBe(403);
  });
});
