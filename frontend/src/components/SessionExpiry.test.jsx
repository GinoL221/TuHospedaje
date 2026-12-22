import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
	MemoryRouter,
	Route,
	Routes,
	useLocation,
	useNavigate,
} from "react-router-dom";
import { AuthProvider } from "../context/AuthContext";
import { useAuth } from "../hooks/useAuth";
import { getCurrentUser, login } from "../services/authService";
import LoginPage from "../pages/LoginPage";
import RequireAuth from "./RequireAuth";
import RequireAdmin from "./RequireAdmin";

vi.mock("../services/authService", () => ({
	getCurrentUser: vi.fn(),
	login: vi.fn(),
	register: vi.fn(),
	logout: vi.fn(),
}));

const user = { email: "test@example.com", role: "ADMIN" };
const entry = {
	pathname: "/protected",
	search: "?page=2&checkIn=2030-01-10&checkOut=2030-01-12",
	hash: "#details",
	state: { checkIn: "2030-01-10", checkOut: "2030-01-12" },
};
const prompt =
	"Necesitás iniciar sesión para continuar. Si no tenés cuenta, podés registrarte.";
const expired = "Tu sesión expiró. Volvé a iniciar sesión para continuar.";

function Location() {
	const location = useLocation();
	return <output data-testid="location">{JSON.stringify(location)}</output>;
}
function Navigation() {
	const navigate = useNavigate();
	const { sessionStatus } = useAuth();
	return (
		<>
			<output data-testid="session-status">{sessionStatus}</output>
			<button onClick={() => navigate("/public")}>Ir a público</button>
			<button onClick={() => navigate("/other?checkIn=2031-02-01#stay")}>
				Ir a otra ruta
			</button>
		</>
	);
}
function mount(Guard) {
	return render(
		<MemoryRouter initialEntries={[entry]}>
			<AuthProvider>
				<Location />
				<Navigation />
				<Routes>
					<Route path="/public" element={<p>Público</p>} />
					<Route path="/login" element={<LoginPage />} />
					<Route path="/unauthorized" element={<p>Sin permiso</p>} />
					<Route element={<Guard />}>
						<Route path="/protected" element={<p>Contenido privado</p>} />
						<Route path="/other" element={<p>Otro contenido privado</p>} />
					</Route>
				</Routes>
			</AuthProvider>
		</MemoryRouter>,
	);
}
function location() {
	return JSON.parse(screen.getByTestId("location").textContent);
}
async function signIn() {
	const person = userEvent.setup();
	await person.type(screen.getByLabelText("Email"), "test@example.com");
	await person.type(screen.getByLabelText("Contraseña"), "secret");
	await person.click(screen.getByRole("button", { name: "Iniciar sesión" }));
}
beforeEach(() => {
	vi.resetAllMocks();
	login.mockResolvedValue(user);
});

describe.each([
	["regular", RequireAuth],
	["admin", RequireAdmin],
])("%s guard", (_name, Guard) => {
	it("keeps the normal prompt and complete destination for a first silent rejection", async () => {
		getCurrentUser.mockRejectedValue({
			silentRefreshRejected: true,
			status: 401,
		});
		mount(Guard);
		expect(await screen.findByText(prompt)).toBeVisible();
		expect(screen.queryByText(expired)).not.toBeInTheDocument();
		expect(location().state.from).toMatchObject(entry);
		await signIn();
		expect(await screen.findByText("Contenido privado")).toBeVisible();
		expect(location()).toMatchObject(entry);
	});

	it("does not claim expiry when an unauthorized event precedes confirmation", async () => {
		getCurrentUser.mockReturnValue(new Promise(() => {}));
		mount(Guard);
		act(() => {
			window.dispatchEvent(new CustomEvent("auth:unauthorized"));
		});
		expect(await screen.findByText(prompt)).toBeVisible();
		expect(screen.queryByText(expired)).not.toBeInTheDocument();
		expect(location().state.from).toMatchObject(entry);
	});

	it("uses the generic prompt on a later protected visit after leaving login", async () => {
		getCurrentUser.mockResolvedValue(user);
		mount(Guard);
		expect(await screen.findByText("Contenido privado")).toBeVisible();
		act(() => window.dispatchEvent(new CustomEvent("auth:unauthorized")));
		expect(await screen.findByText(expired)).toBeVisible();
		await userEvent.click(screen.getByRole("button", { name: "Ir a público" }));
		expect(screen.getByText("Público")).toBeVisible();
		await userEvent.click(
			screen.getByRole("button", { name: "Ir a otra ruta" }),
		);
		expect(await screen.findByText(prompt)).toBeVisible();
		expect(screen.queryByText(expired)).not.toBeInTheDocument();
		expect(screen.getByTestId("session-status")).toHaveTextContent(
			"unauthenticated",
		);
		expect(location().state.from).toMatchObject({
			pathname: "/other",
			search: "?checkIn=2031-02-01",
			hash: "#stay",
		});
	});

	it("preserves expiry for repeated unauthorized events in the same tick", async () => {
		getCurrentUser.mockResolvedValue(user);
		mount(Guard);
		expect(await screen.findByText("Contenido privado")).toBeVisible();
		act(() => {
			window.dispatchEvent(new CustomEvent("auth:unauthorized"));
			window.dispatchEvent(new CustomEvent("auth:unauthorized"));
		});
		expect(await screen.findByText(expired)).toBeVisible();
		expect(screen.queryByText(prompt)).not.toBeInTheDocument();
		expect(location().state.from).toMatchObject(entry);
	});

	it("retains the expired message and complete destination when the guard and event navigate together", async () => {
		getCurrentUser.mockResolvedValue(user);
		mount(Guard);
		expect(await screen.findByText("Contenido privado")).toBeVisible();
		act(() => {
			window.dispatchEvent(new CustomEvent("auth:unauthorized"));
		});
		expect(await screen.findByText(expired)).toBeVisible();
		expect(screen.queryByText(prompt)).not.toBeInTheDocument();
		expect(location().state.from).toMatchObject(entry);
		await signIn();
		expect(await screen.findByText("Contenido privado")).toBeVisible();
		expect(location()).toMatchObject(entry);
	});
});
