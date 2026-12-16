// @ts-check
const { test, expect } = require('../fixtures/fixtures');
const AdminLodgingsPage = require('../pages/AdminLodgingsPage');

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const ALLOWED_HTTPS = 'https://example.com/e2e-lodging.png';
const BASE = {
  description: 'E2E real image lodging', address: '123 Test Street', city: 'Test City',
  country: 'Test Country', phoneNumber: '+1234567890', pricePerNight: 45000.5, maxGuests: 5,
};
const UPLOAD_URL = /^(?:http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?)?\/uploads\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(?:png|jpe?g|gif|webp)$/;
const CANONICAL = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/canonical-lodging-images\/[^\s?#]+$/;

function apiOrigin() {
  return new URL(process.env.API_BASE_URL || `http://localhost:${process.env.E2E_BACKEND_PORT || '8080'}`).origin;
}

function fields(suffix) {
  const token = `${Date.now()}-${suffix}`;
  return { ...BASE, name: `e2e-lodg-img-${token}`, email: `e2e-lodging-img-${token}@test.com` };
}

async function bodyOf(response) {
  const text = await response.text();
  try { return { text, json: JSON.parse(text) }; } catch { return { text, json: null }; }
}

test.describe('Admin › Lodging image URLs', () => {
  test.describe.configure({ timeout: 60_000 });
  /** @type {AdminLodgingsPage} */
  let lodgingsPage;
  /** @type {Set<number|string>} */ let createdIds;

  test.beforeEach(async ({ adminUser }) => {
    await expect(adminUser.page.locator('[data-testid="admin-nav-lodgings"]')).toBeVisible();
    lodgingsPage = new AdminLodgingsPage(adminUser.page);
    createdIds = new Set();
    await lodgingsPage.goto();
  });

  test.afterEach(async () => {
    if (!lodgingsPage || !createdIds?.size) return;
    const modal = lodgingsPage.page.locator('[data-testid="admin-modal"]');
    if (await modal.isVisible()) {
      await lodgingsPage.cancel();
      const yes = lodgingsPage.page.locator('[data-testid="confirm-cancel-yes"]');
      await yes.waitFor({ state: 'visible', timeout: 1_000 }).catch(() => {});
      if (await yes.isVisible()) await yes.click();
    }
    await lodgingsPage.cleanupCreatedLodgings([...createdIds]);
  });

  test('uploads a real photo, keeps those bytes after reload, and edits the lodging', async ({ adminUser }) => {
    const { page } = adminUser;
    const lodging = fields('upload');
    await lodgingsPage.openAddForm();
    for (const [name, value] of Object.entries(lodging)) await lodgingsPage.fillField(name, String(value));
    const uploadPromise = page.waitForResponse((response) =>
      response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/upload');
    await page.locator('#imageUpload').setInputFiles({ name: 'e2e-real-lodging.png', mimeType: 'image/png', buffer: PNG });
    const upload = await uploadPromise;
    expect(upload.ok(), `upload HTTP ${upload.status()}`).toBe(true);
    const uploadUrl = (await upload.json()).url;
    expect(uploadUrl).toMatch(UPLOAD_URL);
    expect(uploadUrl).not.toBe(ALLOWED_HTTPS);
    await page.locator('.btn-upload', { hasText: 'Subir imagen' }).waitFor();
    const createPromise = page.waitForResponse((response) =>
      response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/lodgings');
    await lodgingsPage.save();
    const createdRes = await createPromise;
    const created = await bodyOf(createdRes);
    expect(createdRes.status(), created.text).toBe(201);
    createdIds.add(created.json.id);
    expect(createdRes.request().postDataJSON().imageUrls).toEqual([uploadUrl]);
    expect(created.json.imageUrls).toEqual([uploadUrl]);
    const origin = new URL(upload.url()).origin;
    const expectBytes = async (url) => {
      const image = await page.request.get(url.startsWith('/') ? `${origin}${url}` : url);
      expect(image.ok(), `${url} HTTP ${image.status()}`).toBe(true);
      expect((image.headers()['content-type'] || '').toLowerCase()).toContain('image/png');
      expect(Buffer.compare(await image.body(), PNG)).toBe(0);
    };
    await expectBytes(uploadUrl);
    await page.reload();
    const listed = page.waitForResponse((response) =>
      response.request().method() === 'GET' && new URL(response.url()).pathname === '/api/lodgings/admin');
    await lodgingsPage.goto();
    await listed;
    expect((await (await page.request.get(`${origin}/api/lodgings/${created.json.id}`)).json()).imageUrls).toEqual([uploadUrl]);
    await expectBytes(uploadUrl);
    const updatedName = lodging.name.replace('e2e-lodg-img-', 'e2e-lodg-img-updated-');
    await lodgingsPage.findCreatedRow(created.json.id);
    const updatePromise = page.waitForResponse((response) => response.request().method() === 'PUT'
      && new URL(response.url()).pathname === `/api/lodgings/${created.json.id}`);
    await lodgingsPage.editRow(created.json.id);
    await expect(page.locator('.image-preview-item img').first()).toHaveAttribute('src', uploadUrl);
    await lodgingsPage.fillField('name', updatedName);
    await lodgingsPage.save();
    const updateRes = await updatePromise;
    const update = await bodyOf(updateRes);
    expect(updateRes.status(), update.text).toBe(200);
    expect(updateRes.request().postDataJSON().imageUrls).toEqual([uploadUrl]);
    expect(update.json).toMatchObject({ name: updatedName, imageUrls: [uploadUrl] });
    await expectBytes(uploadUrl);
  });

  test('PUTs canonical demo HTTP URLs onto a disposable lodging', async ({ adminUser }) => {
    const { page } = adminUser;
    const origin = apiOrigin();
    const catalog = await page.request.get(`${origin}/api/lodgings/search?page=0&size=100`);
    expect(catalog.ok()).toBe(true);
    const seed = (await catalog.json()).lodgings.find((lodging) => !String(lodging.name || '').startsWith('e2e-')
      && Array.isArray(lodging.imageUrls) && lodging.imageUrls.length > 0
      && lodging.imageUrls.every((url) => CANONICAL.test(url)));
    expect(seed, 'seeded canonical HTTP image URLs').toBeTruthy();
    const lodging = fields('canonical');
    const create = await lodgingsPage.createLodging(lodging);
    const created = await bodyOf(create);
    expect(create.status(), created.text).toBe(201);
    createdIds.add(created.json.id);
    expect(String(created.json.id)).not.toBe(String(seed.id));
    expect(created.json.imageUrls).toEqual([ALLOWED_HTTPS]);
    const xsrf = (await page.context().cookies()).find((cookie) => cookie.name === 'XSRF-TOKEN');
    expect(xsrf?.value, 'XSRF-TOKEN').toBeTruthy();
    const updatedName = lodging.name.replace('e2e-lodg-img-', 'e2e-lodg-img-updated-');
    const update = await page.context().request.put(`${origin}/api/lodgings/${created.json.id}`, {
      headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': xsrf.value },
      data: { ...lodging, name: updatedName, imageUrls: seed.imageUrls, categoryId: null, featureIds: [], policyIds: [] },
    });
    const updated = await bodyOf(update);
    expect(update.status(), updated.text).toBe(200);
    expect(updated.json).toMatchObject({ name: updatedName, imageUrls: seed.imageUrls });
    expect((await (await page.request.get(`${origin}/api/lodgings/${created.json.id}`)).json()).imageUrls).toEqual(seed.imageUrls);
    const seedBody = await (await page.request.get(`${origin}/api/lodgings/${seed.id}`)).json();
    expect(seedBody.name).toBe(seed.name);
    expect(seedBody.imageUrls).toEqual(seed.imageUrls);
  });
});
