let generation = 0;
let pendingTransitions = 0;
let tail = Promise.resolve();
let refresh = null;
const sessionCsrf = new Set();
const pendingLogouts = new Set();
let logoutSignal = null;

export function currentLogoutSignal() {
	return logoutSignal;
}

export function sessionSnapshot(allowTransition = false) {
	return { generation, allowed: allowTransition || pendingTransitions === 0 };
}

export function isCurrentSession(snapshot) {
	return snapshot.allowed && snapshot.generation === generation;
}

// The account changed outside this tab: its pending requests must not be read or
// repeated with the new account.
export function abandonSession() {
	generation += 1;
}

export function trackRefresh(promise) {
	refresh = promise;
	promise.then(
		() => {
			if (refresh === promise) refresh = null;
		},
		() => {
			if (refresh === promise) refresh = null;
		},
	);
}

// Track all concurrent session bootstraps: each may update the CSRF cookie.
export function trackSessionCsrf(promise) {
	sessionCsrf.add(promise);
	promise.then(
		() => sessionCsrf.delete(promise),
		() => sessionCsrf.delete(promise),
	);
	return promise;
}

export function transitionSession(action, { interruptible = false } = {}) {
	generation += 1;
	if (!interruptible) {
		for (const controller of pendingLogouts) controller.abort();
	}
	const controller = interruptible ? new AbortController() : null;
	if (controller) pendingLogouts.add(controller);
	const abortError = () => new DOMException("Logout superseded", "AbortError");
	pendingTransitions += 1;
	const run = tail.then(async () => {
		if (controller?.signal.aborted) throw abortError();
		if (refresh) await refresh.catch(() => {});
		await Promise.allSettled([...sessionCsrf]);
		if (controller?.signal.aborted) throw abortError();
		// Only logout without a confirmed session is interruptible; refresh stays independent and is drained by the next action.
		logoutSignal = controller?.signal || null;
		let result;
		try {
			result = action();
		} finally {
			logoutSignal = null;
		}
		if (!controller) return result;
		const cancelled = new Promise((_, reject) => {
			controller.signal.addEventListener("abort", () => reject(abortError()), {
				once: true,
			});
		});
		return Promise.race([result, cancelled]);
	});
	tail = run.then(
		() => {},
		() => {},
	);
	return run.finally(() => {
		if (controller) pendingLogouts.delete(controller);
		pendingTransitions -= 1;
	});
}
