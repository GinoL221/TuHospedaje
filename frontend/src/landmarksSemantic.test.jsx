import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import NotFound from "./pages/NotFound/NotFound";
import Unauthorized from "./pages/Unauthorized/Unauthorized";
import BookingConfirmationPage from "./pages/Booking/BookingConfirmation";
import Admin from "./pages/Admin/Admin";
import { AuthContext } from "./context/AuthContext";

// Keep the real Admin page and its landmarks, but don't leave HTTP requests
// running after the test unmounts the dashboard.
vi.mock("./services/adminCatalogService", () => ({
	getAdminStats: async () => ({}),
	getAdminLodgings: async () => ({ items: [] }),
}));
vi.mock("./services/reservationService", () => ({
	getAdminReservations: async () => ({ items: [] }),
}));

describe("Semantic landmarks across views", () => {
	beforeEach(() => {
		delete window.ontouchstart;
		Object.defineProperty(navigator, "maxTouchPoints", {
			writable: true,
			configurable: true,
			value: 0,
		});
		Object.defineProperty(window, "innerWidth", {
			writable: true,
			configurable: true,
			value: 1280,
		});
	});

	it("LoginPage renders a single main landmark and an h1 heading", () => {
		render(
			<MemoryRouter>
				<AuthContext.Provider value={{ login: vi.fn() }}>
					<LoginPage />
				</AuthContext.Provider>
			</MemoryRouter>,
		);
		expect(screen.getByRole("main")).toBeInTheDocument();
		expect(
			screen.getByRole("heading", { name: "Iniciar sesión", level: 1 }),
		).toBeInTheDocument();
	});

	it("RegisterPage renders a single main landmark and an h1 heading", () => {
		render(
			<MemoryRouter>
				<AuthContext.Provider value={{ register: vi.fn() }}>
					<RegisterPage />
				</AuthContext.Provider>
			</MemoryRouter>,
		);
		expect(screen.getByRole("main")).toBeInTheDocument();
		expect(
			screen.getByRole("heading", { name: "Crear cuenta", level: 1 }),
		).toBeInTheDocument();
	});

	it("NotFound renders a single main landmark", () => {
		render(
			<MemoryRouter>
				<NotFound />
			</MemoryRouter>,
		);
		expect(screen.getByRole("main")).toBeInTheDocument();
	});

	it("Unauthorized renders a single main landmark", () => {
		render(
			<MemoryRouter>
				<Unauthorized />
			</MemoryRouter>,
		);
		expect(screen.getByRole("main")).toBeInTheDocument();
	});

	it("BookingConfirmationPage renders a single main landmark", () => {
		render(
			<MemoryRouter
				initialEntries={[
					{
						pathname: "/booking/confirmation",
						state: {
							reservation: {
								id: 1,
								checkIn: "2026-08-01",
								checkOut: "2026-08-05",
								guestEmail: "ana@test",
							},
							lodging: { name: "Hotel", city: "Salta" },
						},
					},
				]}
			>
				<AuthContext.Provider value={{ user: { email: "ana@test" } }}>
					<BookingConfirmationPage />
				</AuthContext.Provider>
			</MemoryRouter>,
		);
		expect(screen.getByRole("main")).toBeInTheDocument();
	});

	it("Admin desktop shell renders a single main landmark, h1 heading, aside navigation, and aria-current", () => {
		render(
			<MemoryRouter>
				<AuthContext.Provider
					value={{ user: { firstName: "Admin" }, logout: vi.fn() }}
				>
					<Admin />
				</AuthContext.Provider>
			</MemoryRouter>,
		);
		expect(screen.getByRole("main")).toHaveClass("admin-content");
		expect(
			screen.getByRole("heading", {
				name: "Panel de Administración",
				level: 1,
			}),
		).toBeInTheDocument();
		expect(screen.getByRole("complementary")).toHaveClass("admin-sidebar");
		expect(screen.getByRole("navigation")).toHaveClass("admin-nav");
		expect(screen.getByTestId("admin-nav-dashboard")).toHaveAttribute(
			"aria-current",
			"page",
		);
		expect(screen.getByTestId("admin-nav-lodgings")).not.toHaveAttribute(
			"aria-current",
		);
	});

	it("Admin mobile block renders inside a main landmark with an h1 heading", () => {
		window.ontouchstart = null;
		Object.defineProperty(window, "innerWidth", {
			writable: true,
			configurable: true,
			value: 390,
		});
		render(
			<MemoryRouter>
				<AuthContext.Provider
					value={{ user: { firstName: "Admin" }, logout: vi.fn() }}
				>
					<Admin />
				</AuthContext.Provider>
			</MemoryRouter>,
		);
		expect(screen.getByRole("main")).toHaveClass("admin-mobile-block");
		expect(
			screen.getByRole("heading", {
				name: "Panel no disponible en móvil",
				level: 1,
			}),
		).toBeInTheDocument();
	});
});
