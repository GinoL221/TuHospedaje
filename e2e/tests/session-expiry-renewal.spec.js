// @ts-check
const { test, expect } = require('../fixtures/fixtures');

// Real backend, no route mocks. Each test registers its own user, so logging in
// or rotating tokens here never touches the shared storageState sessions.
//
// By default expiry is what the browser does when Max-Age passes: only the
// ACCESS_TOKEN cookie goes away. To wait for a natural expiry instead, start the
// backend with a short APP_JWT_EXPIRATION and pass the same value (ms) in
// E2E_ACCESS_TTL_MS.
const naturalTtlMs = Number(process.env.E2E_ACCESS_TTL_MS || 0);

const hasAccessCookie = async (context) =>
  (await context.cookies()).some((cookie) => cookie.name === 'ACCESS_TOKEN');

const isApi = (url) => new URL(url).pathname.startsWith('/api/');

// Returns once Home has loaded and no API request is in flight. `networkidle`
// is not enough: it does not wait again after a client-side navigation.
async function registerAndSettle(page, registerPage) {
  const pending = new Set();
  page.on('request', (request) => isApi(request.url()) && pending.add(request));
  page.on('requestfinished', (request) => pending.delete(request));
  page.on('requestfailed', (request) => pending.delete(request));
  const favoritesLoaded = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/favorites' && response.ok(),
  );
  await registerPage.open('/register');
  await registerPage.register({
    firstName: 'Expiry',
    lastName: 'Runner',
    email: `e2e_expiry_${Date.now()}_${Math.random().toString(36).slice(2)}@test.com`,
    password: 'Test1234',
  });
  await page.waitForURL('/');
  await expect(page.getByRole('heading', { name: 'Recomendaciones' })).toBeVisible();
  await favoritesLoaded;
  await expect.poll(() => pending.size).toBe(0);
}

async function expireAccessToken(page) {
  if (!naturalTtlMs) {
    await page.context().clearCookies({ name: 'ACCESS_TOKEN' });
  } else {
    await expect
      .poll(() => hasAccessCookie(page.context()), { timeout: naturalTtlMs + 10_000 })
      .toBe(false);
  }
  expect(await hasAccessCookie(page.context())).toBe(false);
}

const protectedPages = [
  { link: 'Favoritos', path: '/favorites', api: '/api/favorites', heading: 'Mis favoritos' },
  { link: 'Mis reservas', path: '/my-reservations', api: '/api/reservations/my', heading: 'Mis reservas' },
];

test.describe('Expired access token with a valid refresh token', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop header navigation');
  if (naturalTtlMs) test.setTimeout(naturalTtlMs + 60_000);

  for (const { link, path, api, heading } of protectedPages) {
    test(`renews the session when ${path} is the first request after expiry`, async ({
      page,
      registerPage,
    }) => {
      await registerAndSettle(page, registerPage);
      await expireAccessToken(page);

      const traffic = [];
      page.on('response', (response) => {
        if (!isApi(response.url())) return;
        const { pathname } = new URL(response.url());
        traffic.push(`${response.request().method()} ${pathname} ${response.status()}`);
      });

      // Client-side navigation: a full load would renew through /auth/me first.
      await page.getByRole('link', { name: link, exact: true }).click();

      const rejected = `GET ${api} 401`;
      const replayed = `GET ${api} 200`;
      const refresh = 'POST /api/auth/refresh 200';
      await expect.poll(() => traffic[0]).toBe(rejected);
      await expect.poll(() => traffic).toContain(replayed);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();

      expect(traffic.filter((entry) => entry.includes('/api/auth/'))).toEqual([refresh]);
      expect(traffic.indexOf(refresh)).toBeLessThan(traffic.indexOf(replayed));
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
      await expect(page.getByRole('alert')).toHaveCount(0);
      expect(await hasAccessCookie(page.context())).toBe(true);
    });
  }
});
