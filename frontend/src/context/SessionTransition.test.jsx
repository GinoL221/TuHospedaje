import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "./AuthContext";
import { useAuth } from "../hooks/useAuth";
import { get } from "../services/api";

const response = (status, data = {}) => ({
	status,
	ok: status >= 200 && status < 300,
	text: async () => JSON.stringify(data),
});

function deferred() {
	let resolve;
	const promise = new Promise((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

function Consumer() {
	const { user, sessionStatus, logout, login, register, logoutError } =
		useAuth();
	return (
		<>
			<span data-testid="status">{sessionStatus}</span>
			<span data-testid="user">{user?.email || "none"}</span>
			<span data-testid="error">{logoutError}</span>
			<button onClick={() => logout().catch(() => {})}>logout</button>
			<button onClick={() => login("bad", "bad").catch(() => {})}>login</button>
			<button onClick={() => register("a", "b", "bad", "bad").catch(() => {})}>
				register
			</button>
		</>
	);
}

async function setup(logouts, actionStatus) {
	const calls = [];
	document.cookie = "XSRF-TOKEN=test; path=/";
	vi.stubGlobal(
		"fetch",
		vi.fn((url) => {
			const path = new URL(url, window.location.href).pathname;
			calls.push(path);
			if (path.endsWith("/auth/me"))
				return Promise.resolve(response(200, { email: "old@example.com" }));
			if (path.endsWith("/auth/logout")) return logouts.shift().promise;
			if (path.endsWith("/auth/login") || path.endsWith("/auth/register"))
				return Promise.resolve(
					response(actionStatus, { email: "new@example.com" }),
				);
			return Promise.resolve(response(200));
		}),
	);
	render(
		<MemoryRouter initialEntries={["/login"]}>
			<AuthProvider>
				<Consumer />
			</AuthProvider>
		</MemoryRouter>,
	);
	await waitFor(() =>
		expect(screen.getByTestId("user")).toHaveTextContent("old@example.com"),
	);
	return calls;
}

afterEach(() => {
	vi.unstubAllGlobals();
	document.cookie =
		"XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
});

describe("confirmed session transitions", () => {
	it.each(
		["login", "register"].flatMap((action) =>
			[false, true].map((duringRefresh) => [action, duringRefresh]),
		),
	)(
		"retries logout before failed %s queued during refresh: %s",
		async (action, duringRefresh) => {
			const first = deferred();
			const refresh = deferred();
			const calls = [];
			document.cookie = "XSRF-TOKEN=test; path=/";
			vi.stubGlobal(
				"fetch",
				vi.fn((url) => {
					const path = new URL(url, window.location.href).pathname;
					calls.push(path.split("/").pop());
					if (path.endsWith("/auth/me"))
						return Promise.resolve(response(200, { email: "old@example.com" }));
					if (path.endsWith("/auth/logout"))
						return calls.filter((call) => call === "logout").length === 1
							? first.promise
							: Promise.resolve(response(200));
					if (path.endsWith("/auth/refresh")) return refresh.promise;
					if (path.endsWith(`/auth/${action}`))
						return Promise.resolve(response(401));
					return Promise.resolve(response(200));
				}),
			);
			render(
				<MemoryRouter initialEntries={["/login"]}>
					<AuthProvider>
						<Consumer />
					</AuthProvider>
				</MemoryRouter>,
			);
			await waitFor(() =>
				expect(screen.getByTestId("user")).toHaveTextContent("old@example.com"),
			);
			await act(async () => screen.getByText("logout").click());
			await waitFor(() => expect(calls).toContain("logout"));
			if (!duringRefresh)
				await act(async () => screen.getByText(action).click());
			await act(async () => first.resolve(response(401)));
			await waitFor(() => expect(calls).toContain("refresh"));
			if (duringRefresh)
				await act(async () => screen.getByText(action).click());
			await act(async () => refresh.resolve(response(200)));
			await waitFor(() => expect(calls).toContain(action));
			expect(
				calls.filter((call) => ["logout", "refresh", action].includes(call)),
			).toEqual(["logout", "refresh", "logout", action]);
			expect(screen.getByTestId("status")).toHaveTextContent("unauthenticated");
			expect(screen.getByTestId("user")).toHaveTextContent("none");
		},
	);
	it.each(
		["login", "register"].flatMap((action) =>
			[200, 500].map((status) => [action, status]),
		),
	)(
		"queues a newer logout after failed %s (first logout %s)",
		async (action, status) => {
			const first = deferred();
			const second = deferred();
			const calls = await setup([first, second], 401);
			await act(async () => screen.getByText("logout").click());
			await waitFor(() =>
				expect(
					calls.filter((path) => path.endsWith("/auth/logout")),
				).toHaveLength(1),
			);
			await act(async () => screen.getByText(action).click());
			await act(async () => screen.getByText("logout").click());
			await act(async () => first.resolve(response(status)));
			const order = calls
				.filter(
					(path) =>
						path.endsWith("/auth/logout") || path.endsWith(`/auth/${action}`),
				)
				.map((path) => path.split("/").pop());
			await act(async () => second.resolve(response(200)));
			expect(order).toEqual(["logout", action, "logout"]);
			expect(screen.getByTestId("user")).toHaveTextContent("none");
		},
	);

	it.each(["login", "register"])(
		"clears old logout error after successful %s",
		async (action) => {
			const failure = deferred();
			const calls = await setup([failure], 200);
			await act(async () => screen.getByText("logout").click());
			await waitFor(() =>
				expect(calls.some((path) => path.endsWith("/auth/logout"))).toBe(true),
			);
			await act(async () =>
				failure.resolve(response(500, { error: "logout failed" })),
			);
			await waitFor(() =>
				expect(screen.getByTestId("error")).toHaveTextContent("logout failed"),
			);
			await act(async () => screen.getByText(action).click());
			await waitFor(() =>
				expect(screen.getByTestId("user")).toHaveTextContent("new@example.com"),
			);
			expect(screen.getByTestId("error")).toBeEmptyDOMElement();
		},
	);
	it.each(
		["login", "register"].flatMap((action) =>
			[false, true].flatMap((withRefresh) =>
				[200, 500].map((logoutStatus) => [action, withRefresh, logoutStatus]),
			),
		),
	)(
		"finishes confirmed logout before failed %s (refresh %s, logout %s)",
		async (action, withRefresh, logoutStatus) => {
			const refresh = deferred();
			const logout = deferred();
			const calls = [];
			document.cookie = "XSRF-TOKEN=test; path=/";
			vi.stubGlobal(
				"fetch",
				vi.fn((url) => {
					const path = new URL(url, window.location.href).pathname;
					calls.push(path);
					if (path.endsWith("/auth/me"))
						return Promise.resolve(response(200, { email: "old@example.com" }));
					if (path.endsWith("/reservations/my"))
						return Promise.resolve(response(401));
					if (path.endsWith("/auth/refresh")) return refresh.promise;
					if (path.endsWith("/auth/logout")) return logout.promise;
					if (path.endsWith(`/auth/${action}`))
						return Promise.resolve(response(401));
					return Promise.resolve(response(200));
				}),
			);
			render(
				<MemoryRouter initialEntries={["/login"]}>
					<AuthProvider>
						<Consumer />
					</AuthProvider>
				</MemoryRouter>,
			);
			await waitFor(() =>
				expect(screen.getByTestId("status")).toHaveTextContent("authenticated"),
			);
			let old;
			if (withRefresh) {
				old = get("/reservations/my").catch(() => {});
				await waitFor(() =>
					expect(calls.some((path) => path.endsWith("/auth/refresh"))).toBe(
						true,
					),
				);
			}
			await act(async () => screen.getByText("logout").click());
			await act(async () => screen.getByText(action).click());
			if (withRefresh) {
				await act(async () => refresh.resolve(response(200)));
				await old;
			}
			const logoutStarted = await waitFor(
				() =>
					expect(calls.some((path) => path.endsWith("/auth/logout"))).toBe(
						true,
					),
				{ timeout: 200 },
			).then(
				() => true,
				() => false,
			);
			const loginBeforeLogout = calls.some((path) =>
				path.endsWith(`/auth/${action}`),
			);
			await act(async () =>
				logout.resolve(response(logoutStatus, { error: "logout failed" })),
			);
			await waitFor(() =>
				expect(calls.some((path) => path.endsWith(`/auth/${action}`))).toBe(
					true,
				),
			);
			expect(logoutStarted).toBe(true);
			expect(loginBeforeLogout).toBe(false);
			expect(screen.getByTestId("status")).toHaveTextContent(
				logoutStatus === 200 ? "unauthenticated" : "authenticated",
			);
			expect(screen.getByTestId("user")).toHaveTextContent(
				logoutStatus === 200 ? "none" : "old@example.com",
			);
			if (logoutStatus === 500)
				expect(screen.getByTestId("error")).toHaveTextContent("logout failed");
		},
	);
});
