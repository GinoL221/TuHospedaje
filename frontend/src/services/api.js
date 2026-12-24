// Circular by design: refreshCoordinator.js imports `post` from this module
// to call POST /auth/refresh. Both sides only reference the import inside
// function bodies (never at module-evaluation time), so ESM's hoisted
// function-declaration bindings resolve this safely.
import { ensureRefreshed } from "./refreshCoordinator";
import {
	currentLogoutSignal,
	isCurrentSession,
	sessionSnapshot,
} from "./sessionTransitions";

// Evaluated once at module import time (top-level), so vi.stubEnv calls
// made after this module is first imported (e.g. in beforeEach) will not
// change API_BASE; use vi.resetModules() + a dynamic import() to re-evaluate it.
const DEV_API_FALLBACK = "http://localhost:8080/api";

// A missing VITE_API_URL used to turn every request into `undefined/<endpoint>`,
// a relative URL that hit the Vite server and failed with an opaque 404.
// In development we fall back to the default local backend; a production build
// without it is a misconfiguration and must fail loudly instead.
export function resolveApiBase(env) {
	const configured = env.VITE_API_URL?.trim();
	if (configured) return configured;
	if (env.DEV) return DEV_API_FALLBACK;
	throw new Error(
		"VITE_API_URL no está definida: configurala al construir el frontend (por ejemplo, VITE_API_URL=/api).",
	);
}

const API_BASE = resolveApiBase(import.meta.env);

const UNSAFE_METHODS = new Set(["POST", "PUT", "DELETE", "PATCH"]);

// A backend that accepts the connection and never answers leaves fetch pending forever:
// the caller's loading state never resolves, so the UI keeps spinning with no error to
// render and no way out. This deadline turns that into an ordinary rejection the existing
// catch blocks already handle.
const REQUEST_TIMEOUT_MS = 15_000;
const TIMEOUT_MESSAGE = "La solicitud tardó demasiado. Intentá de nuevo.";
const NETWORK_ERROR_MESSAGE =
	"No pudimos conectarnos con el servidor. Revisá tu conexión o intentá de nuevo más tarde.";
const INVALID_RESPONSE_MESSAGE =
	"No pudimos procesar la respuesta del servidor.";

// Endpoints that legitimately return 401 for reasons unrelated to an
// expired/missing session cookie (e.g. wrong credentials on login), plus
// /auth/refresh itself (its own 401 is terminal and must not recurse back
// into the refresh coordinator). These must never trigger a refresh or the
// global auth:unauthorized redirect.
const AUTH_BOOTSTRAP_ENDPOINTS = new Set([
	"/auth/login",
	"/auth/register",
	"/auth/csrf",
	"/auth/refresh",
]);

// Session bootstrap endpoints that DO attempt a single silent refresh on a 401
// (so reloading with an expired ACCESS_TOKEN and a valid REFRESH_TOKEN keeps
// the user signed in), but must NOT dispatch auth:unauthorized when no
// refreshable session exists.
const SILENT_REFRESH_ENDPOINTS = new Set(["/auth/me"]);

// Only anonymous reads are safe to return across a session boundary.
function isPublicRead(method, endpoint) {
	if (method !== "GET") return false;
	const path = endpoint.split("?")[0];
	return (
		/^\/(categories|features|policies)(?:\/\d+)?$/.test(path) ||
		/^\/lodgings(?:\/(?:search|cities|recommendations|random))?$/.test(path) ||
		/^\/lodgings\/\d+(?:\/availability)?$/.test(path) ||
		path === "/demo" ||
		/^\/ratings\/lodging\/\d+$/.test(path)
	);
}

// Reads the XSRF-TOKEN cookie set by Spring's CookieCsrfTokenRepository
// (non-httpOnly by design, readable from JS) and URL-decodes its value —
// Spring URL-encodes the raw token before writing the cookie.
export function getCsrfToken() {
	const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/);
	return match ? decodeURIComponent(match[1]) : null;
}

export async function bootstrapCsrf() {
	await request("GET", "/auth/csrf");
	if (!getCsrfToken()) {
		throw new Error("CSRF token was not issued");
	}
}

/**
 * Each call gets its own controller, so the retry after a refresh is timed from when IT
 * started rather than inheriting the original attempt's already-spent budget. The timer
 * is always cleared, including on a rejection, so a settled request never leaves an armed
 * deadline behind.
 */
async function fetchWithDeadline(url, config, externalSignal, skipBody) {
	const controller = new AbortController();
	let abortedByCaller = false;
	const abortFromCaller = () => {
		if (!controller.signal.aborted) {
			abortedByCaller = true;
			controller.abort();
		}
	};
	externalSignal?.addEventListener("abort", abortFromCaller, { once: true });
	if (externalSignal?.aborted) abortFromCaller();

	const deadline = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
	let res;
	try {
		res = await fetch(url, { ...config, signal: controller.signal });
		if (skipBody(res)) {
			// Cancellation must not delay refresh or change its error handling.
			try {
				res.body?.cancel().catch(() => {});
			} catch {
				// A cancellation failure does not change the 401 policy.
			}
			return { res, body: "" };
		}
		const body = res.status === 204 ? "" : await res.text();
		return { res, body };
	} catch (err) {
		if (err?.name === "AbortError") {
			if (abortedByCaller) throw err;
			const error = new Error(TIMEOUT_MESSAGE, { cause: err });
			if (res) error.status = res.status;
			throw error;
		}
		if (err instanceof TypeError) {
			const error = new Error(NETWORK_ERROR_MESSAGE, { cause: err });
			if (res) error.status = res.status;
			throw error;
		}
		throw err;
	} finally {
		clearTimeout(deadline);
		externalSignal?.removeEventListener("abort", abortFromCaller);
	}
}

async function request(
	method,
	endpoint,
	data,
	alreadyRetried = false,
	options = {},
) {
	const { multipart = false } = options;
	const signal =
		options.signal ||
		(endpoint === "/auth/logout" ? currentLogoutSignal() : undefined);
	const snapshot =
		options.snapshot || sessionSnapshot(endpoint === "/auth/logout");
	const publicRead = isPublicRead(method, endpoint);
	const logoutResult = endpoint === "/auth/logout";
	// The queue keeps later transitions behind logout; they cannot supersede its
	// refresh or replay. Interruptible logouts still stop when aborted.
	const currentRequest = () => {
		if (logoutResult) signal?.throwIfAborted();
		return logoutResult || isCurrentSession(snapshot);
	};
	if (
		!publicRead &&
		!AUTH_BOOTSTRAP_ENDPOINTS.has(endpoint) &&
		!currentRequest()
	) {
		throw new Error("La solicitud se descartó por un cambio de sesión.");
	}
	const headers = multipart
		? { "Accept-Language": "es" }
		: { "Accept-Language": "es", "Content-Type": "application/json" };
	if (UNSAFE_METHODS.has(method)) {
		const csrfToken = getCsrfToken();
		if (csrfToken) {
			headers["X-XSRF-TOKEN"] = csrfToken;
		}
	}

	const config = { method, headers, credentials: "include" };
	if (data) {
		config.body = multipart ? data : JSON.stringify(data);
	}

	const { res, body } = await fetchWithDeadline(
		`${API_BASE}${endpoint}`,
		config,
		signal,
		(response) =>
			response.status === 401 &&
			!AUTH_BOOTSTRAP_ENDPOINTS.has(endpoint) &&
			(!alreadyRetried || !SILENT_REFRESH_ENDPOINTS.has(endpoint)),
	);

	// Logout reports the result of the transition itself, not private data.
	// A queued action must not hide a cookie clear or a failed sign-out.
	if (
		!logoutResult &&
		!publicRead &&
		!AUTH_BOOTSTRAP_ENDPOINTS.has(endpoint) &&
		!isCurrentSession(snapshot)
	) {
		const error = new Error(
			"La solicitud se descartó por un cambio de sesión.",
		);
		error.staleResponse = true;
		throw error;
	}

	if (res.status === 401 && !AUTH_BOOTSTRAP_ENDPOINTS.has(endpoint)) {
		if (!currentRequest()) throw new Error("Sesión expirada");
		const isSilentBootstrap = SILENT_REFRESH_ENDPOINTS.has(endpoint);
		if (!alreadyRetried) {
			// Coalesce this 401 with any other concurrent one behind a single
			// in-flight /auth/refresh call, then retry the original request ONCE.
			// `ensureRefreshed` dispatches auth:unauthorized (exactly once, shared
			// across every waiting caller) if refresh returns 401 and at least one
			// non-silent caller was waiting on the flight.
			try {
				await ensureRefreshed({ notifyOnFailure: !isSilentBootstrap });
			} catch (error) {
				// HTTP response errors have hasServerMessage; transport/body failures
				// can carry status 401 too, but do not prove a refresh rejection.
				if (
					isSilentBootstrap &&
					error?.status === 401 &&
					typeof error.hasServerMessage === "boolean"
				) {
					const rejection = Object.assign(new Error(error.message), error);
					rejection.silentRefreshRejected = true;
					throw rejection;
				}
				throw error;
			}
			if (!currentRequest()) throw new Error("Sesión expirada");
			return request(method, endpoint, data, true, {
				...options,
				signal,
				snapshot,
			});
		}
		if (!isSilentBootstrap) {
			window.dispatchEvent(new CustomEvent("auth:unauthorized"));
			throw new Error("Sesión expirada");
		}
	}

	let parsed = null;
	if (body !== "") {
		try {
			parsed = JSON.parse(body);
		} catch {
			if (res.ok) {
				const error = new Error(INVALID_RESPONSE_MESSAGE);
				error.status = res.status;
				throw error;
			}
		}
	}

	if (!res.ok) {
		const errorData = parsed && typeof parsed === "object" ? parsed : {};
		const fieldMessages =
			errorData.fields && Object.keys(errorData.fields).length > 0
				? Object.values(errorData.fields).join(" ")
				: null;
		const serverMessage =
			fieldMessages ||
			(typeof errorData.error === "string" && errorData.error.trim()
				? errorData.error
				: null);
		const error = new Error(serverMessage || `Error ${res.status}`);
		error.code = errorData.code;
		error.status = res.status;
		error.hasServerMessage = Boolean(serverMessage);
		throw error;
	}

	return parsed;
}

export function get(endpoint, { signal } = {}) {
	return request("GET", endpoint, undefined, false, { signal });
}

export function post(endpoint, data) {
	return request("POST", endpoint, data);
}

/**
 * Multipart requests retain credentials, CSRF, caller cancellation, and the shared
 * deadline. Do not set Content-Type here: the browser must generate the boundary.
 */
export function postMultipart(endpoint, formData, { signal } = {}) {
	return request("POST", endpoint, formData, false, {
		multipart: true,
		signal,
	});
}

export function put(endpoint, data) {
	return request("PUT", endpoint, data);
}

export function patch(endpoint, data) {
	return request("PATCH", endpoint, data);
}

export function del(endpoint) {
	return request("DELETE", endpoint);
}
