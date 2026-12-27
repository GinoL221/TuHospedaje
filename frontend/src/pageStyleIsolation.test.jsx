import { readCss } from "./test/cssContractUtils";

// Lazy routes add their stylesheet on first visit and never remove it, so a
// page must look the same after the visitor has been through another one.
const productDetail = "src/pages/ProductDetail/ProductDetail.css";
const booking = "src/pages/Booking/BookingPage.css";
const reservations = "src/pages/MyReservations/MyReservationsPage.css";

const loadStylesheet = (path) => {
	const style = document.createElement("style");
	style.textContent = readCss(path);
	document.head.append(style);
};

const readStyles = () => {
	const target = document.querySelector("[data-target]");
	const { padding, borderTopWidth, display, fontWeight, fontSize } =
		window.getComputedStyle(target);
	return { padding, borderTopWidth, display, fontWeight, fontSize };
};

afterEach(() => {
	document.head.querySelectorAll("style").forEach((style) => style.remove());
	document.body.innerHTML = "";
});

describe("page style isolation", () => {
	it.each([
		[
			"the lodging availability status",
			productDetail,
			booking,
			'<main class="product-detail"><p class="availability-status" data-target></p></main>',
		],
		[
			"the lodging availability alert",
			productDetail,
			booking,
			'<main class="product-detail"><div class="availability-alert" data-target></div></main>',
		],
		[
			"the booking availability status",
			booking,
			productDetail,
			'<main class="booking-page"><p class="availability-status" data-target></p></main>',
		],
		[
			"the booking availability alert",
			booking,
			productDetail,
			'<main class="booking-page"><div class="availability-alert" data-target></div></main>',
		],
		[
			"the reservations error",
			reservations,
			booking,
			'<main class="my-reservations"><p class="error" data-target></p></main>',
		],
		[
			"the booking error",
			booking,
			reservations,
			'<main class="booking-page"><p class="error" data-target></p></main>',
		],
	])("keeps %s after visiting another page", (_name, own, visited, markup) => {
		document.body.innerHTML = markup;
		const unstyled = readStyles();
		loadStylesheet(own);
		const before = readStyles();

		loadStylesheet(visited);

		expect(before).not.toEqual(unstyled);
		expect(readStyles()).toEqual(before);
	});
});
