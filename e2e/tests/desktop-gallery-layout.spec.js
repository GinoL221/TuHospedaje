// @ts-check
const path = require("node:path");
const { isLodgingFallback } = require("../fixtures/lodging-fallback");
const { test, expect } = require("@playwright/test");

// Local, decodable bytes for every fixture image, so no test depends on the network.
const FIXTURE_IMAGE = path.join(__dirname, "..", "fixtures", "gallery-image.png");

const lodging = {
  id: 6,
  name: "Hotel de prueba local",
  city: "Buenos Aires",
  country: "Argentina",
  pricePerNight: 120,
  imageUrls: Array.from(
    { length: 5 },
    (_, index) => `/src/assets/images/hotel${index + 1}.jpg`,
  ),
  description: "Alojamiento local para verificar la galería.",
  features: [],
};

async function mockLodging(page) {
  await page.route("**/src/assets/images/hotel*.jpg", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", path: FIXTURE_IMAGE }),
  );
  // The gallery's external fallback must never satisfy an image assertion.
  await page.route("https://placehold.co/**", (route) => route.abort());
  await page.route("**/api/lodgings/6", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(lodging),
    }),
  );
  await page.route("**/api/lodgings/6/availability**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ occupiedRanges: [] }),
    }),
  );
}

for (const width of [390, 768, 1440]) {
  test(`modal displays the local fallback when an image fails at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await mockLodging(page);
    await page.route("**/src/assets/images/hotel*.jpg", (route) =>
      route.fulfill({ status: 404, body: "Not found" }),
    );
    await page.goto("/lodgings/6");
    await page.getByRole("button", { name: "Abrir galería" }).click();

    const image = page.getByRole("dialog").locator(".gallery-modal-image img");
    await expect.poll(async () => isLodgingFallback(await image.getAttribute("src"))).toBe(true);
    await expect.poll(() => image.evaluate((element) =>
      element.complete && element.naturalWidth > 0 && element.naturalHeight > 0,
    )).toBe(true);
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((element) => {
      const { width: imageWidth, height } = element.getBoundingClientRect();
      return Math.min(imageWidth, height);
    })).toBeGreaterThan(50);
  });
}

test("desktop gallery controls are distinct and usable", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await mockLodging(page);
  await page.goto("/lodgings/6");
  const next = page.getByRole("button", { name: "Imagen siguiente", exact: true });
  const more = page.getByRole("button", { name: "Ver más" });
  await expect(next).toBeVisible();
  await expect(more).toBeVisible();
  const [nextBox, moreBox, lastPhoto, mainBox] = await Promise.all([
    next.boundingBox(), more.boundingBox(), page.locator(".gallery-thumb").last().boundingBox(),
    page.locator(".gallery-main-trigger").boundingBox(),
  ]);
  expect(nextBox.x).toBeGreaterThanOrEqual(mainBox.x);
  expect(nextBox.x + nextBox.width).toBeLessThanOrEqual(mainBox.x + mainBox.width);
  expect(nextBox.y).toBeGreaterThanOrEqual(mainBox.y);
  expect(nextBox.y + nextBox.height).toBeLessThanOrEqual(mainBox.y + mainBox.height);
  expect(moreBox.x).toBeGreaterThanOrEqual(lastPhoto.x);
  expect(moreBox.x + moreBox.width).toBeLessThanOrEqual(lastPhoto.x + lastPhoto.width);
  expect(moreBox.y + moreBox.height).toBeLessThanOrEqual(lastPhoto.y + lastPhoto.height);
  await next.click();
  await expect(page.locator(".gallery-main-trigger img")).toHaveAttribute("alt", / - 2$/);
  await more.click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("gallery keeps the 1024px desktop split and existing 900px and mobile reflow", async ({
  page,
}) => {
  await mockLodging(page);
  await page.goto("/lodgings/6");
  await expect(page.locator(".gallery-wrapper")).toBeVisible();

  await page.setViewportSize({ width: 1024, height: 768 });
  const gallery = page.locator(".gallery-wrapper");
  const main = page.locator(".gallery-main");
  const aside = page.locator(".gallery-thumbs-col");
  await expect
    .poll(async () => {
      const [galleryBox, mainBox] = await Promise.all([
        gallery.boundingBox(),
        main.boundingBox(),
      ]);
      return Math.abs(mainBox.width - (galleryBox.width - 10) / 2);
    })
    .toBeLessThanOrEqual(2);
  const rowPositions = await page
    .locator(".gallery-thumb")
    .evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().y),
    );
  expect(Math.abs(rowPositions[1] - rowPositions[0])).toBeLessThanOrEqual(2);
  expect(rowPositions[2]).toBeGreaterThan(rowPositions[0] + 2);
  expect(Math.abs(rowPositions[3] - rowPositions[2])).toBeLessThanOrEqual(2);

  await page.setViewportSize({ width: 900, height: 768 });
  await expect
    .poll(() =>
      gallery.evaluate((element) => getComputedStyle(element).display),
    )
    .toBe("flex");
  const [mainAt900, asideAt900] = await Promise.all([
    main.boundingBox(),
    aside.boundingBox(),
  ]);
  expect(mainAt900.width).toBeGreaterThan(asideAt900.width);

  await page.setViewportSize({ width: 768, height: 900 });
  await expect
    .poll(() =>
      gallery.evaluate((element) => getComputedStyle(element).flexDirection),
    )
    .toBe("column");
  await expect(page.locator(".gallery-mobile-controls")).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator(".gallery-desktop-arrow")
        .evaluateAll((elements) =>
          elements.every(
            (element) => getComputedStyle(element).display === "none",
          ),
        ),
    )
    .toBe(true);
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("desktop gallery splits content evenly and lays out four thumbnails in a 2x2 grid", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await mockLodging(page);
  await page.goto("/lodgings/6");

  const gallery = page.locator(".gallery-wrapper");
  const main = page.locator(".gallery-main");
  const thumbs = page.locator(".gallery-thumb");
  await expect(gallery).toBeVisible();
  await expect(thumbs).toHaveCount(4);
  await expect
    .poll(() =>
      page
        .locator(".gallery-main-trigger img")
        .evaluate((image) => image.complete && image.naturalWidth > 0),
    )
    .toBe(true);

  const [galleryBox, mainBox, thumbBoxes] = await Promise.all([
    gallery.boundingBox(),
    main.boundingBox(),
    thumbs.evaluateAll((elements) =>
      elements.map((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x, y, width, height };
      }),
    ),
  ]);
  expect(galleryBox).not.toBeNull();
  expect(mainBox).not.toBeNull();
  expect(galleryBox.width).toBeGreaterThan(0);
  expect(
    Math.abs(mainBox.width - (galleryBox.width - 10) / 2),
  ).toBeLessThanOrEqual(2);
  expect(thumbBoxes).toHaveLength(4);
  for (const box of thumbBoxes) {
    expect(box.width).toBeGreaterThan(0);
    expect(box.height).toBeGreaterThan(0);
    expect(box.x).toBeGreaterThanOrEqual(mainBox.x + mainBox.width + 8);
    expect(box.x + box.width).toBeLessThanOrEqual(
      galleryBox.x + galleryBox.width + 2,
    );
    expect(box.y).toBeGreaterThanOrEqual(galleryBox.y - 2);
    expect(box.y + box.height).toBeLessThanOrEqual(
      galleryBox.y + galleryBox.height + 2,
    );
  }
  const firstRow = thumbBoxes.filter(
    (box) => Math.abs(box.y - thumbBoxes[0].y) <= 2,
  );
  const secondRow = thumbBoxes.filter((box) => box.y > thumbBoxes[0].y + 2);
  expect(firstRow).toHaveLength(2);
  expect(secondRow).toHaveLength(2);
  expect(Math.abs(firstRow[0].x - firstRow[1].x)).toBeGreaterThan(0);
  expect(Math.abs(secondRow[0].x - secondRow[1].x)).toBeGreaterThan(0);
});
