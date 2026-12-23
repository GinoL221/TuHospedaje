import { Link, useLocation, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { CheckCircle, Mail } from "lucide-react";
import { hasReservationNotes } from "../../utils/reservationPresentation";
import { formatPesos } from "../../utils/formatPesos";
import { useAuth } from "../../hooks/useAuth";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import "./BookingConfirmation.css";

function fmtDate(str) {
	return str ? str.split("-").reverse().join("/") : "-";
}

export default function BookingConfirmationPage() {
	useDocumentTitle("Reserva confirmada");
	const { state } = useLocation();
	const navigate = useNavigate();
	const { user } = useAuth();
	// The browser keeps this state across reloads and Back, so it may belong to
	// an account that is no longer signed in.
	const available =
		state?.reservation &&
		state?.lodging &&
		state.reservation.guestEmail === user?.email;

	useEffect(() => {
		if (!available) {
			navigate("/", { replace: true });
		}
	}, [available, navigate]);

	if (!available) return null;

	const { reservation, lodging } = state;

	return (
		<main className="page-container confirmation-page">
			<div className="confirmation-header">
				<div className="confirmation-icon">
					<CheckCircle size={32} />
				</div>
				<h1>¡Reserva confirmada!</h1>
				<p>Tu reserva fue procesada exitosamente.</p>
			</div>

			<div className="confirmation-card">
				<h2>{lodging.name}</h2>
				<p className="confirmation-location">
					{lodging.city}, {lodging.country}
				</p>

				<div className="confirmation-rows">
					<div className="confirmation-row">
						<span className="confirmation-row-label">Reserva</span>
						<span className="confirmation-row-value">
							Reserva #{reservation.id}
						</span>
					</div>
					<div className="confirmation-row">
						<span className="confirmation-row-label">Fechas</span>
						<span className="confirmation-row-value">
							{fmtDate(reservation.checkIn)} → {fmtDate(reservation.checkOut)}
						</span>
					</div>
					<div className="confirmation-row">
						<span className="confirmation-row-label">Huésped</span>
						<span className="confirmation-row-value">
							{reservation.guestName}
						</span>
					</div>
					{reservation.guestEmail && (
						<div className="confirmation-row">
							<span className="confirmation-row-label">Email</span>
							<span className="confirmation-row-value">
								{reservation.guestEmail}
							</span>
						</div>
					)}
					{hasReservationNotes(reservation.notes) && (
						<div className="confirmation-row">
							<span className="confirmation-row-label">Notas</span>
							<span className="confirmation-row-value">
								{reservation.notes.trim()}
							</span>
						</div>
					)}
					<div className="confirmation-row confirmation-total">
						<span className="confirmation-row-label">Total</span>
						<span className="confirmation-row-value">
							{Number.isFinite(reservation.totalPrice)
								? formatPesos(reservation.totalPrice)
								: "Precio no disponible"}
						</span>
					</div>
				</div>

				<p className="confirmation-email-note">
					<Mail size={14} />
					Te enviaremos un email de confirmación en breve.
				</p>
			</div>

			<div className="confirmation-actions">
				<Link to="/my-reservations" className="btn-primary">
					Ver mis reservas
				</Link>
				<Link to="/" className="btn-ghost">
					Volver al inicio
				</Link>
			</div>
		</main>
	);
}
