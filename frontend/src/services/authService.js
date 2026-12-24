import { get, post, bootstrapCsrf } from "./api";
import { announceSessionChange } from "./sessionChannel";
import {
	isCurrentSession,
	sessionSnapshot,
	trackSessionCsrf,
	transitionSession,
} from "./sessionTransitions";

export function getCurrentUser() {
	const snapshot = sessionSnapshot();
	return get("/auth/me").then((data) => {
		if (!isCurrentSession(snapshot)) throw new Error("Sesión expirada");
		return trackSessionCsrf(bootstrapCsrf())
			.catch(() => {
				throw Object.assign(new Error("Session CSRF bootstrap failed"), {
					phase: "csrf",
				});
			})
			.then(() => {
				if (!isCurrentSession(snapshot)) throw new Error("Sesión expirada");
				return data;
			});
	});
}

// Announce as soon as the server answers: the cookies already changed, even if
// the CSRF step after it fails.
function announcing(request) {
	return request.then((result) => {
		announceSessionChange();
		return result;
	});
}

// The server already changed the session when this step fails.
function finishSignIn(data, message) {
	return bootstrapCsrf().then(
		() => data,
		(cause) => {
			throw Object.assign(new Error(message ?? cause.message, { cause }), {
				sessionChanged: true,
			});
		},
	);
}

export function login(email, password) {
	return transitionSession(() =>
		announcing(post("/auth/login", { email, password })).then((data) =>
			finishSignIn(data),
		),
	);
}

export function register(firstName, lastName, email, password) {
	return transitionSession(() =>
		announcing(
			post("/auth/register", { firstName, lastName, email, password }),
		).then((data) =>
			finishSignIn(
				data,
				"Tu cuenta se creó correctamente, pero no pudimos iniciar sesión automáticamente. Iniciá sesión con tus credenciales.",
			),
		),
	);
}

export function logout({ confirmed = false } = {}) {
	// A known session must finish signing out before a queued sign-in.
	return transitionSession(() => announcing(post("/auth/logout")), {
		interruptible: !confirmed,
	});
}

export function resendWelcomeEmail() {
	return post("/auth/welcome-email/resend");
}
