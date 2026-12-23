import { createContext, useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
	getCurrentUser,
	login as loginRequest,
	register as registerRequest,
	logout as logoutRequest,
} from "../services/authService";

const AuthContext = createContext();

export function AuthProvider({ children }) {
	const navigate = useNavigate();
	const location = useLocation();
	const locationRef = useRef(location);
	const [{ user, sessionStatus }, setAuth] = useState({
		user: null,
		sessionStatus: "loading",
	});
	const loading = sessionStatus === "loading";
	const [logoutError, setLogoutError] = useState(null);
	const authGeneration = useRef(0);
	const mounted = useRef(false);
	const sessionStatusRef = useRef("loading");
	const retryInFlight = useRef(null);
	const interactiveGeneration = useRef(null);
	const completedSignIns = useRef(0);

	const publish = useCallback((user, sessionStatus) => {
		sessionStatusRef.current = sessionStatus;
		setAuth({ user, sessionStatus });
	}, []);

	const invalidateSessionCheck = useCallback(() => {
		++authGeneration.current;
		retryInFlight.current = null;
		interactiveGeneration.current = null;
		if (sessionStatusRef.current === "loading") publish(null, "unavailable");
	}, [publish]);

	const checkSession = useCallback(
		(logFailure = false) => {
			const generation = ++authGeneration.current;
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
					if (mounted.current && generation === authGeneration.current)
						publish(data, "authenticated");
				})
				.catch((error) => {
					if (mounted.current && generation === authGeneration.current) {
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

	useEffect(() => {
		locationRef.current = location;
	}, [location]);

	const logout = async () => {
		invalidateSessionCheck();
		const generation = authGeneration.current;
		const signInsAtStart = completedSignIns.current;
		interactiveGeneration.current = generation;
		setLogoutError(null);
		try {
			await logoutRequest();
			// The server already closed the session, so a newer action that is
			// pending or failed must not hide it; only a completed sign-in can.
			if (mounted.current && signInsAtStart === completedSignIns.current)
				publish(null, "unauthenticated");
		} catch (error) {
			if (mounted.current && generation === authGeneration.current)
				setLogoutError(error.message);
			throw error;
		} finally {
			if (interactiveGeneration.current === generation)
				interactiveGeneration.current = null;
		}
	};

	useEffect(() => {
		mounted.current = true;
		const generationRef = authGeneration;
		checkSession(true);
		return () => {
			mounted.current = false;
			++generationRef.current;
		};
	}, [checkSession]);

	useEffect(() => {
		const handleUnauthorized = () => {
			// An interactive action already invalidated any older session check.
			// Keep its generation and retry guard until that action settles.
			if (interactiveGeneration.current === null) invalidateSessionCheck();
			publish(null, "unauthenticated");
			if (locationRef.current.pathname === "/login") return;
			navigate("/login", {
				state: {
					from: locationRef.current,
					message: "Tu sesión expiró. Volvé a iniciar sesión para continuar.",
				},
			});
		};

		window.addEventListener("auth:unauthorized", handleUnauthorized);
		return () =>
			window.removeEventListener("auth:unauthorized", handleUnauthorized);
	}, [navigate, invalidateSessionCheck, publish]);

	const login = async (email, password) => {
		invalidateSessionCheck();
		const generation = authGeneration.current;
		interactiveGeneration.current = generation;
		try {
			const data = await loginRequest(email, password);
			if (mounted.current && generation === authGeneration.current) {
				++completedSignIns.current;
				publish(data, "authenticated");
			}
		} finally {
			if (interactiveGeneration.current === generation)
				interactiveGeneration.current = null;
		}
	};

	const register = async (firstName, lastName, email, password) => {
		invalidateSessionCheck();
		const generation = authGeneration.current;
		interactiveGeneration.current = generation;
		try {
			const data = await registerRequest(firstName, lastName, email, password);
			if (mounted.current && generation === authGeneration.current) {
				++completedSignIns.current;
				publish(data, "authenticated");
			}
		} finally {
			if (interactiveGeneration.current === generation)
				interactiveGeneration.current = null;
		}
	};

	return (
		<AuthContext.Provider
			value={{
				user,
				loading,
				sessionStatus,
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
