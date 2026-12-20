import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const readSource = (path) =>
	readFileSync(resolve(process.cwd(), "src", path), "utf8");

describe("reservation path visual contract", () => {
	it("keeps gallery navigation, recovery controls, and reservation surfaces on semantic tokens", () => {
		const gallery = readSource("components/LodgingGallery/LodgingGallery.jsx");
		const modal = readSource("components/GalleryModal/GalleryModal.jsx");
		const modalDialog = readSource("components/ModalDialog/ModalDialog.jsx");
		const bookingSection = readSource("pages/ProductDetail/BookingSection.jsx");
		const product = readSource("pages/ProductDetail/ProductDetail.css");
		const bookingPage = readSource("pages/Booking/BookingPage.jsx");
		const booking = readSource("pages/Booking/BookingPage.css");
		const confirmationPage = readSource(
			"pages/Booking/BookingConfirmation.jsx",
		);
		const confirmation = readSource("pages/Booking/BookingConfirmation.css");
		const reviews = readSource("components/ReviewsSection/ReviewsSection.css");

		expect(gallery).toContain('inline: "center"');
		expect(gallery).toContain('block: "nearest"');
		expect(modal).toContain("initialFocusRef={closeButtonRef}");
		expect(modal).toContain('closedBy="any"');
		expect(modalDialog).toContain("dialog.showModal()");
		expect(modalDialog).toContain('dialog.addEventListener("cancel"');
		expect(bookingSection).toContain("retryAvailability");
		expect(bookingPage).toContain("preflight?.available === false");
		expect(confirmationPage).toContain('navigate("/", { replace: true })');
		expect(product).toContain("var(--surface-raised)");
		expect(booking).toContain("var(--surface-raised)");
		expect(confirmation).toContain("var(--surface-raised)");
		expect(reviews).toContain("var(--surface-raised)");
	});

	it("pairs weekday labels with a contrasting surface on the detail calendar", () => {
		const product = readSource("pages/ProductDetail/ProductDetail.css");
		expect(product).toMatch(
			/\.product-datepicker-popper \.react-datepicker__day-name\s*\{[^}]*color:\s*var\(--secondary\);[^}]*background:\s*var\(--surface-raised\);/,
		);
	});

	it("contains reservation cards within a narrow mobile viewport", () => {
		const product = readSource("pages/ProductDetail/ProductDetail.css");
		const confirmation = readSource("pages/Booking/BookingConfirmation.css");

		expect(confirmation).toMatch(
			/\.confirmation-card\s*\{[^}]*box-sizing:\s*border-box;/s,
		);
		expect(product).toMatch(
			/@media \(max-width: 480px\)\s*\{[\s\S]*?\.policies-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\);/,
		);
	});

	it("keeps page titles below the fixed header on mobile", () => {
		const booking = readSource("pages/Booking/BookingPage.css");
		const product = readSource("pages/ProductDetail/ProductDetail.css");
		const auth = readSource("assets/css/auth.css");

		expect(booking).toMatch(
			/@media \(max-width: 768px\)\s*\{\s*\.booking-page\s*\{[^}]*padding[^;}]*var\(--site-header-height\)/,
		);
		expect(product).toMatch(
			/@media \(max-width: 768px\)\s*\{\s*\.product-detail\s*\{[^}]*padding[^;}]*var\(--site-header-height\)/,
		);
		expect(auth).toMatch(
			/@media \(max-width: 768px\)\s*\{\s*\.login-container\s*\{[^}]*padding[^;}]*var\(--site-header-height\)/,
		);
	});

	it("allows confirmation row values to shrink beside their labels", () => {
		const confirmation = readSource("pages/Booking/BookingConfirmation.css");

		expect(confirmation).toMatch(
			/\.confirmation-row-value\s*\{[^}]*min-width:\s*0;/s,
		);
	});

	it("wraps unbroken confirmation values within the card", () => {
		const confirmation = readSource("pages/Booking/BookingConfirmation.css");

		expect(confirmation).toMatch(
			/\.confirmation-row-value\s*\{[^}]*overflow-wrap:\s*anywhere;/s,
		);
	});
});
