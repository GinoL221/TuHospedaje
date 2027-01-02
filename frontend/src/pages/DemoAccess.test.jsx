import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import Header from "../components/Header/Header";
import { AuthProvider } from "../context/AuthContext";
import { forgetDemo } from "../hooks/useDemo";
import LoginPage from "./LoginPage";
import RegisterPage from "./RegisterPage";

const DEMO = {
	enabled: true,
	guest: { email: "guest@demo.test", password: "guest-pass" },
	admin: { email: "admin@demo.test", password: "admin-pass" },
};
const json = (body, status = 200) =>
	new Response(JSON.stringify(body), { status });

let demo;
let logins;

function Destination() {
	return <p>at {decodeURIComponent(useLocation().pathname)}</p>;
}

function open(path, state) {
	render(
		<MemoryRouter initialEntries={[{ pathname: path, state }]}>
			<AuthProvider>
				<Routes>
					<Route path="/login" element={<LoginPage />} />
					<Route path="/register" element={<RegisterPage />} />
					<Route path="*" element={<Destination />} />
				</Routes>
			</AuthProvider>
		</MemoryRouter>,
	);
	return userEvent.setup();
}

const settled = () =>
	waitFor(() =>
		expect(
			fetch.mock.calls.some(([url]) => String(url).endsWith("/demo")),
		).toBe(true),
	);

beforeEach(() => {
	forgetDemo();
	demo = () => json(DEMO);
	logins = [];
	document.cookie = "XSRF-TOKEN=test; path=/";
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url, { body } = {}) => {
			const step = new URL(url, window.location.href).pathname.split("/").pop();
			if (step === "demo") return demo();
			if (step === "login") {
				logins.push(JSON.parse(body));
				return json({ email: JSON.parse(body).email });
			}
			if (step === "me" || step === "refresh") return json({}, 401);
			return json({});
		}),
	);
});

afterEach(() => {
	vi.unstubAllGlobals();
	document.cookie =
		"XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
});

describe("public demo", () => {
	it("signs in as the shared guest and continues to the destination", async () => {
		const user = open("/login", { from: { pathname: "/favorites" } });
		await user.click(
			await screen.findByRole("button", { name: "Entrar como huésped" }),
		);

		expect(await screen.findByText("at /favorites")).toBeInTheDocument();
		expect(logins).toEqual([DEMO.guest]);
	});

	it("opens the panel with the shared administrator", async () => {
		const user = open("/login", { from: { pathname: "/favorites" } });
		await user.click(
			await screen.findByRole("button", {
				name: "Ver el panel de administración",
			}),
		);

		expect(await screen.findByText("at /administración")).toBeInTheDocument();
		expect(logins).toEqual([DEMO.admin]);
	});

	it("still opens the panel when the answer to the sign-in is lost", async () => {
		const user = open("/login");
		const button = await screen.findByRole("button", {
			name: "Ver el panel de administración",
		});
		fetch.mockImplementation(async (url) =>
			String(url).endsWith("/login")
				? json({}, 503)
				: json({ email: DEMO.admin.email }),
		);
		await user.click(button);

		expect(await screen.findByText("at /administración")).toBeInTheDocument();
	});

	it("forgets a lost sign-in once the form is submitted again", async () => {
		const user = open("/login");
		const button = await screen.findByRole("button", {
			name: "Entrar como huésped",
		});
		let confirmSession;
		fetch.mockImplementation((url) => {
			const path = String(url);
			if (path.endsWith("/login")) return Promise.resolve(json({}, 503));
			if (path.endsWith("/me"))
				return new Promise((resolve) => {
					confirmSession = () => resolve(json({ email: DEMO.guest.email }));
				});
			return Promise.resolve(json({}));
		});
		await user.click(button);
		await waitFor(() => expect(confirmSession).toBeDefined());
		await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
		expect(
			await screen.findByText("El email es obligatorio"),
		).toBeInTheDocument();
		await act(async () => confirmSession());

		expect(screen.getByText("El email es obligatorio")).toBeInTheDocument();
	});

	it("explains that the account is shared and offers no registration", async () => {
		open("/login");

		expect(
			await screen.findByRole("heading", { name: "Probá la demo", level: 2 }),
		).toBeInTheDocument();
		expect(
			screen.getByText(
				/cuentas compartidas.*lo ven los demás visitantes.*se borra cada noche/,
			),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("link", { name: "Crear cuenta" }),
		).not.toBeInTheDocument();
	});

	it("shows why the shared sign-in failed", async () => {
		const user = open("/login");
		const button = await screen.findByRole("button", {
			name: "Entrar como huésped",
		});
		fetch.mockImplementation(async () =>
			json({ error: "Demasiados intentos." }, 429),
		);
		await user.click(button);

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Demasiados intentos.",
		);
		expect(button).toBeEnabled();
	});

	it("replaces the registration form with the way in", async () => {
		open("/register");

		expect(
			await screen.findByText("En la demo no se crean cuentas nuevas."),
		).toBeInTheDocument();
		expect(
			screen.getByRole("link", { name: "Entrar con la cuenta demo" }),
		).toHaveAttribute("href", "/login");
		expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
	});

	it.each([
		["is off", () => json({ enabled: false })],
		["cannot be checked", () => json({}, 503)],
		["answers something else", () => new Response("<html>")],
		["has no accounts", () => json({ enabled: true })],
	])("keeps the usual pages when the demo %s", async (_, answer) => {
		demo = answer;
		open("/login");
		await settled();

		expect(
			await screen.findByRole("link", { name: "Crear cuenta" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Entrar como huésped" }),
		).not.toBeInTheDocument();
	});
});

describe("Header sign-up link", () => {
	const header = () =>
		render(
			<MemoryRouter>
				<AuthProvider>
					<Header />
				</AuthProvider>
			</MemoryRouter>,
		);

	it("is not offered in the demo", async () => {
		header();
		await screen.findByRole("link", { name: "Iniciar sesión" });
		await waitFor(() =>
			expect(
				screen.queryByRole("link", { name: "Crear cuenta" }),
			).not.toBeInTheDocument(),
		);
	});

	it("stays when the demo is off", async () => {
		demo = () => json({ enabled: false });
		header();
		await settled();
		expect(
			await screen.findByRole("link", { name: "Crear cuenta" }),
		).toBeInTheDocument();
	});
});
