import { useState } from "react";
import { useAuth } from "../hooks/useAuth";
import "./PublicSessionNotice.css";

export default function PublicSessionNotice({
	message = "No pudimos comprobar tu sesión. Podés seguir explorando alojamientos mientras tanto.",
}) {
	const { sessionStatus, retrySession } = useAuth();
	const [retrying, setRetrying] = useState(false);
	const pending = retrying && sessionStatus === "loading";
	if (sessionStatus !== "unavailable" && !pending) return null;

	async function retry() {
		if (retrying || sessionStatus !== "unavailable") return;
		setRetrying(true);
		try {
			await retrySession();
		} finally {
			setRetrying(false);
		}
	}

	return (
		<div className="public-session-notice">
			<p role="status">{message}</p>
			<button type="button" onClick={retry} aria-disabled={pending}>
				{pending ? "Reintentando…" : "Reintentar"}
			</button>
		</div>
	);
}
