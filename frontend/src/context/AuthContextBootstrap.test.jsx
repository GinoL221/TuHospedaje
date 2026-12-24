import * as transitions from "../services/sessionTransitions";
import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "./AuthContext";
import { useAuth } from "../hooks/useAuth";

const user = { email: "test@example.com", role: "USER" };
const response = (status, body = {}) => ({
	ok: status >= 200 && status < 300,
	status,
	text: async () => JSON.stringify(body),
});

function Consumer() {
	const {
		user,
		loading,
		sessionStatus,
		retrySession,
		login,
		register,
		logout,
		logoutError,
	} = useAuth();
	return (
		<>
			<span data-testid="status">{sessionStatus}</span>
			<span data-testid="loading">{String(loading)}</span>
			<span data-testid="user">{user?.email ?? "none"}</span>
			<span data-testid="logout-error">{logoutError}</span>
			<button onClick={() => retrySession()}>retry</button>
			<button onClick={() => login("a", "b").catch(() => {})}>login</button>
			<button onClick={() => register("a", "b", "c", "d").catch(() => {})}>
				register
			</button>
			<button onClick={() => logout().catch(() => {})}>logout</button>
		</>
	);
}
function mount() {
	return render(
		<MemoryRouter>
			<AuthProvider>
				<Consumer />
			</AuthProvider>
		</MemoryRouter>,
	);
}
// Exercise the provider independently of HTTP serialization. These response
// orders are deliberately impossible with the transition queue enabled.
function allowOutOfOrderResponses() {
	vi.spyOn(transitions, "transitionSession").mockImplementation((action) =>
		action(),
	);
}
function setup(responses) {
	const fetch = vi.fn().mockImplementation(() => {
		const next = responses.shift();
		return typeof next === "function" ? next() : Promise.resolve(next);
	});
	vi.stubGlobal("fetch", fetch);
	return fetch;
}
async function status(value) {
	await waitFor(() =>
		expect(screen.getByTestId("status").textContent).toBe(value),
	);
}
beforeEach(() => {
	document.cookie =
		"XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
});
afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	document.cookie =
		"XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
});

describe("session bootstrap and retry", () => {
	it("recognizes only a silent refresh rejection as anonymous", async () => {
		const fetch = setup([response(401), response(401)]);
		const events = vi.spyOn(window, "dispatchEvent");
		mount();
		await status("unauthenticated");
		expect(screen.getByTestId("user")).toHaveTextContent("none");
		expect(fetch).toHaveBeenCalledTimes(2);
		await act(async () => screen.getByText("retry").click());
		expect(fetch).toHaveBeenCalledTimes(2);
		expect(events).not.toHaveBeenCalledWith(
			expect.objectContaining({ type: "auth:unauthorized" }),
		);
		events.mockRestore();
	});
	it.each([
		["second identity 401", [response(401), response(200), response(401)]],
		["csrf 401", [response(200, user), response(401)]],
		["missing csrf cookie", [response(200, user), response(200)]],
		["server 403", [response(403)]],
		["server 429", [response(429)]],
		["server 500", [response(500)]],
		["network", [() => Promise.reject(new TypeError("offline"))]],
		["invalid identity", [response(200, null)]],
		["invalid JSON", [{ ok: true, status: 200, text: async () => "{" }]],
		["refresh 503", [response(401), response(503)]],
		[
			"refresh body timeout",
			[
				response(401),
				{
					ok: false,
					status: 401,
					text: () =>
						Promise.reject(
							Object.assign(new Error("timeout"), { name: "AbortError" }),
						),
				},
			],
		],
		[
			"timeout",
			[
				() =>
					Promise.reject(
						Object.assign(new Error("timeout"), { name: "AbortError" }),
					),
			],
		],
	])("marks %s unavailable", async (_name, responses) => {
		setup(responses);
		mount();
		await status("unavailable");
		expect(screen.getByTestId("user")).toHaveTextContent("none");
		expect(screen.getByTestId("loading")).toHaveTextContent("false");
	});
	it("deduplicates retries and restores the authenticated user", async () => {
		let resolve;
		const fetch = setup([
			response(500),
			() =>
				new Promise((r) => {
					resolve = r;
				}),
			response(200),
		]);
		mount();
		await status("unavailable");
		await act(async () => {
			screen.getByText("retry").click();
			screen.getByText("retry").click();
		});
		await status("loading");
		expect(fetch).toHaveBeenCalledTimes(2);
		document.cookie = "XSRF-TOKEN=ready; path=/";
		await act(async () => resolve(response(200, user)));
		await status("authenticated");
		expect(screen.getByTestId("user")).toHaveTextContent(user.email);
	});
	it.each(["login", "register", "logout"])(
		"blocks retry during %s and unlocks it after failure",
		async (action) => {
			let resolveAction;
			const fetch = setup([
				response(500),
				() =>
					new Promise((resolve) => {
						resolveAction = resolve;
					}),
				response(200, user),
				response(200),
			]);
			mount();
			await status("unavailable");
			await act(async () => screen.getByText(action).click());
			await act(async () => screen.getByText("retry").click());
			expect(fetch).toHaveBeenCalledTimes(2);
			expect(screen.getByTestId("status")).toHaveTextContent("unavailable");
			// A 5xx sign-in is uncertain and checks the session by itself.
			await act(async () =>
				resolveAction(response(action === "logout" ? 500 : 400)),
			);
			document.cookie = "XSRF-TOKEN=ready; path=/";
			await act(async () => screen.getByText("retry").click());
			await status("authenticated");
			expect(fetch).toHaveBeenCalledTimes(4);
		},
	);
	it.each(["login", "register", "logout"])(
		"does not let retry supersede a successful %s",
		async (action) => {
			let resolveAction;
			const fetch = setup([
				response(500),
				() =>
					new Promise((resolve) => {
						resolveAction = resolve;
					}),
				response(200),
			]);
			mount();
			await status("unavailable");
			await act(async () => screen.getByText(action).click());
			await act(async () => screen.getByText("retry").click());
			expect(fetch).toHaveBeenCalledTimes(2);
			document.cookie = "XSRF-TOKEN=ready; path=/";
			await act(async () => resolveAction(response(200, user)));
			await status(action === "logout" ? "unauthenticated" : "authenticated");
			expect(screen.getByTestId("user")).toHaveTextContent(
				action === "logout" ? "none" : user.email,
			);
		},
	);
	it.each(["login", "register"])(
		"publishes successful %s after an older unauthorized event",
		async (action) => {
			let resolveAction;
			const fetch = setup([
				response(500),
				() =>
					new Promise((resolve) => {
						resolveAction = resolve;
					}),
				response(200),
			]);
			mount();
			await status("unavailable");
			await act(async () => screen.getByText(action).click());
			await act(async () =>
				window.dispatchEvent(new CustomEvent("auth:unauthorized")),
			);
			await status("unauthenticated");
			await act(async () => screen.getByText("retry").click());
			expect(fetch).toHaveBeenCalledTimes(2);
			document.cookie = "XSRF-TOKEN=ready; path=/";
			await act(async () => resolveAction(response(200, user)));
			await waitFor(() =>
				expect(screen.getByTestId("status")).toHaveTextContent(
					/^authenticated$/,
				),
			);
			expect(screen.getByTestId("user")).toHaveTextContent(user.email);
			expect(fetch).toHaveBeenCalledTimes(3);
		},
	);
	it("signs out when a logout is confirmed after an unauthorized event and newer login", async () => {
		allowOutOfOrderResponses();
		let resolveLogout;
		setup([
			response(500),
			() =>
				new Promise((resolve) => {
					resolveLogout = resolve;
				}),
			response(200, user),
			response(200),
		]);
		mount();
		await status("unavailable");
		await act(async () => screen.getByText("logout").click());
		await act(async () =>
			window.dispatchEvent(new CustomEvent("auth:unauthorized")),
		);
		document.cookie = "XSRF-TOKEN=ready; path=/";
		await act(async () => screen.getByText("login").click());
		await waitFor(() =>
			expect(screen.getByTestId("status")).toHaveTextContent(/^authenticated$/),
		);
		// Every confirmed logout clears the cookies, including the newer ones.
		await act(async () => resolveLogout(response(204)));
		expect(screen.getByTestId("user")).toHaveTextContent("none");
		expect(screen.getByTestId("status")).toHaveTextContent(/^unauthenticated$/);
	});
	it("does not publish a stale logout error after a newer login", async () => {
		let resolveLogout;
		setup([
			response(500),
			() =>
				new Promise((resolve) => {
					resolveLogout = resolve;
				}),
			response(200, user),
			response(200),
		]);
		mount();
		await status("unavailable");
		await act(async () => screen.getByText("logout").click());
		document.cookie = "XSRF-TOKEN=ready; path=/";
		await act(async () => screen.getByText("login").click());
		await status("authenticated");
		await act(async () =>
			resolveLogout(response(500, { error: "stale logout" })),
		);
		expect(screen.getByTestId("logout-error")).toBeEmptyDOMElement();
		expect(screen.getByTestId("user")).toHaveTextContent(user.email);
	});
	it("ignores a retry result superseded by login", async () => {
		let resolve;
		setup([
			response(500),
			() =>
				new Promise((r) => {
					resolve = r;
				}),
			response(200, user),
			response(200),
			response(200),
		]);
		mount();
		await status("unavailable");
		await act(async () => screen.getByText("retry").click());
		document.cookie = "XSRF-TOKEN=ready; path=/";
		await act(async () => screen.getByText("login").click());
		await status("authenticated");
		await act(async () =>
			resolve(response(200, { ...user, email: "stale@example.com" })),
		);
		expect(screen.getByTestId("user")).toHaveTextContent(user.email);
	});
	it("ignores a retry result superseded by registration", async () => {
		let resolve;
		setup([
			response(500),
			() =>
				new Promise((r) => {
					resolve = r;
				}),
			response(200, user),
			response(200),
			response(200),
		]);
		mount();
		await status("unavailable");
		await act(async () => screen.getByText("retry").click());
		document.cookie = "XSRF-TOKEN=ready; path=/";
		await act(async () => screen.getByText("register").click());
		await status("authenticated");
		await act(async () =>
			resolve(response(200, { ...user, email: "stale@example.com" })),
		);
		expect(screen.getByTestId("user")).toHaveTextContent(user.email);
	});
	it("ignores a retry result after unauthorized notification", async () => {
		let resolve;
		setup([
			response(500),
			() =>
				new Promise((r) => {
					resolve = r;
				}),
			response(200),
		]);
		mount();
		await status("unavailable");
		await act(async () => screen.getByText("retry").click());
		await act(async () =>
			window.dispatchEvent(new CustomEvent("auth:unauthorized")),
		);
		await status("unauthenticated");
		document.cookie = "XSRF-TOKEN=ready; path=/";
		await act(async () => resolve(response(200, user)));
		expect(screen.getByTestId("status")).toHaveTextContent("unauthenticated");
	});
	it("ignores a retry result after unmount", async () => {
		let resolve;
		setup([
			response(500),
			() =>
				new Promise((r) => {
					resolve = r;
				}),
			response(200),
		]);
		const view = mount();
		await status("unavailable");
		await act(async () => screen.getByText("retry").click());
		view.unmount();
		document.cookie = "XSRF-TOKEN=ready; path=/";
		await act(async () => resolve(response(200, user)));
		expect(screen.queryByTestId("status")).not.toBeInTheDocument();
	});
	it("ignores a retry result superseded by logout", async () => {
		let resolve;
		setup([
			response(500),
			() =>
				new Promise((r) => {
					resolve = r;
				}),
			response(200),
			response(200),
		]);
		mount();
		await status("unavailable");
		await act(async () => screen.getByText("retry").click());
		await act(async () => screen.getByText("logout").click());
		await status("unauthenticated");
		document.cookie = "XSRF-TOKEN=ready; path=/";
		await act(async () => resolve(response(200, user)));
		expect(screen.getByTestId("status")).toHaveTextContent("unauthenticated");
		expect(screen.getByTestId("user")).toHaveTextContent("none");
	});
});

describe("confirmed logout superseded by another action", () => {
	it.each([
		["logout", 503],
		["login", 401],
		["register", 409],
	])(
		"stays signed out when a newer %s fails after the logout succeeded",
		async (action, failure) => {
			document.cookie = "XSRF-TOKEN=ready; path=/";
			let resolveLogout;
			let resolveNewer;
			setup([
				response(200, user),
				response(204),
				() =>
					new Promise((resolve) => {
						resolveLogout = resolve;
					}),
				() =>
					new Promise((resolve) => {
						resolveNewer = resolve;
					}),
			]);
			mount();
			await waitFor(() =>
				expect(screen.getByTestId("user")).toHaveTextContent(user.email),
			);
			await act(async () => screen.getByText("logout").click());
			await act(async () => screen.getByText(action).click());
			await act(async () => resolveLogout(response(204)));
			await act(async () => resolveNewer(response(failure)));
			expect(screen.getByTestId("user")).toHaveTextContent("none");
			expect(screen.getByTestId("loading")).toHaveTextContent("false");
		},
	);
});

describe("sign-in confirmed after a newer logout", () => {
	it.each([
		["login", 204],
		["login", 503],
		["register", 204],
		["register", 503],
	])(
		"shows the user when %s succeeds after a logout %s",
		async (action, logoutStatus) => {
			allowOutOfOrderResponses();
			document.cookie = "XSRF-TOKEN=ready; path=/";
			const other = { ...user, email: "other@example.com" };
			let resolveSignIn;
			setup([
				response(200, user),
				response(204),
				() =>
					new Promise((resolve) => {
						resolveSignIn = resolve;
					}),
				response(logoutStatus),
				response(204),
			]);
			mount();
			await waitFor(() =>
				expect(screen.getByTestId("user")).toHaveTextContent(user.email),
			);
			await act(async () => screen.getByText(action).click());
			await act(async () => screen.getByText("logout").click());
			await act(async () => resolveSignIn(response(200, other)));
			await waitFor(() =>
				expect(screen.getByTestId("user")).toHaveTextContent(other.email),
			);
			expect(screen.getByTestId("status")).toHaveTextContent(/^authenticated$/);
		},
	);
});

it("ignores a session retry that answers after a confirmed logout", async () => {
	allowOutOfOrderResponses();
	document.cookie = "XSRF-TOKEN=ready; path=/";
	let resolveLogout;
	let resolveCheck;
	setup([
		response(500),
		() =>
			new Promise((resolve) => {
				resolveLogout = resolve;
			}),
		response(401),
		() =>
			new Promise((resolve) => {
				resolveCheck = resolve;
			}),
		response(204),
	]);
	mount();
	await status("unavailable");
	await act(async () => screen.getByText("logout").click());
	await act(async () => screen.getByText("login").click());
	await act(async () => screen.getByText("retry").click());
	await status("loading");
	await act(async () => resolveLogout(response(204)));
	await status("unauthenticated");
	await act(async () => resolveCheck(response(200, user)));
	expect(screen.getByTestId("user")).toHaveTextContent("none");
	expect(screen.getByTestId("status")).toHaveTextContent(/^unauthenticated$/);
});

describe("session checks around confirmed actions", () => {
	const deferred = () => {
		let resolve;
		return [
			() =>
				new Promise((done) => {
					resolve = done;
				}),
			(value) => act(async () => resolve(value)),
		];
	};

	it.each([
		["login", 200],
		["login", 401],
		["register", 200],
		["register", 503],
	])(
		"keeps a confirmed %s when an older retry answers %s",
		async (action, checkStatus) => {
			allowOutOfOrderResponses();
			document.cookie = "XSRF-TOKEN=ready; path=/";
			const other = { ...user, email: "other@example.com" };
			const [signIn, resolveSignIn] = deferred();
			const [check, resolveCheck] = deferred();
			setup([
				response(500),
				signIn,
				response(503),
				check,
				response(204),
				response(401),
				response(401),
			]);
			mount();
			await status("unavailable");
			await act(async () => screen.getByText(action).click());
			await act(async () => screen.getByText("logout").click());
			await act(async () => screen.getByText("retry").click());
			await status("loading");
			await resolveSignIn(response(200, other));
			await status("authenticated");
			await resolveCheck(response(checkStatus, user));
			expect(screen.getByTestId("user")).toHaveTextContent(other.email);
			await status("authenticated");
		},
	);

	it("shows the error of a failed logout after an older one succeeded", async () => {
		document.cookie = "XSRF-TOKEN=ready; path=/";
		const [first, resolveFirst] = deferred();
		const [signIn, resolveSignIn] = deferred();
		const [last, resolveLast] = deferred();
		setup([
			response(200, user),
			response(204),
			first,
			signIn,
			response(204),
			last,
		]);
		mount();
		await status("authenticated");
		await act(async () => screen.getByText("logout").click());
		await act(async () => screen.getByText("login").click());
		await act(async () => screen.getByText("logout").click());
		await resolveFirst(response(204));
		await resolveSignIn(response(200, user));
		await status("authenticated");
		await resolveLast(response(503, { error: "logout failed" }));
		expect(screen.getByTestId("logout-error")).toHaveTextContent(
			"logout failed",
		);
	});

	it.each(["login", "register"])(
		"checks the session again when a rejected %s interrupted the first check",
		async (action) => {
			const [check] = deferred();
			setup([check, response(401), response(401), response(401)]);
			mount();
			await status("loading");
			await act(async () => screen.getByText(action).click());
			await status("unauthenticated");
		},
	);
});

it.each(
	["login", "register"].flatMap((action) =>
		[204, 503].map((code) => [action, code]),
	),
)(
	"sends logout after %s and its CSRF check (logout %s)",
	async (action, code) => {
		document.cookie = "XSRF-TOKEN=ready; path=/";
		let finish, csrf;
		const other = { ...user, email: "new@example.test" };
		const fetch = setup([
			response(200, user),
			response(204),
			() =>
				new Promise((r) => {
					finish = r;
				}),
			() =>
				new Promise((r) => {
					csrf = r;
				}),
			response(code, { error: "logout failed" }),
		]);
		mount();
		await status("authenticated");
		await act(async () => screen.getByText(action).click());
		await act(async () => screen.getByText("logout").click());
		expect(fetch).toHaveBeenCalledTimes(3);
		await act(async () => finish(response(200, other)));
		expect(fetch).toHaveBeenCalledTimes(4);
		expect(fetch.mock.calls[3][0]).toMatch(/csrf$/);
		await act(async () => csrf(response(204)));
		expect(fetch).toHaveBeenCalledTimes(5);
		expect(fetch.mock.calls[4][0]).toMatch(/auth\/logout$/);
		await status(code === 204 ? "unauthenticated" : "authenticated");
		expect(screen.getByTestId("user").textContent).toBe(
			code === 204 ? "none" : other.email,
		);
		expect(screen.getByTestId("logout-error").textContent).toBe(
			code === 204 ? "" : "logout failed",
		);
	},
);
