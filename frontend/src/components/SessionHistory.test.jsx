import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
	MemoryRouter,
	Route,
	Routes,
	useLocation,
	useNavigate,
} from "react-router-dom";
import { AuthProvider } from "../context/AuthContext";
import { get } from "../services/api";
import LoginPage from "../pages/LoginPage";
import RequireAuth from "./RequireAuth";
import RequireAdmin from "./RequireAdmin";

function PublicPage() {
	const navigate = useNavigate();
	return (
		<>
			<p>Página pública</p>
			<button
				onClick={() => {
					window.dispatchEvent(new CustomEvent("auth:unauthorized"));
					window.dispatchEvent(new CustomEvent("auth:unauthorized"));
				}}
			>
				Expirar
			</button>
			<button onClick={() => navigate(-1)}>Atrás</button>
		</>
	);
}

function Protected() {
	const navigate = useNavigate();
	const location = useLocation();
	return (
		<>
			<p>
				Privado {location.search} {location.hash} {location.state?.checkIn}
			</p>
			<button
				onClick={() => {
					Promise.allSettled([get("/private-one"), get("/private-two")]);
				}}
			>
				Cargar datos
			</button>
			<button onClick={() => navigate(-1)}>Atrás</button>
		</>
	);
}

it.each([
	["favorites", "/favorites", "/favorites", RequireAuth, "USER"],
	[
		"encoded admin",
		"/administraci%C3%B3n",
		"/administración",
		RequireAdmin,
		"ADMIN",
	],
])(
	"returns to the public page after concurrent expired requests on %s",
	async (_name, pathname, route, Guard, role) => {
		let releaseRefresh;
		const refreshGate = new Promise((resolve) => {
			releaseRefresh = resolve;
		});
		let initialRequests = 0;
		let refreshRequests = 0;
		const response = (body, status = 200) =>
			new Response(JSON.stringify(body), { status });
		vi.stubGlobal(
			"fetch",
			vi.fn(async (url) => {
				if (url.endsWith("/auth/me") || url.endsWith("/auth/login"))
					return response({ email: "test@example.com", role });
				if (url.endsWith("/auth/csrf")) return response({});
				if (url.endsWith("/auth/refresh")) {
					refreshRequests++;
					await refreshGate;
					return response({});
				}
				if (url.endsWith("/private-one") || url.endsWith("/private-two")) {
					initialRequests++;
					if (initialRequests === 2) releaseRefresh();
					return response({}, 401);
				}
				throw new Error(`Unexpected request: ${url}`);
			}),
		);
		document.cookie = "XSRF-TOKEN=test; path=/";
		const user = userEvent.setup();
		try {
			render(
				<MemoryRouter
					initialEntries={[
						"/public",
						{
							pathname,
							search: "?page=2",
							hash: "#details",
							state: { checkIn: "2030-01-10" },
						},
					]}
				>
					<AuthProvider>
						<Routes>
							<Route path="/public" element={<p>Página pública</p>} />
							<Route path="/login" element={<LoginPage />} />
							<Route element={<Guard />}>
								<Route path={route} element={<Protected />} />
							</Route>
						</Routes>
					</AuthProvider>
				</MemoryRouter>,
			);
			expect(await screen.findByText(/Privado/)).toBeVisible();
			await user.click(screen.getByRole("button", { name: "Cargar datos" }));
			expect(
				await screen.findByText(
					"Tu sesión expiró. Volvé a iniciar sesión para continuar.",
				),
			).toBeVisible();
			expect(initialRequests).toBe(4);
			expect(refreshRequests).toBe(1);
			await user.type(screen.getByLabelText("Email"), "test@example.com");
			await user.type(screen.getByLabelText("Contraseña"), "secret");
			await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
			expect(
				await screen.findByText("Privado ?page=2 #details 2030-01-10"),
			).toBeVisible();
			await user.click(screen.getByRole("button", { name: "Atrás" }));
			expect(await screen.findByText("Página pública")).toBeVisible();
		} finally {
			vi.unstubAllGlobals();
			document.cookie = "XSRF-TOKEN=; Max-Age=0; path=/";
		}
	},
);

it("keeps the public page in history after expiry and reauthentication", async () => {
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url) => {
			if (url.endsWith("/auth/me") || url.endsWith("/auth/login"))
				return new Response(JSON.stringify({ email: "test@example.com" }));
			if (url.endsWith("/auth/csrf")) return new Response("{}");
			throw new Error(`Unexpected request: ${url}`);
		}),
	);
	document.cookie = "XSRF-TOKEN=test; path=/";
	const user = userEvent.setup();
	try {
		render(
			<MemoryRouter initialEntries={["/before", "/public"]}>
				<AuthProvider>
					<Routes>
						<Route path="/before" element={<p>Anterior</p>} />
						<Route path="/public" element={<PublicPage />} />
						<Route path="/login" element={<LoginPage />} />
					</Routes>
				</AuthProvider>
			</MemoryRouter>,
		);
		await screen.findByText("Página pública");
		await user.click(screen.getByRole("button", { name: "Expirar" }));
		expect(
			await screen.findByText(
				"Tu sesión expiró. Volvé a iniciar sesión para continuar.",
			),
		).toBeVisible();
		await user.type(screen.getByLabelText("Email"), "test@example.com");
		await user.type(screen.getByLabelText("Contraseña"), "secret");
		await user.click(screen.getByRole("button", { name: "Iniciar sesión" }));
		expect(await screen.findByText("Página pública")).toBeVisible();
		await user.click(screen.getByRole("button", { name: "Atrás" }));
		expect(await screen.findByText("Página pública")).toBeVisible();
		await user.click(screen.getByRole("button", { name: "Atrás" }));
		expect(await screen.findByText("Anterior")).toBeVisible();
	} finally {
		vi.unstubAllGlobals();
		document.cookie = "XSRF-TOKEN=; Max-Age=0; path=/";
	}
});
