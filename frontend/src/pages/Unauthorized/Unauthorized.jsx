import { Link } from "react-router-dom";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import "../../App.css";

export default function Unauthorized() {
	useDocumentTitle("Acceso no autorizado");
	return (
		<main className="page-container">
			<section className="status-page">
				<h1>Acceso no autorizado</h1>
				<p>No tenés permisos para acceder a esta página.</p>
				<Link to="/" className="status-page-cta">
					Volver al inicio
				</Link>
			</section>
		</main>
	);
}
