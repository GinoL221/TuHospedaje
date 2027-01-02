import { Link } from "react-router-dom";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import "../../App.css";

export default function NotFound() {
	useDocumentTitle("Página no encontrada");
	return (
		<main className="page-container">
			<section className="status-page">
				<h1>Página no encontrada</h1>
				<p>La página que buscás no existe.</p>
				<Link to="/" className="status-page-cta">
					Volver al inicio
				</Link>
			</section>
		</main>
	);
}
