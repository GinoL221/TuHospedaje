import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "../../context/AuthContext";
import { useAuth } from "../../hooks/useAuth";
import BookingPage from "./BookingPage";

function deferred() {
	let resolve;
	const promise = new Promise((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

function response(status, body = {}) {
	return {
		status,
		ok: status >= 200 && status < 300,
		text: async () => JSON.stringify(body),
	};
}

function SessionControls() {
	const { logout, sessionStatus } = useAuth();
	return (
		<>
			<span data-testid="session">{sessionStatus}</span>
			<button onClick={() => logout().catch(() => {})}>Cerrar sesión</button>
		</>
	);
}

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	document.cookie =
		"XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
});

it("warns to check reservations when a successful booking response becomes stale during a failed logout", async () => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(new Date(2027, 5, 1, 12));
	const booking = deferred();
	const logout = deferred();
	const calls = [];
	document.cookie = "XSRF-TOKEN=test; path=/";
	vi.stubGlobal(
		"fetch",
		vi.fn((url, options) => {
			const path = new URL(url, window.location.href).pathname;
			calls.push([path, options.method]);
			if (path.endsWith("/auth/me"))
				return Promise.resolve(
					response(200, {
						email: "guest@example.com",
						firstName: "Guest",
						lastName: "Test",
					}),
				);
			if (path.endsWith("/auth/logout")) return logout.promise;
			if (path.endsWith("/reservations") && options.method === "POST")
				return booking.promise;
			if (path.endsWith("/reservations/my"))
				return Promise.resolve(response(200, []));
			if (path.endsWith("/availability"))
				return Promise.resolve(
					response(200, { available: true, occupiedRanges: [] }),
				);
			if (path.endsWith("/lodgings/1"))
				return Promise.resolve(
					response(200, {
						id: 1,
						name: "Cabaña",
						pricePerNight: 100,
						imageUrls: [],
						features: [],
					}),
				);
			return Promise.resolve(response(200));
		}),
	);
	render(
		<MemoryRouter
			initialEntries={[
				{
					pathname: "/booking/1",
					state: { checkIn: "2027-07-01", checkOut: "2027-07-04" },
				},
			]}
		>
			<AuthProvider>
				<SessionControls />
				<Routes>
					<Route path="/booking/:lodgingId" element={<BookingPage />} />
					<Route
						path="/booking/confirmation"
						element={<p>Confirmación privada</p>}
					/>
				</Routes>
			</AuthProvider>
		</MemoryRouter>,
	);
	await waitFor(() =>
		expect(screen.getByTestId("session")).toHaveTextContent(/^authenticated$/),
	);
	await screen.findByText("Cabaña");
	await waitFor(() =>
		expect(
			screen.getByRole("button", { name: "Confirmar reserva" }),
		).toBeEnabled(),
	);
	fireEvent.change(screen.getByLabelText("Teléfono"), {
		target: { value: "123456" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Confirmar reserva" }));
	await waitFor(() =>
		expect(
			calls.filter(
				([path, method]) => path.endsWith("/reservations") && method === "POST",
			),
		).toHaveLength(1),
	);
	fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));
	await waitFor(() =>
		expect(calls.some(([path]) => path.endsWith("/auth/logout"))).toBe(true),
	);
	await act(async () =>
		booking.resolve(response(201, { id: 99, secret: "stale private detail" })),
	);
	await act(async () =>
		logout.resolve(response(500, { error: "logout failed" })),
	);
	expect(screen.getByTestId("session")).toHaveTextContent(/^authenticated$/);
	expect(await screen.findByRole("alert")).toHaveTextContent(
		"No pudimos confirmar el resultado de tu reserva. Revisá Mis reservas antes de volver a intentar.",
	);
	expect(
		screen.queryByText(/stale private detail|Confirmación privada/),
	).not.toBeInTheDocument();
	expect(
		calls.filter(
			([path, method]) => path.endsWith("/reservations") && method === "POST",
		),
	).toHaveLength(1);
});
