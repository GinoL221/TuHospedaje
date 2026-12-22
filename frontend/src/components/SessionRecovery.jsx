import { Link } from "react-router-dom";
import "./SessionRecovery.css";

export default function SessionRecovery({ onRetry, focusRetry }) {
	return (
		<main className="session-recovery">
			<div className="session-recovery__content">
				<h1>No pudimos verificar tu sesión</h1>
				<p>
					Puede haber un problema temporal de conexión o del servicio. Probá de
					nuevo.
				</p>
				<div className="session-recovery__actions">
					<button type="button" onClick={onRetry} autoFocus={focusRetry}>
						Reintentar
					</button>
					<Link to="/">Volver al inicio</Link>
				</div>
			</div>
		</main>
	);
}
