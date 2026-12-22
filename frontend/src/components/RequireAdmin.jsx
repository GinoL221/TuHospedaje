import { useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import RouteLoadingFallback from "./RouteLoadingFallback";
import SessionRecovery from "./SessionRecovery";

export default function RequireAdmin() {
	const { user, loading, sessionStatus, retrySession } = useAuth();
	const location = useLocation();
	const [retried, setRetried] = useState(false);

	if (loading) return <RouteLoadingFallback />;

	if (sessionStatus === "unavailable") {
		return (
			<SessionRecovery
				focusRetry={retried}
				onRetry={() => {
					setRetried(true);
					retrySession();
				}}
			/>
		);
	}

	if (!user) {
		return (
			<Navigate
				to="/login"
				state={{
					from: location,
					message:
						"Necesitás iniciar sesión para continuar. Si no tenés cuenta, podés registrarte.",
				}}
				replace
			/>
		);
	}

	if (user.role !== "ADMIN") return <Navigate to="/unauthorized" replace />;

	return <Outlet />;
}
