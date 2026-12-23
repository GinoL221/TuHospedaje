// @ts-check
const { test, expect } = require('../fixtures/fixtures');

// Every API answer is simulated; the browser provides the real scrolling.
const lodging = (id) => ({
  id,
  name: `Alojamiento ${id}`,
  city: 'Salta',
  country: 'Argentina',
  description: 'Alojamiento de prueba.',
  price: 100000,
  imageUrls: [],
  features: [],
  policies: [],
  averageRating: 4,
  ratingCount: 2,
});
const results = Array.from({ length: 12 }, (_, index) => lodging(index + 1));
const categories = ['Cabaña', 'Hotel', 'Hostel', 'Glamping'].map((name, index) => ({
  id: index + 1,
  name,
  icon: 'hotel',
}));

test.describe('Returning from a lodging to the search', () => {
  for (const lateCategories of [false, true]) {
    test(`keeps the chosen result in place${lateCategories ? ' when categories load last' : ''}`, async ({ page }) => {
      let releaseCategories = () => {};
      let categoriesReady = Promise.resolve();
      await page.route(/\/api\//, async (route) => {
        const path = new URL(route.request().url()).pathname;
        const json = (body, status = 200) =>
          route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
        if (path.includes('/auth/')) return json({}, 401);
        if (path.endsWith('/categories')) {
          await categoriesReady;
          return json(categories);
        }
        if (path.endsWith('/lodgings/search')) {
          return json({ lodgings: results, totalItems: 12, catalogItems: 38, totalPages: 1, currentPage: 0 });
        }
        if (/\/lodgings\/\d+$/.test(path)) return json(lodging(9));
        if (path.endsWith('/lodgings/recommendations')) {
          return json({ lodgings: [], currentPage: 0, totalPages: 0, revision: 'r' });
        }
        return json([]);
      });

      await page.goto('/?city=Salta');
      await expect(page.locator('.category-tag')).toHaveCount(4);
      const card = page.locator('a.hotel-card-link', { hasText: 'Alojamiento 9' });
      await card.scrollIntoViewIfNeeded();
      const top = () => card.evaluate((element) => Math.round(element.getBoundingClientRect().top));
      const before = await top();
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

      await card.click();
      // The cards also have headings: wait until the search page is gone.
      await expect(page).toHaveURL(/\/lodgings\/9$/);
      await expect(card).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Alojamiento 9' })).toBeVisible();
      if (lateCategories) {
        categoriesReady = new Promise((resolve) => (releaseCategories = () => resolve(undefined)));
      }
      await page.goBack();
      await expect(card).toBeFocused();
      // Let the results be painted first: the browser only keeps the scroll
      // anchored to content that was already on screen.
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      releaseCategories();
      await expect(page.locator('.category-tag')).toHaveCount(4);

      await expect.poll(async () => Math.abs((await top()) - before)).toBeLessThanOrEqual(5);
      await expect(card).toBeFocused();
    });
  }
});
