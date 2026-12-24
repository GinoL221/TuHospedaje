import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider } from "../context/AuthContext";
import LoginPage from "./LoginPage";
import RegisterPage from "./RegisterPage";

// Real provider and services against a simulated server that remembers which
// account the cookies belong to.
let cookies;
let failures;

const json = (body, status = 200) =>
	new Response(JSON.stringify(body), { status });
const lost = () => {
	throw new TypeError("Failed to fetch");
};

function Destination() {
	const { pathname, state } = useLocation();
	return (
		<p>
			{pathname} {state?.registered ? "registered" : "signed in"}
		</p>
	);
}

async function open(path) {
	render(
		<MemoryRouter
			initialEntries={[
				{ pathname: path, state: { from: { pathname: "/favorites" } } },
			]}
		>
			<AuthProvider>
				<Routes>
					<Route path="/login" element={<LoginPage />} />
					<Route path="/register" element={<RegisterPage />} />
					<Route path="*" element={<Destination />} />
				</Routes>
			</AuthProvider>
		</MemoryRouter>,
	);
	await waitFor(() =>
		expect(
			fetch.mock.calls.some(([url]) => String(url).endsWith("/auth/me")),
		).toBe(true),
	);
	return userEvent.setup();
}

async function signIn(user) {
	await user.type(screen.getByLabelText("Email"), "Ana@x.com");
	await user.type(screen.getByLabelText("Contraseña"), "Secret1");
	await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
}

async function signUp(user) {
	await user.type(screen.getByLabelText("Nombre"), "Ana");
	await user.type(screen.getByLabelText("Apellido"), "Prueba");
	await user.type(screen.getByLabelText("Email"), "ana@x.com");
	await user.type(screen.getByLabelText("Contraseña"), "Secret1");
	await user.type(screen.getByLabelText("Confirmar contraseña"), "Secret1");
	await user.click(screen.getByRole("button", { name: "Crear cuenta" }));
}

beforeEach(() => {
	cookies = null;
	failures = {};
	document.cookie = "XSRF-TOKEN=test; path=/";
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url, { body }) => {
			const step = new URL(url, window.location.href).pathname.split("/").pop();
			const fail = failures[step];
			delete failures[step];
			if (fail?.before) return fail.before();
			if (step === "login" || step === "register")
				cookies = JSON.parse(body).email.toLowerCase();
			if (fail?.after) return fail.after();
			if (step === "me" && !cookies) return json({}, 401);
			if (step === "refresh") return json({}, 401);
			return json(step === "csrf" ? {} : { email: cookies });
		}),
	);
});

afterEach(() => {
	vi.unstubAllGlobals();
	document.cookie =
		"XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
});

describe("sign-in pages after an uncertain result", () => {
	it("continues to the destination once the sign-in turns out to be valid", async () => {
		const user = await open("/login");
		failures = { login: { after: lost } };
		await signIn(user);

		expect(await screen.findByText("/favorites signed in")).toBeInTheDocument();
	});

	it("continues as a new account once the registration turns out to be valid", async () => {
		const user = await open("/register");
		failures = { csrf: { after: lost } };
		await signUp(user);

		expect(
			await screen.findByText("/favorites registered"),
		).toBeInTheDocument();
	});

	it("keeps the error when the session still belongs to another account", async () => {
		cookies = "beto@x.com";
		const user = await open("/login");
		failures = { login: { before: lost } };
		const checks = () =>
			fetch.mock.calls.filter(([url]) => String(url).endsWith("/auth/me"));
		await signIn(user);

		await waitFor(() => expect(checks()).toHaveLength(2));
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"No pudimos conectarnos con el servidor.",
		);
		expect(screen.queryByText(/signed in/)).not.toBeInTheDocument();
	});

	it("stays on the page after a wrong password", async () => {
		cookies = "ana@x.com";
		const user = await open("/login");
		failures = { login: { before: () => json({ error: "No" }, 401) } };
		await signIn(user);

		expect(await screen.findByRole("alert")).toHaveTextContent("No");
		expect(screen.queryByText(/signed in/)).not.toBeInTheDocument();
	});

	// The check that recovers the session is unrelated to the refused attempt.
	it.each([
		["wrong password", "/login", "login", 401],
		["duplicate email", "/register", "register", 409],
	])(
		"stays on the page after a %s even if the session is found later",
		async (_, path, step, status) => {
			cookies = "ana@x.com";
			failures = { me: { before: lost } };
			const user = await open(path);
			const retry = await screen.findByRole("button", { name: "Reintentar" });
			failures = {
				[step]: { before: () => json({ error: "Rechazado" }, status) },
			};
			await (step === "login" ? signIn(user) : signUp(user));
			expect(await screen.findByText("Rechazado")).toBeInTheDocument();

			await user.click(retry);
			await waitFor(() => expect(retry).not.toBeInTheDocument());
			expect(screen.getByText("Rechazado")).toBeInTheDocument();
			expect(
				screen.queryByText(/signed in|registered/),
			).not.toBeInTheDocument();
		},
	);

	it.each(["/login", "/register"])(
		"offers to check the session again on %s",
		async (path) => {
			failures = { me: { before: lost } };
			const user = await open(path);

			expect(
				await screen.findByText("No pudimos comprobar tu sesión."),
			).toBeInTheDocument();
			await user.click(screen.getByRole("button", { name: "Reintentar" }));
			await waitFor(() =>
				expect(
					screen.queryByRole("button", { name: "Reintentar" }),
				).not.toBeInTheDocument(),
			);
		},
	);
});
