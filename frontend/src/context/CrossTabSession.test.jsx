import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "./AuthContext";
import { useAuth } from "../hooks/useAuth";
import { cancelReservation } from "../services/reservationService";
import { reloadPage } from "../utils/reloadPage";

vi.mock("../utils/reloadPage");

// Same delivery rule as the browser: every other open channel with the same
// name gets the message, never the one that sent it.
class FakeBroadcastChannel {
	static open = new Set();
	constructor(name) {
		this.name = name;
		FakeBroadcastChannel.open.add(this);
	}
	postMessage(data) {
		for (const channel of FakeBroadcastChannel.open)
			if (channel !== this && channel.name === this.name)
				channel.onmessage?.({ data });
	}
	close() {
		FakeBroadcastChannel.open.delete(this);
	}
}

const json = (status, body = {}) =>
	new Response(status === 204 ? null : JSON.stringify(body), { status });

function Consumer() {
	const { user, sessionStatus, login, register, logout } = useAuth();
	const ignore = () => {};
	return (
		<>
			<span data-testid="status">{sessionStatus}</span>
			<span data-testid="user">{user?.email || "none"}</span>
			<button onClick={() => login("a", "b").catch(ignore)}>login</button>
			<button onClick={() => register("a", "b", "c", "d").catch(ignore)}>
				register
			</button>
			<button onClick={() => logout().catch(ignore)}>logout</button>
		</>
	);
}

let otherTab;
let csrfFails;

async function openTab({ actionStatus = 200 } = {}) {
	csrfFails = false;
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url) => {
			const path = new URL(url, window.location.href).pathname;
			if (path.endsWith("/auth/me")) return json(200, { email: "ana@test" });
			if (path.endsWith("/auth/csrf")) return json(csrfFails ? 503 : 200);
			return json(actionStatus, { email: "beto@test" });
		}),
	);
	const view = render(
		<MemoryRouter>
			<AuthProvider>
				<Consumer />
			</AuthProvider>
		</MemoryRouter>,
	);
	await waitFor(() =>
		expect(screen.getByTestId("user")).toHaveTextContent("ana@test"),
	);
	const [tab] = FakeBroadcastChannel.open;
	otherTab = new FakeBroadcastChannel(tab.name);
	otherTab.onmessage = vi.fn();
	return view;
}

beforeEach(() => {
	document.cookie = "XSRF-TOKEN=test; path=/";
	vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
});

afterEach(() => {
	otherTab?.close();
	otherTab = undefined;
	vi.unstubAllGlobals();
});

describe("session changes across tabs", () => {
	it.each([
		["login", 200],
		["register", 201],
		["logout", 204],
	])(
		"tells the other tabs after a %s, without account data",
		async (action, actionStatus) => {
			await openTab({ actionStatus });
			await act(async () => screen.getByText(action).click());

			await waitFor(() => expect(otherTab.onmessage).toHaveBeenCalledTimes(1));
			expect(otherTab.onmessage).toHaveBeenCalledWith({ data: "changed" });
			expect(reloadPage).not.toHaveBeenCalled();
		},
	);

	it.each(["login", "register", "logout"])(
		"stays quiet when the %s fails",
		async (action) => {
			await openTab({ actionStatus: 500 });
			await act(async () => screen.getByText(action).click());

			expect(otherTab.onmessage).not.toHaveBeenCalled();
		},
	);

	it("tells the other tabs when the sign-in changed the cookies but its CSRF step failed", async () => {
		await openTab();
		csrfFails = true;
		await act(async () => screen.getByText("login").click());

		expect(otherTab.onmessage).toHaveBeenCalledTimes(1);
	});

	it("hides the old account and reloads when another tab changes the session", async () => {
		await openTab();
		act(() => otherTab.postMessage("changed"));

		expect(reloadPage).toHaveBeenCalledTimes(1);
		expect(screen.getByTestId("user")).toHaveTextContent("none");
		expect(screen.getByTestId("status")).toHaveTextContent("loading");
	});

	it("stops listening when the app is closed", async () => {
		const { unmount } = await openTab();
		unmount();
		otherTab.postMessage("changed");

		expect(reloadPage).not.toHaveBeenCalled();
		expect(FakeBroadcastChannel.open.size).toBe(1);
	});

	it("keeps working in a browser without BroadcastChannel", async () => {
		vi.stubGlobal("BroadcastChannel", undefined);
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => json(200, { email: "ana@test" })),
		);
		render(
			<MemoryRouter>
				<AuthProvider>
					<Consumer />
				</AuthProvider>
			</MemoryRouter>,
		);
		await waitFor(() =>
			expect(screen.getByTestId("user")).toHaveTextContent("ana@test"),
		);
		await act(async () => screen.getByText("login").click());

		expect(screen.getByTestId("status")).toHaveTextContent("authenticated");
	});

	it.each(["/auth/me", "/auth/csrf"])(
		"ignores the old account when its check (%s) ends after the change",
		async (held) => {
			let release;
			vi.stubGlobal(
				"fetch",
				vi.fn(async (url) => {
					if (url.endsWith(held))
						await new Promise((resolve) => {
							release = resolve;
						});
					return json(200, { email: "ana@test" });
				}),
			);
			render(
				<MemoryRouter>
					<AuthProvider>
						<Consumer />
					</AuthProvider>
				</MemoryRouter>,
			);
			await waitFor(() => expect(release).toBeDefined());
			const [tab] = FakeBroadcastChannel.open;
			otherTab = new FakeBroadcastChannel(tab.name);
			act(() => otherTab.postMessage("changed"));
			await act(async () => {
				release();
				await new Promise((resolve) => setTimeout(resolve, 0));
			});

			expect(screen.getByTestId("user")).toHaveTextContent("none");
			expect(screen.getByTestId("status")).toHaveTextContent("loading");
		},
	);

	it("does not show a sign-in that ends after another tab changed the session", async () => {
		await openTab();
		const answer = fetch.getMockImplementation();
		let release;
		fetch.mockImplementation(async (url) => {
			if (url.endsWith("/auth/csrf"))
				await new Promise((resolve) => {
					release = resolve;
				});
			return answer(url);
		});
		await act(async () => screen.getByText("login").click());
		await waitFor(() => expect(release).toBeDefined());
		act(() => otherTab.postMessage("changed"));
		await act(async () => {
			release();
			await new Promise((resolve) => setTimeout(resolve, 0));
		});

		expect(screen.getByTestId("user")).toHaveTextContent("none");
		expect(screen.getByTestId("status")).toHaveTextContent("loading");
	});

	it("does not repeat a request of the old account as the new one", async () => {
		await openTab();
		let release;
		const cancel = vi.fn(async () => json(401));
		fetch.mockImplementation(async (url) => {
			if (url.endsWith("/cancel")) return cancel();
			await new Promise((resolve) => {
				release = resolve;
			});
			return json(200);
		});
		const result = cancelReservation(1).catch((error) => error);
		await waitFor(() => expect(release).toBeDefined());
		act(() => otherTab.postMessage("changed"));
		await act(async () => release());

		expect(await result).toBeInstanceOf(Error);
		expect(cancel).toHaveBeenCalledTimes(1);
	});

	it("keeps working when the browser refuses to open the channel", async () => {
		vi.stubGlobal(
			"BroadcastChannel",
			class {
				constructor() {
					throw new DOMException("denied", "SecurityError");
				}
			},
		);
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => json(200, { email: "ana@test" })),
		);
		render(
			<MemoryRouter>
				<AuthProvider>
					<Consumer />
				</AuthProvider>
			</MemoryRouter>,
		);

		await waitFor(() =>
			expect(screen.getByTestId("user")).toHaveTextContent("ana@test"),
		);
	});
});
