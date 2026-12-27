import { get, post, postMultipart, put, patch, del, getCsrfToken } from "./api";

// NOTE: `api.js` reads `import.meta.env.VITE_API_URL` into a module-level
// `const API_BASE` at import time. Most tests below assert only the
// `endpoint` portion of the URL (the static `./api` import already has a
// fixed `API_BASE` baked in). The "request URL construction" describe block
// further down controls `API_BASE` for real via `vi.resetModules()` plus a
// dynamic `import("./api")`, which re-evaluates the module against a
// freshly stubbed `VITE_API_URL`.
function mockFetchResolved({ ok = true, status = 200, text } = {}) {
	return vi.fn().mockResolvedValue({
		ok,
		status,
		text: text ?? (async () => "{}"),
	});
}

beforeEach(() => {
	document.cookie =
		"XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
});

afterEach(() => {
	vi.unstubAllGlobals();
	document.cookie =
		"XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
});

describe("api service - locale", () => {
	it("asks the backend for Spanish error messages", async () => {
		const fetchMock = mockFetchResolved();
		vi.stubGlobal("fetch", fetchMock);

		await get("/lodgings");

		expect(fetchMock.mock.calls[0][1].headers).toMatchObject({
			"Accept-Language": "es",
		});
	});
});

describe("api service - successful requests", () => {
	it("GET resolves with the parsed JSON body", async () => {
		const fetchMock = mockFetchResolved({
			text: async () => JSON.stringify({ data: 1 }),
		});
		vi.stubGlobal("fetch", fetchMock);

		const result = await get("/lodgings");

		expect(result).toEqual({ data: 1 });
		expect(fetchMock).toHaveBeenCalledWith(
			expect.stringContaining("/lodgings"),
			expect.objectContaining({ method: "GET" }),
		);
	});

	it("POST resolves with the parsed JSON body and serializes the request body", async () => {
		const fetchMock = mockFetchResolved({
			text: async () => JSON.stringify({ id: 1 }),
		});
		vi.stubGlobal("fetch", fetchMock);

		const result = await post("/lodgings", { name: "Test" });

		expect(result).toEqual({ id: 1 });
		expect(fetchMock).toHaveBeenCalledWith(
			expect.stringContaining("/lodgings"),
			expect.objectContaining({
				method: "POST",
				body: JSON.stringify({ name: "Test" }),
			}),
		);
	});

	it("PUT resolves with the parsed JSON body and serializes the request body", async () => {
		const fetchMock = mockFetchResolved({
			text: async () => JSON.stringify({ id: 1, name: "Updated" }),
		});
		vi.stubGlobal("fetch", fetchMock);

		const result = await put("/lodgings/1", { name: "Updated" });

		expect(result).toEqual({ id: 1, name: "Updated" });
		expect(fetchMock).toHaveBeenCalledWith(
			expect.stringContaining("/lodgings/1"),
			expect.objectContaining({
				method: "PUT",
				body: JSON.stringify({ name: "Updated" }),
			}),
		);
	});

	it("DELETE resolves with the parsed JSON body and omits a request body", async () => {
		const fetchMock = mockFetchResolved({
			text: async () => JSON.stringify({ deleted: true }),
		});
		vi.stubGlobal("fetch", fetchMock);

		const result = await del("/lodgings/1");

		expect(result).toEqual({ deleted: true });
		const [, config] = fetchMock.mock.calls[0];
		expect(config.method).toBe("DELETE");
		expect(config.body).toBeUndefined();
	});

	it("PATCH sends an unsafe request without a body", async () => {
		document.cookie = "XSRF-TOKEN=csrf-abc; path=/";
		const fetchMock = mockFetchResolved({
			text: async () => JSON.stringify({ status: "CANCELLED" }),
		});
		vi.stubGlobal("fetch", fetchMock);

		const result = await patch("/reservations/1/cancel");

		expect(result).toEqual({ status: "CANCELLED" });
		expect(fetchMock).toHaveBeenCalledWith(
			expect.stringContaining("/reservations/1/cancel"),
			expect.objectContaining({
				method: "PATCH",
				credentials: "include",
				headers: expect.objectContaining({ "X-XSRF-TOKEN": "csrf-abc" }),
			}),
		);
		expect(fetchMock.mock.calls[0][1].body).toBeUndefined();
	});
});

describe("api service - 204 No Content", () => {
	it("resolves with null and does not attempt to parse a body", async () => {
		const textSpy = vi.fn();
		const fetchMock = vi
			.fn()
			.mockResolvedValue({ ok: true, status: 204, text: textSpy });
		vi.stubGlobal("fetch", fetchMock);

		const result = await get("/lodgings/1");

		expect(result).toBeNull();
		expect(textSpy).not.toHaveBeenCalled();
	});
});

describe("api service - non-OK HTTP errors", () => {
	it("rejects with the server error message when the body is JSON-parseable", async () => {
		const fetchMock = mockFetchResolved({
			ok: false,
			status: 400,
			text: async () => JSON.stringify({ error: "msg" }),
		});
		vi.stubGlobal("fetch", fetchMock);

		await expect(get("/lodgings")).rejects.toThrow("msg");
	});

	it("rejects with a generic status message when the body is unparseable", async () => {
		const fetchMock = vi.fn().mockResolvedValue({
			ok: false,
			status: 500,
			text: async () => "invalid json",
		});
		vi.stubGlobal("fetch", fetchMock);

		await expect(get("/lodgings")).rejects.toThrow("Error 500");
	});

	it("rejects with the specific field validation message instead of the generic error label when fields is present", async () => {
		const fetchMock = mockFetchResolved({
			ok: false,
			status: 400,
			text: async () =>
				JSON.stringify({
					error: "Error de validación",
					status: 400,
					fields: {
						checkOutAfterCheckIn:
							"La fecha de check-out debe ser posterior al check-in",
					},
				}),
		});
		vi.stubGlobal("fetch", fetchMock);

		await expect(post("/reservations", {})).rejects.toThrow(
			"La fecha de check-out debe ser posterior al check-in",
		);
		await expect(post("/reservations", {})).rejects.not.toThrow(
			"Error de validación",
		);
	});

	it("joins multiple field validation messages when fields has more than one entry", async () => {
		const fetchMock = mockFetchResolved({
			ok: false,
			status: 400,
			text: async () =>
				JSON.stringify({
					error: "Error de validación",
					status: 400,
					fields: {
						checkOutAfterCheckIn:
							"La fecha de check-out debe ser posterior al check-in",
						guestPhone: "El teléfono es obligatorio",
					},
				}),
		});
		vi.stubGlobal("fetch", fetchMock);

		await expect(post("/reservations", {})).rejects.toThrow(
			"La fecha de check-out debe ser posterior al check-in El teléfono es obligatorio",
		);
	});

	it("falls back to errorData.error when fields is absent (no regression)", async () => {
		const fetchMock = mockFetchResolved({
			ok: false,
			status: 400,
			text: async () =>
				JSON.stringify({ error: "Error de validación", status: 400 }),
		});
		vi.stubGlobal("fetch", fetchMock);

		await expect(post("/reservations", {})).rejects.toThrow(
			"Error de validación",
		);
	});

	it("falls back to errorData.error when fields is an empty object (no regression)", async () => {
		const fetchMock = mockFetchResolved({
			ok: false,
			status: 400,
			text: async () =>
				JSON.stringify({
					error: "Error de validación",
					status: 400,
					fields: {},
				}),
		});
		vi.stubGlobal("fetch", fetchMock);

		await expect(post("/reservations", {})).rejects.toThrow(
			"Error de validación",
		);
	});

	it("attaches errorData.code onto the thrown error when the server sends one", async () => {
		const fetchMock = mockFetchResolved({
			ok: false,
			status: 409,
			text: async () =>
				JSON.stringify({
					error: "Ese email ya está registrado",
					status: 409,
					code: "duplicate_email",
				}),
		});
		vi.stubGlobal("fetch", fetchMock);

		expect.assertions(1);
		await post("/auth/register", {}).catch((err) => {
			expect(err.code).toBe("duplicate_email");
		});
	});

	it("leaves error.code undefined when the server does not send one (no regression)", async () => {
		const fetchMock = mockFetchResolved({
			ok: false,
			status: 400,
			text: async () =>
				JSON.stringify({ error: "Error de validación", status: 400 }),
		});
		vi.stubGlobal("fetch", fetchMock);

		expect.assertions(1);
		await post("/reservations", {}).catch((err) => {
			expect(err.code).toBeUndefined();
		});
	});
});

describe("api service - credentials", () => {
	it("sends credentials: 'include' on GET requests", async () => {
		const fetchMock = mockFetchResolved();
		vi.stubGlobal("fetch", fetchMock);

		await get("/lodgings");

		expect(fetchMock).toHaveBeenCalledWith(
			expect.stringContaining("/lodgings"),
			expect.objectContaining({ credentials: "include" }),
		);
	});

	it("sends credentials: 'include' on POST/PUT/DELETE requests", async () => {
		const fetchMock = mockFetchResolved();
		vi.stubGlobal("fetch", fetchMock);

		await post("/lodgings", { name: "Test" });
		await put("/lodgings/1", { name: "Test" });
		await del("/lodgings/1");

		for (const [, config] of fetchMock.mock.calls) {
			expect(config.credentials).toBe("include");
		}
	});
});

describe("api service - getCsrfToken", () => {
	it("reads and URL-decodes the XSRF-TOKEN cookie value", () => {
		document.cookie = "XSRF-TOKEN=abc%2Bdef%3Dghi; path=/";

		expect(getCsrfToken()).toBe("abc+def=ghi");
	});

	it("returns null when the XSRF-TOKEN cookie is absent", () => {
		expect(getCsrfToken()).toBeNull();
	});

	it("finds XSRF-TOKEN among multiple cookies", () => {
		document.cookie = "other=value; path=/";
		document.cookie = "XSRF-TOKEN=mytoken; path=/";

		expect(getCsrfToken()).toBe("mytoken");
	});
});

describe("api service - X-XSRF-TOKEN header", () => {
	it("attaches X-XSRF-TOKEN on POST/PUT/DELETE from the XSRF-TOKEN cookie", async () => {
		document.cookie = "XSRF-TOKEN=csrf-abc; path=/";
		const fetchMock = mockFetchResolved();
		vi.stubGlobal("fetch", fetchMock);

		await post("/lodgings", { name: "Test" });
		await put("/lodgings/1", { name: "Test" });
		await del("/lodgings/1");

		for (const [, config] of fetchMock.mock.calls) {
			expect(config.headers).toMatchObject({ "X-XSRF-TOKEN": "csrf-abc" });
		}
	});

	it("does not attach X-XSRF-TOKEN on GET requests", async () => {
		document.cookie = "XSRF-TOKEN=csrf-abc; path=/";
		const fetchMock = mockFetchResolved();
		vi.stubGlobal("fetch", fetchMock);

		await get("/lodgings");

		const [, config] = fetchMock.mock.calls[0];
		expect(config.headers).not.toHaveProperty("X-XSRF-TOKEN");
	});

	it("never sets an Authorization header", async () => {
		const fetchMock = mockFetchResolved();
		vi.stubGlobal("fetch", fetchMock);

		await get("/lodgings");
		await post("/lodgings", { name: "Test" });

		for (const [, config] of fetchMock.mock.calls) {
			expect(config.headers).not.toHaveProperty("Authorization");
		}
	});
});

describe("api service - 401 unauthorized", () => {
	it("cancels both skipped protected 401 streams without waiting for or leaking cancellation failures", async () => {
		const firstCancel = vi.fn(() => Promise.reject(new Error("cancel failed")));
		const secondCancel = vi.fn(() => new Promise(() => {}));
		let attempts = 0;
		const fetchMock = vi.fn(async (url) => {
			if (url.includes("/auth/refresh")) {
				return new Response("{}", { status: 200 });
			}
			const cancel = attempts++ === 0 ? firstCancel : secondCancel;
			return new Response(new ReadableStream({ cancel }), { status: 401 });
		});
		vi.stubGlobal("fetch", fetchMock);
		const eventSpy = vi.fn();
		window.addEventListener("auth:unauthorized", eventSpy);
		try {
			await expect(get("/lodgings")).rejects.toThrow("Sesión expirada");
			expect(firstCancel).toHaveBeenCalledTimes(1);
			expect(secondCancel).toHaveBeenCalledTimes(1);
			expect(attempts).toBe(2);
			expect(fetchMock).toHaveBeenCalledTimes(3);
			expect(eventSpy).toHaveBeenCalledTimes(1);
		} finally {
			window.removeEventListener("auth:unauthorized", eventSpy);
		}
	});

	it("cancels the initial silent 401 stream and preserves the retried error body", async () => {
		const cancel = vi.fn();
		let attempts = 0;
		const fetchMock = vi.fn(async (url) => {
			if (url.includes("/auth/refresh")) {
				return new Response("{}", { status: 200 });
			}
			if (attempts++ === 0) {
				return new Response(new ReadableStream({ cancel }), { status: 401 });
			}
			return new Response('{"error":"No autenticado"}', { status: 401 });
		});
		vi.stubGlobal("fetch", fetchMock);
		const eventSpy = vi.fn();
		window.addEventListener("auth:unauthorized", eventSpy);
		try {
			await expect(get("/auth/me")).rejects.toMatchObject({
				message: "No autenticado",
				status: 401,
			});
			expect(cancel).toHaveBeenCalledTimes(1);
			expect(attempts).toBe(2);
			expect(fetchMock).toHaveBeenCalledTimes(3);
			expect(eventSpy).not.toHaveBeenCalled();
		} finally {
			window.removeEventListener("auth:unauthorized", eventSpy);
		}
	});

	it("dispatches auth:unauthorized once for a protected API 401 that still 401s after the refresh-and-retry attempt", async () => {
		// Since PR4/WU5, a protected 401 first attempts a single refresh-and-retry
		// (see the "refresh coordination" describe block below) before giving up.
		// /auth/refresh itself succeeds here, but the retried request still 401s
		// (e.g. some other reason invalidated the session) — the `alreadyRetried`
		// guard must then dispatch auth:unauthorized exactly once, with no loop.
		const fetchMock = vi.fn((url) => {
			if (url.includes("/auth/refresh")) {
				return Promise.resolve({
					ok: true,
					status: 200,
					text: async () => JSON.stringify({}),
				});
			}
			return Promise.resolve({
				ok: false,
				status: 401,
				text: async () => JSON.stringify({}),
			});
		});
		vi.stubGlobal("fetch", fetchMock);

		const eventSpy = vi.fn();
		window.addEventListener("auth:unauthorized", eventSpy);

		await expect(get("/lodgings")).rejects.toThrow("Sesión expirada");
		expect(eventSpy).toHaveBeenCalledTimes(1);
		expect(eventSpy.mock.calls[0][0]).toBeInstanceOf(CustomEvent);
		expect(eventSpy.mock.calls[0][0].type).toBe("auth:unauthorized");
		const lodgingsCalls = fetchMock.mock.calls.filter(([url]) =>
			url.includes("/lodgings"),
		);
		expect(lodgingsCalls).toHaveLength(2); // original + single retry, no loop

		window.removeEventListener("auth:unauthorized", eventSpy);
	});

	it("keeps the caller signal connected across a successful refresh-and-retry", async () => {
		const controller = new AbortController();
		const addAbortListener = vi.spyOn(controller.signal, "addEventListener");
		let lodgingsAttempts = 0;
		const fetchMock = vi.fn((url) => {
			if (url.includes("/auth/refresh")) {
				return Promise.resolve({
					ok: true,
					status: 200,
					text: async () => JSON.stringify({}),
				});
			}
			lodgingsAttempts += 1;
			return Promise.resolve(
				lodgingsAttempts === 1
					? { ok: false, status: 401, text: async () => JSON.stringify({}) }
					: {
							ok: true,
							status: 200,
							text: async () => JSON.stringify({ data: 1 }),
						},
			);
		});
		vi.stubGlobal("fetch", fetchMock);

		await expect(
			get("/lodgings", { signal: controller.signal }),
		).resolves.toEqual({
			data: 1,
		});

		expect(lodgingsAttempts).toBe(2);
		expect(addAbortListener).toHaveBeenCalledTimes(2);
		expect(addAbortListener).toHaveBeenNthCalledWith(
			1,
			"abort",
			expect.any(Function),
			{
				once: true,
			},
		);
		expect(addAbortListener).toHaveBeenNthCalledWith(
			2,
			"abort",
			expect.any(Function),
			{
				once: true,
			},
		);
	});

	it("refreshes the session and retries /auth/me once when the initial bootstrap returns 401", async () => {
		let meAttempts = 0;
		const fetchMock = vi.fn((url) => {
			if (url.includes("/auth/refresh")) {
				return Promise.resolve({
					ok: true,
					status: 200,
					text: async () => JSON.stringify({ email: "test@example.com" }),
				});
			}
			if (url.includes("/auth/me")) {
				meAttempts += 1;
				if (meAttempts === 1) {
					return Promise.resolve({
						ok: false,
						status: 401,
						text: async () => JSON.stringify({ error: "No autenticado" }),
					});
				}
				return Promise.resolve({
					ok: true,
					status: 200,
					text: async () => JSON.stringify({ email: "test@example.com" }),
				});
			}
			throw new Error(`Unexpected URL: ${url}`);
		});
		vi.stubGlobal("fetch", fetchMock);

		const eventSpy = vi.fn();
		window.addEventListener("auth:unauthorized", eventSpy);

		await expect(get("/auth/me")).resolves.toEqual({
			email: "test@example.com",
		});
		expect(meAttempts).toBe(2);
		expect(eventSpy).not.toHaveBeenCalled();

		window.removeEventListener("auth:unauthorized", eventSpy);
	});

	it("treats an unauthenticated /auth/me bootstrap as logged out without dispatching auth:unauthorized when /auth/refresh also returns 401", async () => {
		const hitCounts = {};
		const fetchMock = vi.fn((url) => {
			if (url.includes("/auth/refresh")) {
				hitCounts["/auth/refresh"] = (hitCounts["/auth/refresh"] || 0) + 1;
				return Promise.resolve({
					ok: false,
					status: 401,
					text: async () => JSON.stringify({ error: "Sesión inválida" }),
				});
			}
			hitCounts["/auth/me"] = (hitCounts["/auth/me"] || 0) + 1;
			return Promise.resolve({
				ok: false,
				status: 401,
				text: async () => JSON.stringify({ error: "No autenticado" }),
			});
		});
		vi.stubGlobal("fetch", fetchMock);

		const eventSpy = vi.fn();
		window.addEventListener("auth:unauthorized", eventSpy);

		await expect(get("/auth/me")).rejects.toThrow("Sesión inválida");
		expect(hitCounts["/auth/me"]).toBe(1);
		expect(hitCounts["/auth/refresh"]).toBe(1);
		expect(eventSpy).not.toHaveBeenCalled();

		window.removeEventListener("auth:unauthorized", eventSpy);
	});

	it("does not dispatch auth:unauthorized if /auth/me still returns 401 after a successful /auth/refresh", async () => {
		let meAttempts = 0;
		const fetchMock = vi.fn((url) => {
			if (url.includes("/auth/refresh")) {
				return Promise.resolve({
					ok: true,
					status: 200,
					text: async () => JSON.stringify({}),
				});
			}
			meAttempts += 1;
			return Promise.resolve({
				ok: false,
				status: 401,
				text: async () => JSON.stringify({ error: "No autenticado" }),
			});
		});
		vi.stubGlobal("fetch", fetchMock);

		const eventSpy = vi.fn();
		window.addEventListener("auth:unauthorized", eventSpy);

		await expect(get("/auth/me")).rejects.toThrow("No autenticado");
		expect(meAttempts).toBe(2);
		expect(eventSpy).not.toHaveBeenCalled();

		window.removeEventListener("auth:unauthorized", eventSpy);
	});

	it("rejects with the real backend error message and does NOT dispatch auth:unauthorized for failed login", async () => {
		const fetchMock = vi.fn().mockResolvedValue({
			ok: false,
			status: 401,
			text: async () => JSON.stringify({ error: "Credenciales inválidas" }),
		});
		vi.stubGlobal("fetch", fetchMock);

		const eventSpy = vi.fn();
		window.addEventListener("auth:unauthorized", eventSpy);

		await expect(
			post("/auth/login", { email: "a@a.com", password: "wrong" }),
		).rejects.toThrow("Credenciales inválidas");
		expect(eventSpy).not.toHaveBeenCalled();

		window.removeEventListener("auth:unauthorized", eventSpy);
	});
});

describe("api service - refresh-and-retry does not rotate CSRF", () => {
	it("reuses the existing X-XSRF-TOKEN on the retried request instead of fetching a new one", async () => {
		document.cookie = "XSRF-TOKEN=csrf-original; path=/";

		const hitCounts = {};
		const fetchMock = vi.fn((url) => {
			if (url.includes("/auth/refresh")) {
				// Refresh rotates the session cookies server-side but does NOT
				// rotate the CSRF cookie (design ADR: "refresh does not rotate CSRF").
				return Promise.resolve({
					ok: true,
					status: 200,
					text: async () => JSON.stringify({}),
				});
			}
			hitCounts[url] = (hitCounts[url] || 0) + 1;
			if (hitCounts[url] === 1) {
				return Promise.resolve({
					ok: false,
					status: 401,
					text: async () => JSON.stringify({}),
				});
			}
			return Promise.resolve({
				ok: true,
				status: 200,
				text: async () => JSON.stringify({ status: "CANCELLED" }),
			});
		});
		vi.stubGlobal("fetch", fetchMock);

		const result = await patch("/reservations/1/cancel");

		expect(result).toEqual({ status: "CANCELLED" });

		const csrfBootstrapCalls = fetchMock.mock.calls.filter(([url]) =>
			url.includes("/auth/csrf"),
		);
		expect(csrfBootstrapCalls).toHaveLength(0);

		const cancelCalls = fetchMock.mock.calls.filter(([url]) =>
			url.includes("/reservations/1/cancel"),
		);
		expect(cancelCalls).toHaveLength(2);
		for (const [, config] of cancelCalls) {
			expect(config.headers).toMatchObject({ "X-XSRF-TOKEN": "csrf-original" });
		}
	});
});

describe("api service - session renewal on protected routes", () => {
	/** Answers the protected request with `statuses` in order; refresh succeeds. */
	function stubSession(statuses, onRefresh = () => {}) {
		const fetchMock = vi.fn(async (url) => {
			if (url.endsWith("/auth/refresh")) {
				onRefresh();
				return new Response("{}", { status: 200 });
			}
			const status = statuses.shift();
			return new Response(status === 200 ? '{"data":1}' : "{}", { status });
		});
		vi.stubGlobal("fetch", fetchMock);
		return fetchMock;
	}

	const sent = (fetchMock) =>
		fetchMock.mock.calls.map(
			([url, config]) => `${config.method} ${url.replace(/^.*\/api/, "")}`,
		);

	it.each(["/favorites", "/reservations/my"])(
		"refreshes once and replays %s when it is the first request to answer 401",
		async (endpoint) => {
			const fetchMock = stubSession([401, 200]);

			await expect(get(endpoint)).resolves.toEqual({ data: 1 });

			expect(sent(fetchMock)).toEqual([
				`GET ${endpoint}`,
				"POST /auth/refresh",
				`GET ${endpoint}`,
			]);
		},
	);

	it("replays a write exactly once with the same method and the current CSRF token", async () => {
		document.cookie = "XSRF-TOKEN=csrf-before; path=/";
		const fetchMock = stubSession([401, 200], () => {
			document.cookie = "XSRF-TOKEN=csrf-current; path=/";
		});

		await expect(post("/favorites/7")).resolves.toEqual({ data: 1 });

		expect(sent(fetchMock)).toEqual([
			"POST /favorites/7",
			"POST /auth/refresh",
			"POST /favorites/7",
		]);
		expect(fetchMock.mock.calls[2][1].headers).toMatchObject({
			"X-XSRF-TOKEN": "csrf-current",
		});
	});

	it("propagates a 403 without trying to refresh the session", async () => {
		const fetchMock = stubSession([403]);

		await expect(get("/favorites")).rejects.toMatchObject({ status: 403 });

		expect(sent(fetchMock)).toEqual(["GET /favorites"]);
	});
});

describe("api service - request URL construction", () => {
	it("builds the request URL from the real VITE_API_URL evaluated at module import time", async () => {
		vi.resetModules();
		vi.stubEnv("VITE_API_URL", "http://test-base");

		const { get: scopedGet } = await import("./api");

		const fetchMock = mockFetchResolved({
			text: async () => JSON.stringify({ data: 1 }),
		});
		vi.stubGlobal("fetch", fetchMock);

		await scopedGet("/lodgings");

		expect(fetchMock).toHaveBeenCalledWith(
			"http://test-base/lodgings",
			expect.objectContaining({ method: "GET" }),
		);
	});

	it("falls back to the local backend in development when VITE_API_URL is missing", async () => {
		vi.resetModules();
		vi.stubEnv("VITE_API_URL", undefined);
		vi.stubEnv("DEV", true);

		const { get: scopedGet } = await import("./api");

		const fetchMock = mockFetchResolved();
		vi.stubGlobal("fetch", fetchMock);

		await scopedGet("/lodgings");

		expect(fetchMock.mock.calls[0][0]).toBe(
			"http://localhost:8080/api/lodgings",
		);
		vi.unstubAllEnvs();
	});
});

describe("api service - resolveApiBase", () => {
	it("uses VITE_API_URL when it is set", async () => {
		const { resolveApiBase } = await import("./api");
		expect(resolveApiBase({ VITE_API_URL: "/api", DEV: false })).toBe("/api");
	});

	it("treats a blank VITE_API_URL as missing", async () => {
		const { resolveApiBase } = await import("./api");
		expect(resolveApiBase({ VITE_API_URL: "  ", DEV: true })).toBe(
			"http://localhost:8080/api",
		);
	});

	it("fails loudly in a production build without VITE_API_URL", async () => {
		const { resolveApiBase } = await import("./api");
		expect(() => resolveApiBase({ DEV: false })).toThrow(
			"VITE_API_URL no está definida",
		);
	});
});

describe("api service - response bodies", () => {
	it.each([200, 201, 202, 204])(
		"accepts an empty successful %i body",
		async (status) => {
			vi.stubGlobal(
				"fetch",
				vi.fn().mockResolvedValue(new Response(null, { status })),
			);
			await expect(get("/lodgings")).resolves.toBeNull();
		},
	);

	it("rejects malformed successful JSON without exposing the body or URL", async () => {
		vi.stubGlobal(
			"fetch",
			vi
				.fn()
				.mockResolvedValue(new Response("private payload", { status: 200 })),
		);
		await expect(post("/private-url", { value: 1 })).rejects.toMatchObject({
			message: "No pudimos procesar la respuesta del servidor.",
		});
	});

	it("retains HTTP metadata for malformed error JSON", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(new Response("invalid", { status: 503 })),
		);
		await expect(get("/lodgings")).rejects.toMatchObject({
			message: "Error 503",
			status: 503,
			hasServerMessage: false,
		});
	});

	it.each([200, 503])(
		"reports a body read failure for status %i instead of treating it as JSON",
		async (status) => {
			vi.stubGlobal(
				"fetch",
				vi.fn().mockResolvedValue({
					ok: status === 200,
					status,
					text: async () => {
						throw new TypeError("stream failed");
					},
				}),
			);
			await expect(get("/lodgings")).rejects.toMatchObject({
				message:
					"No pudimos conectarnos con el servidor. Revisá tu conexión o intentá de nuevo más tarde.",
				status,
			});
		},
	);

	it("preserves caller abort while reading a response body", async () => {
		const controller = new AbortController();
		vi.stubGlobal(
			"fetch",
			vi.fn(async (_url, { signal }) => ({
				ok: true,
				status: 200,
				text: () =>
					new Promise((_resolve, reject) =>
						signal.addEventListener("abort", () =>
							reject(new DOMException("Aborted", "AbortError")),
						),
					),
			})),
		);
		const pending = get("/lodgings", { signal: controller.signal });
		await Promise.resolve();
		controller.abort();
		await expect(pending).rejects.toMatchObject({ name: "AbortError" });
	});

	it.each([200, 503])(
		"times out a stalled body after headers for status %i",
		async (status) => {
			vi.useFakeTimers();
			vi.stubGlobal(
				"fetch",
				vi.fn(async (_url, { signal }) => ({
					ok: status === 200,
					status,
					text: () =>
						new Promise((_resolve, reject) =>
							signal.addEventListener("abort", () =>
								reject(new DOMException("Aborted", "AbortError")),
							),
						),
				})),
			);
			const pending = get("/lodgings");
			const assertion = expect(pending).rejects.toThrow(
				"La solicitud tardó demasiado. Intentá de nuevo.",
			);
			await vi.advanceTimersByTimeAsync(15_000);
			await assertion;
			expect(vi.getTimerCount()).toBe(0);
			vi.useRealTimers();
		},
	);
});

describe("api service - multipart uploads", () => {
	it("preserves CSRF and credentials while letting the browser set the multipart boundary", async () => {
		document.cookie = "XSRF-TOKEN=csrf-upload; path=/";
		const fetchMock = mockFetchResolved({
			text: async () =>
				JSON.stringify({ url: "https://example.com/image.png" }),
		});
		vi.stubGlobal("fetch", fetchMock);

		const formData = new FormData();
		formData.append(
			"file",
			new File(["image"], "image.png", { type: "image/png" }),
		);

		await expect(postMultipart("/upload", formData)).resolves.toEqual({
			url: "https://example.com/image.png",
		});

		const [, config] = fetchMock.mock.calls[0];
		expect(config).toMatchObject({
			method: "POST",
			credentials: "include",
			body: formData,
		});
		expect(config.headers).toMatchObject({ "X-XSRF-TOKEN": "csrf-upload" });
		expect(config.headers).not.toHaveProperty("Content-Type");
		expect(config.signal).toBeInstanceOf(AbortSignal);
	});
});

describe("api service - request timeout", () => {
	/**
	 * A backend that accepts the connection and never answers leaves fetch pending
	 * forever. Without a deadline the caller's loading state never resolves, so the UI
	 * shows a spinner with no way out and no error to render.
	 */
	function neverAnswers() {
		return vi.fn(
			(_url, config) =>
				new Promise((_resolve, reject) => {
					config.signal?.addEventListener("abort", () => {
						const aborted = new Error("The operation was aborted.");
						aborted.name = "AbortError";
						reject(aborted);
					});
				}),
		);
	}

	afterEach(() => {
		vi.useRealTimers();
	});

	it("passes an abort signal to fetch", async () => {
		const fetchMock = mockFetchResolved();
		vi.stubGlobal("fetch", fetchMock);

		await get("/lodgings");

		const [, config] = fetchMock.mock.calls[0];
		expect(config.signal).toBeInstanceOf(AbortSignal);
	});

	it("forwards a caller signal through GET requests", async () => {
		vi.useFakeTimers();
		vi.stubGlobal("fetch", neverAnswers());
		const controller = new AbortController();

		const pending = get("/lodgings", { signal: controller.signal });
		const assertion = expect(pending).rejects.toMatchObject({
			name: "AbortError",
		});
		controller.abort();
		await vi.advanceTimersByTimeAsync(60_000);

		await assertion;
	});

	it("rejects with a user-facing message when the backend never answers", async () => {
		vi.useFakeTimers();
		vi.stubGlobal("fetch", neverAnswers());

		const pending = get("/lodgings");
		const assertion = expect(pending).rejects.toThrow(/tard(ó|o) demasiado/i);
		await vi.advanceTimersByTimeAsync(60_000);

		await assertion;
	});

	it("does not surface the raw AbortError name to the caller", async () => {
		vi.useFakeTimers();
		vi.stubGlobal("fetch", neverAnswers());

		const pending = get("/lodgings");
		const assertion = expect(pending).rejects.not.toThrow(/abort/i);
		await vi.advanceTimersByTimeAsync(60_000);

		await assertion;
	});

	it("keeps caller-requested aborts distinguishable from deadline timeouts", async () => {
		vi.stubGlobal("fetch", neverAnswers());
		const controller = new AbortController();
		const formData = new FormData();
		formData.append(
			"file",
			new File(["image"], "image.png", { type: "image/png" }),
		);

		const pending = postMultipart("/upload", formData, {
			signal: controller.signal,
		});
		controller.abort();

		await expect(pending).rejects.toMatchObject({ name: "AbortError" });
	});

	/** The deadline must be cleared on a normal response, not left armed. */
	it("leaves a request that answered in time untouched when the deadline would have fired", async () => {
		vi.useFakeTimers();
		const fetchMock = mockFetchResolved({
			text: async () => JSON.stringify({ data: 1 }),
		});
		vi.stubGlobal("fetch", fetchMock);

		await expect(get("/lodgings")).resolves.toEqual({ data: 1 });
		expect(vi.getTimerCount()).toBe(0);
	});
});

describe("api service - network failures", () => {
	it("translates raw fetch TypeError (Failed to fetch) into a user-facing Spanish message", async () => {
		const networkError = new TypeError("Failed to fetch");
		vi.stubGlobal("fetch", vi.fn().mockRejectedValue(networkError));

		await expect(get("/lodgings")).rejects.toThrow(
			"No pudimos conectarnos con el servidor. Revisá tu conexión o intentá de nuevo más tarde.",
		);
	});
});
