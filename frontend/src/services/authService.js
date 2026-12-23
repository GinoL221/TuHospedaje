import { get, post, bootstrapCsrf } from "./api";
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

export function login(email, password) {
	return transitionSession(() =>
		post("/auth/login", { email, password }).then((data) =>
			bootstrapCsrf().then(() => data),
		),
	);
}

export function register(firstName, lastName, email, password) {
	return transitionSession(() =>
		post("/auth/register", { firstName, lastName, email, password }).then(
			(data) =>
				bootstrapCsrf()
					.then(() => data)
					.catch(() => {
						throw new Error(
							"Tu cuenta se creó correctamente, pero no pudimos iniciar sesión automáticamente. Iniciá sesión con tus credenciales.",
						);
					}),
		),
	);
}

export function logout({ confirmed = false } = {}) {
	// A known session must finish signing out before a queued sign-in.
	return transitionSession(() => post("/auth/logout"), {
		interruptible: !confirmed,
	});
}

export function resendWelcomeEmail() {
	return post("/auth/welcome-email/resend");
}
