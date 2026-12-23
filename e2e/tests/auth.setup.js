// @ts-check
const fs = require('node:fs');
const { test: setup, expect } = require('@playwright/test');
const LoginPage = require('../pages/LoginPage');
const {
  AUTH_DIR,
  ADMIN_STORAGE_STATE,
  USER_STORAGE_STATE,
  resolveAdminCredentials,
  resolveUserCredentials,
} = require('../fixtures/fixtures');

// Authentication requests and DOM snapshots contain credentials. Keep this
// restriction local to the two setup tests, not the rest of the suite.
setup.use({ trace: 'off', screenshot: 'off', video: 'off' });
setup.afterEach(async ({ page }) => {
  // A failed React login can restore its controlled value after submission.
  await page.locator('input[name="password"]').evaluateAll(inputs => {
    for (const input of inputs) input.value = '';
  });
});

fs.mkdirSync(AUTH_DIR, { recursive: true });

setup('authenticate admin', async ({ page }) => {
  fs.rmSync(ADMIN_STORAGE_STATE, { force: true });
  const { email, password } = resolveAdminCredentials();

  const loginPage = new LoginPage(page);
  await loginPage.open('/login');
  await loginPage.login(email, password);

  await page.waitForURL(url => !/\/login$/.test(url.href));
  await page.goto('/admin');
  await expect(page.locator('[data-testid="admin-nav-dashboard"]')).toBeVisible();

  await page.context().storageState({ path: ADMIN_STORAGE_STATE });
});

setup('authenticate user', async ({ page }) => {
  fs.rmSync(USER_STORAGE_STATE, { force: true });
  const { email, password } = resolveUserCredentials();

  setup.skip(
    !email || !password,
    'Set TEST_USER_EMAIL and TEST_USER_PASSWORD to generate user storageState',
  );

  const loginPage = new LoginPage(page);
  await loginPage.open('/login');
  await loginPage.login(email, password);

  await page.waitForURL(url => !/\/login$/.test(url.href));
  await page.waitForURL('/');

  const cookies = await page.context().cookies();
  expect(
    cookies.some((cookie) => cookie.name === 'ACCESS_TOKEN'),
    'Expected ACCESS_TOKEN cookie after user login',
  ).toBe(true);

  await page.context().storageState({ path: USER_STORAGE_STATE });
});
