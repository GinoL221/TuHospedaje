import { fireEvent } from "@testing-library/react";
import {
	customRender,
	makeAuthValue,
	mockAdmin,
	screen,
	userEvent,
} from "../../test/test-utils";
import Header from "./Header";

let observers = [];
let headerHeight = 72;

class ResizeObserverMock {
	constructor(callback) {
		this.callback = callback;
		observers.push(this);
	}

	observe() {}
	disconnect = vi.fn();
}

beforeEach(() => {
	observers = [];
	headerHeight = 72;
	vi.stubGlobal("ResizeObserver", ResizeObserverMock);
	vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
		() => ({
			height: headerHeight,
		}),
	);
});

afterEach(() => {
	document.documentElement.style.removeProperty("--site-header-height");
	document.documentElement.style.removeProperty("--site-scroll-clearance");
	vi.restoreAllMocks();
});

describe("Header - authenticated user", () => {
	it.each([
		"https://ui-avatars.com/api/?name=Test+User",
		"https://SUB.UI-AVATARS.COM/api/?name=Test+User",
	])("ignores the legacy avatar host %s", (imageUrl) => {
		customRender(<Header />, {
			authValue: makeAuthValue({ user: { ...mockAdmin, imageUrl } }),
		});
		const avatar = screen.getByRole("img", { name: "Test" });
		expect(avatar.tagName).toBe("SPAN");
		expect(avatar).toHaveClass("user-avatar-initials");
		expect(avatar).toHaveTextContent("TU");
	});

	it("preserves custom photos whose host only resembles the legacy host", () => {
		const imageUrl = "https://ui-avatars.com.example.test/photo.jpg";
		customRender(<Header />, {
			authValue: makeAuthValue({ user: { ...mockAdmin, imageUrl } }),
		});
		expect(screen.getByRole("img", { name: "Test" })).toHaveAttribute(
			"src",
			imageUrl,
		);
	});
	it("shows local initials without an avatar request when the photo is blank", () => {
		customRender(<Header />, {
			authValue: makeAuthValue({ user: { ...mockAdmin, imageUrl: "  " } }),
		});

		const avatar = screen.getByRole("img", { name: "Test" });
		expect(avatar).toHaveTextContent("TU");
		expect(avatar.tagName).not.toBe("IMG");
		expect(avatar).toHaveClass("user-avatar-initials");
		expect(avatar).not.toHaveAttribute("width");
		expect(avatar).not.toHaveAttribute("height");
	});

	it("keeps the profile interaction after a photo fails", async () => {
		const user = userEvent.setup();
		customRender(<Header />, {
			authValue: makeAuthValue({
				user: { ...mockAdmin, role: "USER", imageUrl: "/photo.jpg" },
			}),
		});
		const avatar = screen.getByRole("img", { name: "Test" });
		expect(avatar).toHaveAttribute("src", "/photo.jpg");
		fireEvent.error(avatar);
		await user.click(
			screen.getByRole("button", { name: "Ver perfil de Test" }),
		);
		expect(
			screen.getByRole("dialog", { name: "Test User" }),
		).toBeInTheDocument();
		expect(screen.getAllByRole("img", { name: "Test" })[0]).toHaveTextContent(
			"TU",
		);
	});

	it("uses the official isologotype as the accessible home link", () => {
		customRender(<Header />);

		const homeLink = screen.getByRole("link", { name: "TuHospedaje — Inicio" });
		const logo = screen.getByRole("img", { name: "TuHospedaje — Inicio" });
		const header = screen.getByRole("banner");

		expect(header).toHaveClass("site-header");
		expect(homeLink).toHaveAttribute("href", "/");
		expect(homeLink).toContainElement(logo);
		expect(logo).toHaveAttribute(
			"src",
			expect.stringContaining("TuHospedaje_Isologotipo.png"),
		);
		expect(logo).toHaveAttribute("width", "451");
		expect(logo).toHaveAttribute("height", "253");
	});

	it("navigates home through the tagline", () => {
		customRender(<Header />);

		expect(
			screen.getByRole("link", {
				name: "Encontrá tu próxima estadía",
			}),
		).toHaveAttribute("href", "/");
	});

	it("shows 'Mis reservas' link pointing to /my-reservations", () => {
		customRender(<Header />);

		expect(screen.getByRole("link", { name: "Mis reservas" })).toHaveAttribute(
			"href",
			"/my-reservations",
		);
	});

	it("renders an admin name as navigation pointing to the canonical /administración route", () => {
		customRender(<Header />, {
			authValue: makeAuthValue({ user: mockAdmin }),
		});

		const adminLink = screen.getByRole("link", { name: "Test" });

		expect(adminLink).toHaveAttribute("href", "/administración");
		expect(adminLink).toHaveClass("nav-link", "nav-username");
	});

	it("links the admin avatar to /admin and closes the mobile menu", async () => {
		const user = userEvent.setup();
		customRender(<Header />, {
			authValue: makeAuthValue({ user: mockAdmin }),
		});

		await user.click(screen.getByRole("button", { name: "Abrir menú" }));
		const avatarLink = screen.getByRole("link", {
			name: "Panel de administración",
		});
		expect(avatarLink).toHaveAttribute("href", "/admin");
		expect(avatarLink).toHaveClass("header-profile-btn");
		expect(avatarLink).toContainElement(
			screen.getByRole("img", { name: "Test" }),
		);
		await user.click(avatarLink);
		expect(screen.getByRole("button", { name: "Abrir menú" })).toHaveAttribute(
			"aria-expanded",
			"false",
		);
	});

	it("shows an explicit visible Administración link for admin users", () => {
		customRender(<Header />, {
			authValue: makeAuthValue({ user: mockAdmin }),
		});

		const adminLinks = screen.getAllByRole("link", { name: "Administración" });
		expect(adminLinks).toHaveLength(1);
		expect(adminLinks[0]).toHaveAttribute("href", "/administración");
		expect(adminLinks[0]).toHaveClass("nav-link");
		expect(adminLinks[0]).toHaveTextContent("Administración");
	});

	it.each([
		["/favorites", "Favoritos"],
		["/my-reservations", "Mis reservas"],
	])(
		"marks %s nav link with aria-current='page' when active",
		(route, name) => {
			customRender(<Header />, { route });

			expect(screen.getByRole("link", { name })).toHaveAttribute(
				"aria-current",
				"page",
			);
		},
	);

	it("styles the profile buttons from the stylesheet, not inline", () => {
		customRender(<Header />);

		const avatarButton = screen.getByRole("button", { name: /Ver perfil de/ });
		const textButton = screen.getByRole("button", { name: "Mi perfil" });

		expect(avatarButton).toHaveClass("header-profile-btn");
		expect(avatarButton).not.toHaveAttribute("style");
		expect(textButton).toHaveClass("nav-link", "header-profile-link-btn");
		expect(textButton).not.toHaveAttribute("style");
	});

	it("renders a non-admin name as non-interactive text", () => {
		customRender(<Header />);

		const username = screen.getByText("Test");

		expect(screen.getByRole("img", { name: "Test" }).closest("a")).toBeNull();
		expect(username).toHaveClass("nav-username");
		expect(username).not.toHaveClass("nav-link");
		expect(
			screen.queryByRole("link", { name: "Test" }),
		).not.toBeInTheDocument();
	});

	it("exposes the authenticated header styling hooks without loading an auth page", () => {
		customRender(<Header />, {
			authValue: makeAuthValue({
				user: { ...mockAdmin, imageUrl: "/photo.jpg" },
			}),
		});

		const avatar = screen.getByRole("img", { name: "Test" });
		expect(avatar).toHaveClass("avatar");
		expect(avatar).toHaveAttribute("width", "36");
		expect(avatar).toHaveAttribute("height", "36");
		expect(screen.getByText("Test")).toHaveClass("nav-username");
		expect(screen.getByRole("button", { name: "Cerrar sesión" })).toHaveClass(
			"btn-logout",
		);
	});

	it("shows the logout button and hides login/register links", () => {
		customRender(<Header />);

		expect(
			screen.getByRole("button", { name: "Cerrar sesión" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("link", { name: "Iniciar sesión" }),
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole("link", { name: "Crear cuenta" }),
		).not.toBeInTheDocument();
	});
});

describe("Header - unauthenticated user", () => {
	it("publishes and cleans up current header clearance when the menu changes", async () => {
		const user = userEvent.setup();
		const { unmount } = customRender(<Header />, { authValue: null });

		expect(
			document.documentElement.style.getPropertyValue("--site-header-height"),
		).toBe("72px");
		expect(
			document.documentElement.style.getPropertyValue(
				"--site-scroll-clearance",
			),
		).toBe("calc(72px + var(--site-scroll-gap))");

		headerHeight = 184;
		await user.click(screen.getByRole("button", { name: "Abrir menú" }));
		observers.at(-1).callback();

		expect(
			document.documentElement.style.getPropertyValue("--site-header-height"),
		).toBe("184px");
		expect(screen.getByRole("button", { name: "Cerrar menú" })).toHaveAttribute(
			"aria-expanded",
			"true",
		);

		unmount();
		expect(
			document.documentElement.style.getPropertyValue("--site-header-height"),
		).toBe("");
		expect(
			observers.every((observer) => observer.disconnect.mock.calls.length > 0),
		).toBe(true);
	});

	it("opens and closes the mobile menu from the hamburger button", async () => {
		const user = userEvent.setup();
		customRender(<Header />, { authValue: null });

		const menuButton = screen.getByRole("button", { name: "Abrir menú" });
		const menu = screen.getByRole("link", {
			name: "Iniciar sesión",
		}).parentElement;

		expect(menu).not.toHaveClass("nav-links--open");
		await user.click(menuButton);
		expect(
			screen.getByRole("button", { name: "Cerrar menú" }),
		).toBeInTheDocument();
		expect(menu).toHaveClass("nav-links--open");

		await user.click(screen.getByRole("button", { name: "Cerrar menú" }));
		expect(
			screen.getByRole("button", { name: "Abrir menú" }),
		).toBeInTheDocument();
		expect(menu).not.toHaveClass("nav-links--open");
	});

	it("closes the mobile menu after navigation", async () => {
		const user = userEvent.setup();
		customRender(<Header />, { authValue: null });

		await user.click(screen.getByRole("button", { name: "Abrir menú" }));
		await user.click(screen.getByRole("link", { name: "Iniciar sesión" }));

		expect(
			screen.getByRole("button", { name: "Abrir menú" }),
		).toBeInTheDocument();
	});

	it("does not show 'Mis reservas' link", () => {
		customRender(<Header />, { authValue: null });

		expect(
			screen.queryByRole("link", { name: "Mis reservas" }),
		).not.toBeInTheDocument();
	});

	it("shows login and register links and marks the active route", () => {
		customRender(<Header />, { authValue: null, route: "/login" });

		const loginLink = screen.getByRole("link", { name: "Iniciar sesión" });
		expect(loginLink).toBeInTheDocument();
		expect(loginLink).toHaveAttribute("aria-current", "page");
		const registerLink = screen.getByRole("link", { name: "Crear cuenta" });
		expect(registerLink).toHaveAttribute("href", "/register");
		expect(registerLink).toHaveClass("btn-secondary", "header-register-cta");
		expect(registerLink).not.toHaveAttribute("aria-current");
	});

	it("does not show the logout button", () => {
		customRender(<Header />, { authValue: null });

		expect(
			screen.queryByRole("button", { name: "Cerrar sesión" }),
		).not.toBeInTheDocument();
	});

	it("closes the open mobile menu on Escape and returns focus to the hamburger button", async () => {
		const user = userEvent.setup();
		customRender(<Header />, { authValue: null });

		const menuButton = screen.getByRole("button", { name: "Abrir menú" });
		await user.click(menuButton);
		expect(screen.getByRole("button", { name: "Cerrar menú" })).toHaveAttribute(
			"aria-expanded",
			"true",
		);

		const loginLink = screen.getByRole("link", { name: "Iniciar sesión" });
		loginLink.focus();
		expect(loginLink).toHaveFocus();

		await user.keyboard("{Escape}");

		const reopenedButton = screen.getByRole("button", { name: "Abrir menú" });
		expect(reopenedButton).toHaveAttribute("aria-expanded", "false");
		expect(reopenedButton).toHaveFocus();
	});

	it("closes the open mobile menu when clicking outside the header without stealing focus", async () => {
		const user = userEvent.setup();
		customRender(
			<div>
				<Header />
				<button type="button">Acción externa</button>
			</div>,
			{ authValue: null },
		);

		await user.click(screen.getByRole("button", { name: "Abrir menú" }));
		expect(screen.getByRole("button", { name: "Cerrar menú" })).toHaveAttribute(
			"aria-expanded",
			"true",
		);

		const outsideButton = screen.getByRole("button", {
			name: "Acción externa",
		});
		await user.click(outsideButton);

		expect(screen.getByRole("button", { name: "Abrir menú" })).toHaveAttribute(
			"aria-expanded",
			"false",
		);
		expect(outsideButton).toHaveFocus();
	});

	it("does not close the open mobile menu when clicking a non-navigating area inside it", async () => {
		const user = userEvent.setup();
		customRender(<Header />);

		await user.click(screen.getByRole("button", { name: "Abrir menú" }));
		const menu = document.getElementById("mobile-navigation");
		expect(menu).toHaveClass("nav-links--open");

		await user.click(screen.getByText("Test"));

		expect(screen.getByRole("button", { name: "Cerrar menú" })).toHaveAttribute(
			"aria-expanded",
			"true",
		);
		expect(menu).toHaveClass("nav-links--open");
	});

	it("does not close the mobile menu or steal focus when an open dialog is present", async () => {
		const user = userEvent.setup();
		customRender(
			<div>
				<Header />
				<dialog open>
					<button type="button">Acción en diálogo</button>
				</dialog>
			</div>,
			{ authValue: null },
		);

		await user.click(screen.getByRole("button", { name: "Abrir menú" }));
		expect(screen.getByRole("button", { name: "Cerrar menú" })).toHaveAttribute(
			"aria-expanded",
			"true",
		);

		const dialogButton = screen.getByRole("button", {
			name: "Acción en diálogo",
		});
		dialogButton.focus();
		expect(dialogButton).toHaveFocus();

		await user.keyboard("{Escape}");
		expect(screen.getByRole("button", { name: "Cerrar menú" })).toHaveAttribute(
			"aria-expanded",
			"true",
		);
		expect(dialogButton).toHaveFocus();

		await user.click(dialogButton);
		expect(screen.getByRole("button", { name: "Cerrar menú" })).toHaveAttribute(
			"aria-expanded",
			"true",
		);
		expect(dialogButton).toHaveFocus();
	});

	it("does not close the mobile menu or steal focus when Escape keydown is already defaultPrevented", async () => {
		const user = userEvent.setup();
		customRender(<Header />, { authValue: null });

		await user.click(screen.getByRole("button", { name: "Abrir menú" }));
		const loginLink = screen.getByRole("link", { name: "Iniciar sesión" });
		loginLink.focus();
		expect(loginLink).toHaveFocus();

		const escapeEvent = new KeyboardEvent("keydown", {
			key: "Escape",
			bubbles: true,
			cancelable: true,
		});
		escapeEvent.preventDefault();
		document.dispatchEvent(escapeEvent);

		expect(screen.getByRole("button", { name: "Cerrar menú" })).toHaveAttribute(
			"aria-expanded",
			"true",
		);
		expect(loginLink).toHaveFocus();
	});
});
