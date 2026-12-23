import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import App from "./App";

const json = (body) => new Response(JSON.stringify(body));

afterEach(() => {
	vi.unstubAllGlobals();
	window.history.replaceState(null, "", "/");
});

it.each([
	["shows the booking again to its own account", "Ana@example.com", true],
	["hides the booking from another account", "beto@example.com", false],
])("after the session expires, %s", async (_name, email, visible) => {
	let account = "Ana@example.com";
	vi.stubGlobal("scrollTo", vi.fn());
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url, options) => {
			const path = String(url);
			if (path.endsWith("/auth/login"))
				account = JSON.parse(options.body).email;
			return json(
				/\/auth\/(me|login)$/.test(path)
					? { email: account, firstName: "Cuenta", role: "USER" }
					: [],
			);
		}),
	);
	document.cookie = "XSRF-TOKEN=test; path=/";
	window.history.replaceState(
		{
			usr: {
				reservation: {
					id: 77,
					guestName: "Huésped de la reserva",
					guestEmail: "Ana@example.com",
					checkIn: "2099-07-01",
					checkOut: "2099-07-04",
					totalPrice: 180000,
				},
				lodging: { name: "Cabaña", city: "Bariloche", country: "Argentina" },
			},
		},
		"",
		"/booking/confirmation",
	);
	render(<App />);
	expect(await screen.findByText("Huésped de la reserva")).toBeVisible();

	act(() => window.dispatchEvent(new CustomEvent("auth:unauthorized")));
	fireEvent.change(await screen.findByLabelText("Email"), {
		target: { value: email },
	});
	fireEvent.change(screen.getByLabelText("Contraseña"), {
		target: { value: "Secret1" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));

	await waitFor(() =>
		expect(window.location.pathname).toBe(
			visible ? "/booking/confirmation" : "/",
		),
	);
	if (visible)
		expect(await screen.findByText("Huésped de la reserva")).toBeVisible();
	else
		expect(screen.queryByText("Huésped de la reserva")).not.toBeInTheDocument();
});
