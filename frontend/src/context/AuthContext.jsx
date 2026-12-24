import { createContext, useState, useEffect, useRef, useCallback } from "react";
import { matchRoutes, useNavigate, useLocation } from "react-router-dom";

import {
	getCurrentUser,
	login as loginRequest,
	register as registerRequest,
	logout as logoutRequest,
} from "../services/authService";
import { onSessionChangeInOtherTab } from "../services/sessionChannel";
import { abandonSession } from "../services/sessionTransitions";
import { loginMessage } from "../utils/loginRedirect";
import { reloadPage } from "../utils/reloadPage";
import { isUncertainResult } from "../utils/uncertainResult";

const protectedPaths = [
	"/booking/:lodgingId",
	"/my-reservations",
	"/favorites",
	"/administración",
	"/admin",
].map((path) => ({ path }));

const AuthContext = createContext();

export function AuthProvider({ children }) {
	const navigate = useNavigate();
	const location = useLocation();
	const locationRef = useRef(location);
	const unauthorizedNavigationRef = useRef(null);
	const [{ user, sessionStatus, expiredOrigin }, setAuth] = useState({
		user: null,
		sessionStatus: "loading",
	});
	const loading = sessionStatus === "loading";
	const [logoutError, setLogoutError] = useState(null);
	const authGeneration = useRef(0);
	const sessionCheck = useRef(0);
	const mounted = useRef(false);
	const sessionStatusRef = useRef("loading");
	const retryInFlight = useRef(null);
	const interactiveGeneration = useRef(null);
	const expiredOriginRef = useRef(null);
	const leaving = useRef(false);
	// Set while nobody has asked the server who is signed in after an uncertain or
	// interrupted check. The last interactive action to finish does it.
	const unresolved = useRef(false);

	const publish = useCallback((user, sessionStatus, expiredOrigin = null) => {
		if (leaving.current) return;
		sessionStatusRef.current = sessionStatus;
		if (sessionStatus !== "unavailable") unresolved.current = false;
		expiredOriginRef.current = expiredOrigin;
		setAuth({ user, sessionStatus, expiredOrigin });
	}, []);

	const discardSessionChecks = useCallback(() => {
		++sessionCheck.current;
		retryInFlight.current = null;
	}, []);

	const invalidateSessionCheck = useCallback(() => {
		++authGeneration.current;
		discardSessionChecks();
		interactiveGeneration.current = null;
		if (sessionStatusRef.current === "loading") publish(null, "unavailable");
	}, [publish, discardSessionChecks]);

	const checkSession = useCallback(
		(logFailure = false) => {
			const check = ++sessionCheck.current;
			return getCurrentUser()
				.then((data) => {
					if (
						!data ||
						typeof data !== "object" ||
						Array.isArray(data) ||
						typeof data.email !== "string" ||
						!data.email
					) {
						throw new Error("Invalid session response");
					}
					if (mounted.current && check === sessionCheck.current)
						publish(data, "authenticated");
				})
				.catch((error) => {
					if (mounted.current && check === sessionCheck.current) {
						if (
							logFailure &&
							error?.status !== 401 &&
							!error?.silentRefreshRejected
						) {
							console.error("Auth bootstrap failed on mount:", error);
						}
						publish(
							null,
							error?.silentRefreshRejected ? "unauthenticated" : "unavailable",
						);
					}
				});
		},
		[publish],
	);

	const retrySession = () => {
		if (interactiveGeneration.current !== null) return Promise.resolve();
		if (retryInFlight.current) return retryInFlight.current;
		if (sessionStatusRef.current !== "unavailable") return Promise.resolve();
		publish(null, "loading");
		const pending = checkSession();
		retryInFlight.current = pending;
		pending.finally(() => {
			if (retryInFlight.current === pending) retryInFlight.current = null;
		});
		return pending;
	};

	const finishInteractive = (generation) => {
		if (interactiveGeneration.current !== generation) return;
		interactiveGeneration.current = null;
		if (unresolved.current && mounted.current) retrySession();
	};

	useEffect(() => {
		locationRef.current = location;
		unauthorizedNavigationRef.current = null;
		if (expiredOriginRef.current && expiredOriginRef.current !== location) {
			expiredOriginRef.current = null;
			setAuth((current) => ({ ...current, expiredOrigin: null }));
		}
	}, [location]);

	const logout = async () => {
		const confirmed = sessionStatusRef.current === "authenticated";
		invalidateSessionCheck();
		const generation = authGeneration.current;
		interactiveGeneration.current = generation;
		setLogoutError(null);
		try {
			await logoutRequest({ confirmed });
			// Each successful answer rewrites the cookies, so the last one to
			// arrive wins, and session checks already running are obsolete.
			if (mounted.current) {
				discardSessionChecks();
				setLogoutError(null);
				publish(null, "unauthenticated");
			}
		} catch (error) {
			if (
				mounted.current &&
				(confirmed || generation === authGeneration.current)
			)
				setLogoutError(error.message);
			throw error;
		} finally {
			finishInteractive(generation);
		}
	};

	useEffect(() => {
		mounted.current = true;
		const checkRef = sessionCheck;
		checkSession(true);
		return () => {
			mounted.current = false;
			++checkRef.current;
		};
	}, [checkSession]);

	// Another tab signed in or out: nothing on this page belongs to the current
	// account any more. Hide private content at once and start again.
	useEffect(
		() =>
			onSessionChangeInOtherTab(() => {
				discardSessionChecks();
				publish(null, "loading");
				leaving.current = true;
				abandonSession();
				reloadPage();
			}),
		[discardSessionChecks, publish],
	);

	useEffect(() => {
		const handleUnauthorized = () => {
			const expired =
				sessionStatusRef.current === "authenticated" ||
				expiredOriginRef.current === locationRef.current;
			// An interactive action already invalidated any older session check.
			// Keep its generation and retry guard until that action settles.
			if (interactiveGeneration.current === null) invalidateSessionCheck();
			publish(null, "unauthenticated", expired ? locationRef.current : null);
			if (
				locationRef.current.pathname === "/login" ||
				unauthorizedNavigationRef.current === locationRef.current
			)
				return;
			unauthorizedNavigationRef.current = locationRef.current;
			navigate("/login", {
				replace: Boolean(matchRoutes(protectedPaths, locationRef.current)),
				state: {
					from: locationRef.current,
					message: loginMessage(expired),
				},
			});
		};

		window.addEventListener("auth:unauthorized", handleUnauthorized);
		return () =>
			window.removeEventListener("auth:unauthorized", handleUnauthorized);
	}, [navigate, invalidateSessionCheck, publish]);

	const signIn = async (request) => {
		const interruptedCheck = sessionStatusRef.current === "loading";
		invalidateSessionCheck();
		if (interruptedCheck) unresolved.current = true;
		const generation = authGeneration.current;
		interactiveGeneration.current = generation;
		try {
			const data = await request();
			if (mounted.current) {
				setLogoutError(null);
				discardSessionChecks();
				publish(data, "authenticated");
			}
		} catch (error) {
			// The cookies may already belong to the new account: stop showing the
			// previous one and ask the server who is signed in.
			if (
				mounted.current &&
				(error.sessionChanged || isUncertainResult(error))
			) {
				discardSessionChecks();
				publish(null, "unavailable");
				unresolved.current = true;
			}
			throw error;
		} finally {
			finishInteractive(generation);
		}
	};

	const login = (email, password) =>
		signIn(() => loginRequest(email, password));

	const register = (firstName, lastName, email, password) =>
		signIn(() => registerRequest(firstName, lastName, email, password));

	return (
		<AuthContext.Provider
			value={{
				user,
				loading,
				sessionStatus,
				expiredOrigin,
				retrySession,
				login,
				register,
				logout,
				logoutError,
			}}
		>
			{children}
		</AuthContext.Provider>
	);
}

export { AuthContext };
