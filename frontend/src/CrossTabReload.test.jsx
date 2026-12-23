import { act, render, screen } from "@testing-library/react";
import App from "./App";
import { reloadPage } from "./utils/reloadPage";

vi.mock("./utils/reloadPage");

const json = (body) => new Response(JSON.stringify(body));

afterEach(() => {
	vi.unstubAllGlobals();
	window.history.replaceState(null, "", "/");
});

// The browser keeps history.state across a reload, and the confirmation page
// reads the booking from there.
it("does not show the previous account's booking after another tab signs in", async () => {
	let listener;
	let account = "ana";
	vi.stubGlobal(
		"BroadcastChannel",
		class {
			set onmessage(value) {
				listener = value;
			}
			postMessage() {}
			close() {}
		},
	);
	vi.stubGlobal("scrollTo", vi.fn());
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url) =>
			json(
				String(url).endsWith("/auth/me")
					? {
							email: `${account}@example.com`,
							firstName: account,
							lastName: "Prueba",
							role: "USER",
						}
					: [],
			),
		),
	);
	document.cookie = "XSRF-TOKEN=test; path=/";
	window.history.replaceState(
		{
			usr: {
				reservation: {
					id: 77,
					guestName: "Huésped anterior",
					guestEmail: "ana@example.com",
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
	const { unmount } = render(<App />);
	expect(await screen.findByText("Huésped anterior")).toBeVisible();

	account = "beto";
	act(() => listener({ data: "changed" }));
	expect(reloadPage).toHaveBeenCalledTimes(1);
	expect(screen.queryByText("Huésped anterior")).not.toBeInTheDocument();

	unmount();
	render(<App />);
	expect(await screen.findByText("beto")).toBeVisible();
	await act(async () => {});
	expect(screen.queryByText("Huésped anterior")).not.toBeInTheDocument();
});
