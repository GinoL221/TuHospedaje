import { get, post } from "./api";
import { getCurrentUser, login, logout, register } from "./authService";

function deferred() {
	let resolve;
	const promise = new Promise((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

function response(status, value = {}) {
	return {
		status,
		ok: status >= 200 && status < 300,
		text: async () => JSON.stringify(value),
	};
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	document.cookie =
		"XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
});

describe("session transitions", () => {
	it.each([200, 401])(
		"drains an old refresh returning %s before login without replay or notification",
		async (status) => {
			const refresh = deferred();
			const calls = [];
			const unauthorized = vi.spyOn(window, "dispatchEvent");
			document.cookie = "XSRF-TOKEN=test; path=/";
			vi.stubGlobal(
				"fetch",
				vi.fn((url) => {
					const path = new URL(url, window.location.href).pathname;
					calls.push(path);
					if (path.endsWith("/protected"))
						return Promise.resolve(response(401));
					if (path.endsWith("/auth/refresh")) return refresh.promise;
					return Promise.resolve(response(200));
				}),
			);
			const old = get("/protected").catch((error) => error);
			await vi.waitFor(() =>
				expect(calls.some((p) => p.endsWith("/auth/refresh"))).toBe(true),
			);
			const next = login("new@example.com", "password");
			await Promise.resolve();
			const loginStartedEarly = calls.some((p) => p.endsWith("/auth/login"));
			refresh.resolve(response(status));
			await old;
			await next;
			expect(loginStartedEarly).toBe(false);
			expect(unauthorized).not.toHaveBeenCalled();
			expect(calls.filter((p) => p.endsWith("/protected"))).toHaveLength(1);
			unauthorized.mockRestore();
		},
	);

	it("does not refresh an old request that returns 401 after logout", async () => {
		const original = deferred();
		const calls = [];
		const unauthorized = vi.spyOn(window, "dispatchEvent");
		vi.stubGlobal(
			"fetch",
			vi.fn((url) => {
				const path = new URL(url, window.location.href).pathname;
				calls.push(path);
				if (path.endsWith("/protected")) return original.promise;
				return Promise.resolve(response(200));
			}),
		);
		const old = get("/protected").catch((error) => error);
		await logout();
		original.resolve(response(401));
		await old;
		expect(calls.some((p) => p.endsWith("/auth/refresh"))).toBe(false);
		expect(unauthorized).not.toHaveBeenCalled();
		unauthorized.mockRestore();
	});

	it("ignores a replay 401 after login", async () => {
		const replay = deferred();
		let protectedCalls = 0;
		const unauthorized = vi.spyOn(window, "dispatchEvent");
		document.cookie = "XSRF-TOKEN=test; path=/";
		vi.stubGlobal(
			"fetch",
			vi.fn((url) => {
				if (url.endsWith("/protected")) {
					protectedCalls += 1;
					return protectedCalls === 1
						? Promise.resolve(response(401))
						: replay.promise;
				}
				return Promise.resolve(response(200));
			}),
		);
		const old = get("/protected").catch((error) => error);
		await vi.waitFor(() => expect(protectedCalls).toBe(2));
		await login("new@example.com", "password");
		replay.resolve(response(401));
		await old;
		expect(unauthorized).not.toHaveBeenCalled();
		unauthorized.mockRestore();
	});

	it("serializes interactive actions through CSRF and rejects writes during transition", async () => {
		const csrf = deferred();
		const calls = [];
		document.cookie = "XSRF-TOKEN=test; path=/";
		vi.stubGlobal(
			"fetch",
			vi.fn((url) => {
				const path = new URL(url, window.location.href).pathname;
				calls.push(path);
				if (path.endsWith("/auth/csrf")) return csrf.promise;
				return Promise.resolve(response(200));
			}),
		);
		const first = login("new@example.com", "password");
		await vi.waitFor(() =>
			expect(calls.some((p) => p.endsWith("/auth/csrf"))).toBe(true),
		);
		const second = logout();
		const rejected = await post("/protected", { value: 1 }).catch(
			(error) => error,
		);
		await Promise.resolve();
		const logoutStarted = calls.some((p) => p.endsWith("/auth/logout"));
		csrf.resolve(response(200));
		await Promise.all([first, second]);
		expect(rejected).toBeInstanceOf(Error);
		expect(rejected.message).toBe(
			"La solicitud se descartó por un cambio de sesión.",
		);
		expect(logoutStarted).toBe(false);
		expect(calls.some((p) => p.endsWith("/protected"))).toBe(false);
		expect(calls.some((p) => p.endsWith("/auth/logout"))).toBe(true);
	});

	it("allows public browsing during login without refreshing a 401", async () => {
		const pending = deferred();
		const calls = [];
		const dispatch = vi.spyOn(window, "dispatchEvent");
		document.cookie = "XSRF-TOKEN=test; path=/";
		vi.stubGlobal(
			"fetch",
			vi.fn((url) => {
				const path = new URL(url, window.location.href).pathname;
				calls.push(path);
				if (path.endsWith("/auth/login")) return pending.promise;
				return Promise.resolve(
					response(path.endsWith("/categories") ? 401 : 200, {
						result: "public",
					}),
				);
			}),
		);
		const action = login("a@example.com", "p");
		await vi.waitFor(() =>
			expect(calls.some((p) => p.endsWith("/auth/login"))).toBe(true),
		);
		const result = await get("/lodgings/search").catch((error) => error);
		const failure = await get("/categories").catch((error) => error);
		pending.resolve(response(200));
		await action;
		expect(result).toEqual({ result: "public" });
		expect(failure).toBeInstanceOf(Error);
		expect(calls.some((p) => p.endsWith("/auth/refresh"))).toBe(false);
		expect(dispatch).not.toHaveBeenCalled();
	});

	it("keeps catalog endpoints available but blocks identity-specific reads during logout", async () => {
		const pending = deferred();
		const paths = [];
		vi.stubGlobal(
			"fetch",
			vi.fn((url) => {
				const path = new URL(url, window.location.href).pathname;
				paths.push(path);
				return path.endsWith("/auth/logout")
					? pending.promise
					: Promise.resolve(response(200, { public: true }));
			}),
		);
		const action = logout();
		await vi.waitFor(() =>
			expect(paths.some((p) => p.endsWith("/auth/logout"))).toBe(true),
		);
		const publicPaths = [
			"/categories",
			"/features/1",
			"/policies",
			"/lodgings/1",
			"/lodgings/1/availability?days=2",
			"/ratings/lodging/1",
		];
		const results = await Promise.all(publicPaths.map((path) => get(path)));
		const rejected = await Promise.allSettled([
			get("/lodgings/admin"),
			get("/ratings/lodging/1/eligibility"),
			get("/favorites"),
		]);
		pending.resolve(response(200));
		await action;
		expect(results).toEqual(publicPaths.map(() => ({ public: true })));
		expect(rejected.map((result) => result.status)).toEqual([
			"rejected",
			"rejected",
			"rejected",
		]);
		expect(
			paths.some(
				(path) =>
					path.endsWith("/lodgings/admin") ||
					path.endsWith("/eligibility") ||
					path.endsWith("/favorites"),
			),
		).toBe(false);
	});

	it.each([200, 409])(
		"does not deliver a stale private %s response after logout",
		async (status) => {
			const privateResponse = deferred();
			vi.stubGlobal(
				"fetch",
				vi.fn((url) =>
					url.endsWith("/reservations/my")
						? privateResponse.promise
						: Promise.resolve(response(200)),
				),
			);
			const old = get("/reservations/my").catch((error) => error);
			await logout();
			privateResponse.resolve(
				response(status, { error: "private server detail" }),
			);
			const error = await old;
			expect(error).toBeInstanceOf(Error);
			expect(error.message).not.toContain("private server detail");
		},
	);

	it("discards stale private errors without claiming a failed logout expired the session", async () => {
		const privateResponse = deferred();
		const logoutResponse = deferred();
		vi.stubGlobal(
			"fetch",
			vi.fn((url) =>
				url.endsWith("/reservations/my")
					? privateResponse.promise
					: logoutResponse.promise,
			),
		);
		const old = get("/reservations/my").catch((error) => error);
		const action = logout().catch((error) => error);
		privateResponse.resolve(response(409, { error: "private server detail" }));
		const error = await old;
		logoutResponse.resolve(response(500));
		expect(await action).toMatchObject({ status: 500 });
		expect(error.message).not.toMatch(/private server detail|Sesión expirada/);
	});

	it("waits for every started session CSRF before changing identity, even if one fails", async () => {
		const csrf1 = deferred();
		const csrf2 = deferred();
		const calls = [];
		let csrfCount = 0;
		document.cookie = "XSRF-TOKEN=test; path=/";
		vi.stubGlobal(
			"fetch",
			vi.fn((url) => {
				const path = new URL(url, window.location.href).pathname;
				calls.push(path);
				if (path.endsWith("/auth/csrf"))
					return ++csrfCount === 1 ? csrf1.promise : csrf2.promise;
				return Promise.resolve(response(200, { email: "old@example.com" }));
			}),
		);
		const first = getCurrentUser().catch((error) => error);
		const second = getCurrentUser().catch((error) => error);
		await vi.waitFor(() => expect(csrfCount).toBe(2));
		const action = logout();
		await Promise.resolve();
		const startedEarly = calls.some((p) => p.endsWith("/auth/logout"));
		csrf1.resolve(response(500));
		await first;
		await Promise.resolve();
		const startedAfterOne = calls.some((p) => p.endsWith("/auth/logout"));
		csrf2.resolve(response(200));
		await Promise.all([second, action]);
		expect(startedEarly).toBe(false);
		expect(startedAfterOne).toBe(false);
		expect(calls.some((p) => p.endsWith("/auth/logout"))).toBe(true);
	});

	it.each(["login", "register"])(
		"aborts an uncooperative logout before %s",
		async (nextAction) => {
			const pending = deferred();
			const calls = [];
			let logoutSignal;
			const dispatch = vi.spyOn(window, "dispatchEvent");
			document.cookie = "XSRF-TOKEN=test; path=/";
			vi.stubGlobal(
				"fetch",
				vi.fn((url, options) => {
					const path = new URL(url, window.location.href).pathname;
					calls.push(path);
					if (path.endsWith("/auth/logout")) {
						logoutSignal = options.signal;
						return pending.promise;
					}
					return Promise.resolve(response(200));
				}),
			);
			const old = logout().catch((error) => error);
			await vi.waitFor(() => expect(logoutSignal).toBeDefined());
			const next =
				nextAction === "login" ? login("a", "b") : register("a", "b", "c", "d");
			const actionPath = `/auth/${nextAction}`;
			const checkStarted = () => {
				expect(calls.some((p) => p.endsWith(actionPath))).toBe(true);
			};
			let started = true;
			try {
				await vi.waitFor(checkStarted, { timeout: 150 });
			} catch {
				started = false;
			}
			const aborted = logoutSignal.aborted;
			pending.resolve(response(401));
			const [cancelled] = await Promise.all([old, next]);
			expect(cancelled).toMatchObject({ name: "AbortError" });
			expect(started).toBe(true);
			expect(aborted).toBe(true);
			expect(calls.some((p) => p.endsWith("/auth/refresh"))).toBe(false);
			expect(dispatch).not.toHaveBeenCalled();
		},
	);

	it("skips a queued logout superseded by a later login", async () => {
		const pending = deferred();
		const calls = [];
		let loginCount = 0;
		document.cookie = "XSRF-TOKEN=test; path=/";
		vi.stubGlobal(
			"fetch",
			vi.fn((url) => {
				const path = new URL(url, window.location.href).pathname;
				calls.push(path);
				if (path.endsWith("/auth/login") && ++loginCount === 1)
					return pending.promise;
				return Promise.resolve(response(200));
			}),
		);
		const first = login("a", "b");
		await vi.waitFor(() => expect(loginCount).toBe(1));
		const skipped = logout().catch((error) => error);
		const next = login("c", "d");
		pending.resolve(response(200));
		const [, cancelled] = await Promise.all([first, skipped, next]);
		expect(cancelled).toMatchObject({ name: "AbortError" });
		expect(calls.some((p) => p.endsWith("/auth/logout"))).toBe(false);
		expect(loginCount).toBe(2);
	});

	it("does not cancel a shared logout refresh and drains it before login", async () => {
		const refresh = deferred();
		const calls = [];
		let refreshSignal;
		document.cookie = "XSRF-TOKEN=test; path=/";
		vi.stubGlobal(
			"fetch",
			vi.fn((url, options) => {
				const path = new URL(url, window.location.href).pathname;
				calls.push(path);
				if (path.endsWith("/auth/logout"))
					return Promise.resolve(response(401));
				if (path.endsWith("/auth/refresh")) {
					refreshSignal = options.signal;
					return refresh.promise;
				}
				return Promise.resolve(response(200));
			}),
		);
		const old = logout().catch((error) => error);
		await vi.waitFor(() => expect(refreshSignal).toBeDefined());
		const next = login("a", "b");
		expect(await old).toMatchObject({ name: "AbortError" });
		await Promise.resolve();
		const startedEarly = calls.some((path) => path.endsWith("/auth/login"));
		const refreshAborted = refreshSignal.aborted;
		refresh.resolve(response(200));
		await next;
		expect(startedEarly).toBe(false);
		expect(refreshAborted).toBe(false);
		const logoutCalls = calls.filter((path) => path.endsWith("/auth/logout"));
		expect(logoutCalls).toHaveLength(1);
	});

	it("aborts a logout replay without letting its late 401 notify", async () => {
		const replay = deferred();
		let logoutCount = 0;
		let replaySignal;
		const dispatch = vi.spyOn(window, "dispatchEvent");
		document.cookie = "XSRF-TOKEN=test; path=/";
		vi.stubGlobal(
			"fetch",
			vi.fn((url, options) => {
				if (url.endsWith("/auth/logout")) {
					logoutCount += 1;
					if (logoutCount === 1) return Promise.resolve(response(401));
					replaySignal = options.signal;
					return replay.promise;
				}
				return Promise.resolve(response(200));
			}),
		);
		const old = logout().catch((error) => error);
		await vi.waitFor(() => expect(replaySignal).toBeDefined());
		const next = login("a", "b");
		const [cancelled] = await Promise.all([old, next]);
		expect(cancelled).toMatchObject({ name: "AbortError" });
		const aborted = replaySignal.aborted;
		replay.resolve(response(401));
		await Promise.resolve();
		expect(aborted).toBe(true);
		expect(dispatch).not.toHaveBeenCalled();
		expect(logoutCount).toBe(2);
	});

	it("continues after a failed transition and retains logout refresh behavior", async () => {
		let logoutCalls = 0;
		vi.stubGlobal(
			"fetch",
			vi.fn((url) => {
				if (url.endsWith("/auth/register"))
					return Promise.resolve(response(400));
				if (url.endsWith("/auth/logout")) {
					logoutCalls += 1;
					return Promise.resolve(response(logoutCalls === 1 ? 401 : 200));
				}
				return Promise.resolve(response(200));
			}),
		);
		await expect(register("A", "B", "a@b.com", "p")).rejects.toMatchObject({
			status: 400,
		});
		await expect(logout()).resolves.toEqual({});
		expect(logoutCalls).toBe(2);
	});
});
