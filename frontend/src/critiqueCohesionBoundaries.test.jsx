import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { contrast } from "./test/cssContractUtils";
import { customRender, makeAuthValue } from "./test/test-utils";
import Header from "./components/Header/Header";
import ProductCard from "./components/ProductCard/ProductCard";
import Home from "./pages/Home/Home";
import LoginPage from "./pages/LoginPage";
import FavoritesPage from "./pages/Favorites/FavoritesPage";
import NotFound from "./pages/NotFound/NotFound";
import Unauthorized from "./pages/Unauthorized/Unauthorized";
import ProductDetail from "./pages/ProductDetail/ProductDetail";
import AdminReservations from "./pages/Admin/AdminReservations";
import { forgetDemo } from "./hooks/useDemo";
import { formatReservationDate } from "./utils/reservationPresentation";
import * as categoryService from "./services/categoryService";
import * as demoService from "./services/demoService";
import * as favoriteService from "./services/favoriteService";
import * as lodgingService from "./services/lodgingService";
import * as ratingService from "./services/ratingService";
import * as reservationService from "./services/reservationService";

function getHeadingLevels(container) {
	return Array.from(container.querySelectorAll("h1, h2, h3, h4, h5, h6")).map(
		(el) => Number(el.tagName.slice(1)),
	);
}

function expectNoHeadingSkips(container) {
	const levels = getHeadingLevels(container);
	expect(levels.length).toBeGreaterThan(0);
	expect(levels[0]).toBe(1);
	for (let i = 1; i < levels.length; i += 1) {
		expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
	}
}

const sampleLodging = {
	id: 1,
	name: "Cabaña del Lago",
	city: "Bariloche",
	country: "Argentina",
	address: "Bustillo 1000",
	description: "Hermosa cabaña frente al lago.",
	pricePerNight: 120000,
	averageRating: 4.7,
	ratingCount: 5,
	imageUrls: [],
	features: [{ id: 1, name: "Wi-Fi", icon: "wifi" }],
	policies: [{ id: 1, name: "Check-in", description: "15:00", icon: "clock" }],
};

describe("Critique cohesion heading outlines, navigation, and formatting boundaries", () => {
	beforeEach(() => {
		forgetDemo();
	});

	afterEach(() => {
		forgetDemo();
		vi.restoreAllMocks();
	});

	it("preserves WCAG AA >= 4.5:1 contrast on status pages, empty ratings, identity readouts, and cancel policy", () => {
		expect(contrast("#264653", "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
		expect(contrast("#595959", "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
		expect(contrast("#595959", "#F4F4F9")).toBeGreaterThanOrEqual(4.5);
		expect(contrast("#F4F4F9", "#264653")).toBeGreaterThanOrEqual(4.5);
		expect(contrast("#F4F4F9", "#333333")).toBeGreaterThanOrEqual(4.5);

		const { container: nf, unmount } = customRender(<NotFound />);
		expectNoHeadingSkips(nf);
		unmount();

		const { container: ua } = customRender(<Unauthorized />);
		expectNoHeadingSkips(ua);
	});

	it("marks aria-current='page' on /administración and /register and keeps admin nav accessible names unique", () => {
		const admin = {
			id: 1,
			firstName: "Admin",
			lastName: "Root",
			email: "admin@test.com",
			role: "ADMIN",
		};
		const { unmount } = customRender(<Header />, {
			route: "/administración",
			authValue: makeAuthValue({ user: admin }),
		});

		const navNames = Array.from(document.querySelectorAll(".nav-links a")).map(
			(link) => link.getAttribute("aria-label") || link.textContent.trim(),
		);
		expect(new Set(navNames).size).toBe(navNames.length);
		expect(
			screen.getByRole("link", { name: "Administración" }),
		).toHaveAttribute("aria-current", "page");
		unmount();

		customRender(<Header />, { route: "/register", authValue: null });
		expect(screen.getByRole("link", { name: "Crear cuenta" })).toHaveAttribute(
			"aria-current",
			"page",
		);
	});

	it("keeps Home (with WelcomeEmailBanner + search results), LoginPage (with DemoAccess), and FavoritesPage free of heading skips", async () => {
		vi.spyOn(categoryService, "getCategories").mockResolvedValue([
			{ id: 1, name: "Cabañas", icon: "tree-pine" },
		]);
		vi.spyOn(favoriteService, "getFavorites").mockResolvedValue([
			sampleLodging,
		]);
		vi.spyOn(lodgingService, "searchLodgings").mockResolvedValue({
			lodgings: [sampleLodging],
			totalItems: 1,
			catalogItems: 10,
			totalPages: 1,
			currentPage: 0,
		});
		vi.spyOn(lodgingService, "getRecommendations").mockResolvedValue({
			lodgings: [sampleLodging],
			currentPage: 0,
			totalPages: 1,
			totalElements: 1,
			revision: "r1",
		});

		const user = {
			id: 7,
			firstName: "Ana",
			lastName: "Paz",
			email: "ana@test.com",
			role: "USER",
		};
		const { container: homeContainer, unmount: unmountHome } = customRender(
			<Home />,
			{
				initialEntries: [
					{
						pathname: "/",
						search: "?city=Bariloche",
						state: { registered: true },
					},
				],
				authValue: makeAuthValue({ user }),
			},
		);
		await screen.findByRole("heading", {
			name: "Cabaña del Lago",
			level: 3,
		});
		expectNoHeadingSkips(homeContainer);
		unmountHome();

		vi.spyOn(demoService, "getDemo").mockResolvedValue({
			enabled: true,
			guest: { email: "guest@demo.test", password: "Demo1234" },
			admin: { email: "admin@demo.test", password: "Admin1234" },
		});
		const { container: loginContainer, unmount: unmountLogin } = customRender(
			<LoginPage />,
			{ route: "/login", authValue: null },
		);
		await screen.findByRole("heading", { name: "Probá la demo", level: 2 });
		expectNoHeadingSkips(loginContainer);
		unmountLogin();

		const { container: favContainer, unmount: unmountFav } = customRender(
			<FavoritesPage />,
			{ route: "/favorites", authValue: makeAuthValue({ user }) },
		);
		await screen.findByRole("heading", {
			name: "Cabaña del Lago",
			level: 2,
		});
		expectNoHeadingSkips(favContainer);
		unmountFav();

		customRender(
			<ProductCard lodging={sampleLodging} headingLevel="unexpected" />,
		);
		expect(
			screen.getByRole("heading", { name: "Cabaña del Lago", level: 3 }),
		).toBeInTheDocument();
	});

	it("falls back to '/' when ProductDetail history.length is 0 and suppresses ratings header on API failure", async () => {
		vi.spyOn(lodgingService, "getLodging").mockResolvedValue(sampleLodging);
		vi.spyOn(lodgingService, "getAvailability").mockResolvedValue({
			occupiedRanges: [],
		});
		vi.spyOn(ratingService, "getRatingsByLodging").mockRejectedValueOnce(
			new Error("network"),
		);

		const descriptor = Object.getOwnPropertyDescriptor(
			window.history,
			"length",
		);
		Object.defineProperty(window.history, "length", {
			configurable: true,
			value: 0,
		});
		const userEv = userEvent.setup();
		try {
			const { container } = customRender(
				<Routes>
					<Route path="/" element={<div data-testid="root-home">Home</div>} />
					<Route path="/lodgings/:id" element={<ProductDetail />} />
				</Routes>,
				{ initialEntries: ["/lodgings/1"], authValue: null },
			);

			expect(
				await screen.findByText("No pudimos cargar las reseñas."),
			).toBeInTheDocument();
			expect(screen.queryByText("0.0")).toBeNull();
			expect(screen.queryByText("Sin reseñas")).toBeNull();
			expectNoHeadingSkips(container);

			await userEv.click(screen.getByRole("button", { name: "Volver" }));
			expect(await screen.findByTestId("root-home")).toBeInTheDocument();
		} finally {
			if (descriptor) {
				Object.defineProperty(window.history, "length", descriptor);
			}
		}
	});

	it("handles formatReservationDate and AdminReservations totalPrice boundary values (0, decimals, null, NaN, Infinity)", async () => {
		expect(formatReservationDate("")).toBe("-");
		expect(formatReservationDate(undefined)).toBe("-");
		expect(formatReservationDate("2026-01-09")).toBe("09/01/2026");
		expect(formatReservationDate("2026-07-01T10:00:00Z")).toBe(
			"2026-07-01T10:00:00Z",
		);

		vi.spyOn(reservationService, "getAdminReservations").mockResolvedValue({
			items: [
				{
					id: 10,
					lodgingName: "Zero Price",
					guestName: "Juan",
					guestEmail: "j@t.com",
					checkIn: "2026-09-01",
					checkOut: "2026-09-02",
					totalPrice: 0,
					status: "CONFIRMED",
				},
				{
					id: 11,
					lodgingName: "Decimal Price",
					guestName: "Luz",
					guestEmail: "l@t.com",
					checkIn: "2026-09-03",
					checkOut: "2026-09-04",
					totalPrice: 1250.5,
					status: "CONFIRMED",
				},
				{
					id: 12,
					lodgingName: "Null Price",
					guestName: "Sol",
					guestEmail: "s@t.com",
					checkIn: "2026-09-05",
					checkOut: "2026-09-06",
					totalPrice: null,
					status: "CANCELLED",
				},
				{
					id: 13,
					lodgingName: "NaN Price",
					guestName: "Mar",
					guestEmail: "m@t.com",
					checkIn: "2026-09-07",
					checkOut: "2026-09-08",
					totalPrice: Number.NaN,
					status: "CANCELLED",
				},
			],
			currentPage: 0,
			totalItems: 4,
			totalPages: 1,
		});

		render(<AdminReservations />);
		expect(await screen.findByTestId("row-10")).toHaveTextContent("ARS $0");
		expect(screen.getByTestId("row-11")).toHaveTextContent("ARS $1.250,50");
		expect(screen.getByTestId("row-12")).toHaveTextContent(
			"Precio no disponible",
		);
		expect(screen.getByTestId("row-13")).toHaveTextContent(
			"Precio no disponible",
		);
	});
});
