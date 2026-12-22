import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider } from "../context/AuthContext";
import RequireAuth from "./RequireAuth";
import RequireAdmin from "./RequireAdmin";

const response = (status, body = {}) => ({
	ok: status >= 200 && status < 300,
	status,
	text: async () => JSON.stringify(body),
});
const entry = {
	pathname: "/protected",
	search: "?page=2",
	hash: "#details",
	state: { source: "search" },
};

function Location() {
	const location = useLocation();
	return <output data-testid="location">{JSON.stringify(location)}</output>;
}
function mount(Guard) {
	return render(
		<MemoryRouter initialEntries={[entry]}>
			<AuthProvider>
				<Location />
				<Routes>
					<Route path="/" element={<p>Inicio</p>} />
					<Route path="/login" element={<p>Login</p>} />
					<Route path="/unauthorized" element={<p>Sin permiso</p>} />
					<Route element={<Guard />}>
						<Route path="/protected" element={<p>Contenido privado</p>} />
					</Route>
				</Routes>
			</AuthProvider>
		</MemoryRouter>,
	);
}
function setup(responses) {
	const fetch = vi
		.fn()
		.mockImplementation(() => Promise.resolve(responses.shift()));
	vi.stubGlobal("fetch", fetch);
	return fetch;
}
function expectEntry() {
	expect(JSON.parse(screen.getByTestId("location").textContent)).toMatchObject(
		entry,
	);
}
beforeEach(() => {
	vi.spyOn(console, "error").mockImplementation(() => {});
	document.cookie = "XSRF-TOKEN=ready; path=/";
});
afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	document.cookie =
		"XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
});

describe.each([
	["user", RequireAuth],
	["admin", RequireAdmin],
])("%s guard recovery", (_name, Guard) => {
	it("preserves the location, hides private content, and offers home", async () => {
		const fetch = setup([response(500)]);
		mount(Guard);
		expect(
			await screen.findByRole("heading", {
				name: "No pudimos verificar tu sesión",
			}),
		).toBeInTheDocument();
		expect(screen.getByRole("main")).toBeInTheDocument();
		expect(screen.queryByText("Contenido privado")).not.toBeInTheDocument();
		expectEntry();
		expect(fetch).toHaveBeenCalledTimes(1);
		fireEvent.click(screen.getByRole("link", { name: "Volver al inicio" }));
		expect(screen.getByText("Inicio")).toBeInTheDocument();
	});
	it("keeps a null identity unavailable instead of redirecting to login", async () => {
		const fetch = setup([response(200, null), response(200)]);
		mount(Guard);
		expect(
			await screen.findByRole("heading", {
				name: "No pudimos verificar tu sesión",
			}),
		).toBeInTheDocument();
		expect(fetch).toHaveBeenCalledTimes(2);
		expectEntry();
		expect(screen.queryByText("Login")).not.toBeInTheDocument();
		expect(screen.queryByText("Contenido privado")).not.toBeInTheDocument();
	});
	it("focuses retry after a failed retry and restores the requested route on success", async () => {
		const fetch = setup([
			response(500),
			response(503),
			response(200, { email: "test@example.com", role: "ADMIN" }),
			response(200),
		]);
		mount(Guard);
		fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }));
		await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
		const retry = await screen.findByRole("button", { name: "Reintentar" });
		await waitFor(() => expect(retry).toHaveFocus());
		expectEntry();
		expect(screen.queryByText("Contenido privado")).not.toBeInTheDocument();
		fireEvent.click(retry);
		expect(await screen.findByText("Contenido privado")).toBeInTheDocument();
		expectEntry();
		expect(fetch).toHaveBeenCalledTimes(4);
	});
	it("redirects to login on definitive rejection retaining the complete origin", async () => {
		setup([response(500), response(401), response(401)]);
		mount(Guard);
		fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }));
		expect(await screen.findByText("Login")).toBeInTheDocument();
		const location = JSON.parse(screen.getByTestId("location").textContent);
		expect(location.state.from).toMatchObject(entry);
		expect(screen.queryByText("Contenido privado")).not.toBeInTheDocument();
	});
});

it("enforces the admin role after retry succeeds", async () => {
	setup([
		response(500),
		response(200, { email: "test@example.com", role: "USER" }),
		response(200),
	]);
	mount(RequireAdmin);
	fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }));
	expect(await screen.findByText("Sin permiso")).toBeInTheDocument();
	expect(screen.queryByText("Contenido privado")).not.toBeInTheDocument();
});
