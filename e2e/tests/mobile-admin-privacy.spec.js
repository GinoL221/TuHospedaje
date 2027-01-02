// @ts-check
const { test, expect } = require('../fixtures/fixtures');
const { protectLoginReports } = require('../fixtures/report-privacy');

protectLoginReports(test);

// WU3/US-9.2-S3: the mobile/touch admin-unavailable state must appear
// (instead of a broken/partial admin layout) at narrow, touch-capable
// viewports, and must be accessible for a direct/deep-link visit.
test.describe('Mobile shell — Admin unavailable state', () => {
  test.use({ hasTouch: true });

  test.describe('at 320px', () => {
    test.use({ viewport: { width: 320, height: 844 } });

    test('shows an accessible, focused unavailable message instead of the admin shell', async ({ page, loginPage }) => {
      // Not the `adminUser` fixture: that fixture itself asserts the full
      // desktop admin shell renders, which never happens under touch+narrow
      // viewport — the exact condition this test verifies.
      const email = process.env.TEST_ADMIN_EMAIL || 'admin@tuhospedaje.com';
      const password = process.env.TEST_ADMIN_PASSWORD || 'Admin1';
      await loginPage.open('/login');
      await loginPage.login(email, password);
      await page.waitForURL('/');
      // Leaving while Home still loads its modules cancels them, and WebKit
      // sometimes breaks on that navigation.
      await expect(page.getByRole('heading', { name: 'Recomendaciones' })).toBeVisible();

      await page.goto('/administración');
      const mainBlock = page.locator('main.admin-mobile-block');
      const status = mainBlock.locator('[role="status"]');
      await expect(status).toBeVisible();
      const heading = status.getByRole('heading', {
        level: 1,
        name: 'Panel no disponible en móvil',
      });
      await expect(heading).toBeVisible();
      await expect(heading).toBeFocused();
      await expect(page.locator('[data-testid="admin-nav-dashboard"]')).toHaveCount(0);
      const viewport = await page.evaluate(() => ({
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
      }));
      expect(viewport.scrollWidth).toBeLessThanOrEqual(viewport.clientWidth);
    });
  });
});
