import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Calendar, MapPin, ExternalLink } from "lucide-react";
import ConfirmDialog from "../../components/ConfirmDialog";
import {
	cancelReservation,
	getMyReservations,
} from "../../services/reservationService";
import {
	hasReservationNotes,
	reservationCreatedAtLabel,
} from "../../utils/reservationPresentation";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { formatPesos } from "../../utils/formatPesos";
import "./MyReservationsPage.css";

const BUSINESS_TIME_ZONE = "America/Argentina/Buenos_Aires";

const STATUS_LABELS = {
	CONFIRMED: "Confirmada",
	CANCELLED: "Cancelada",
};

// The API sends the enum; the page shows it in Spanish and falls back to the
// raw value so a new backend status is never rendered as empty.
function statusLabel(status) {
	return STATUS_LABELS[status] ?? status;
}

function fmtDate(str) {
	return str ? str.split("-").reverse().join("/") : "-";
}

function calcNights(checkIn, checkOut) {
	if (!checkIn || !checkOut) return 0;
	return Math.round((new Date(checkOut) - new Date(checkIn)) / 86400000);
}

function businessDate() {
	return new Intl.DateTimeFormat("en-CA", {
		timeZone: BUSINESS_TIME_ZONE,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(new Date());
}

function canCancel(reservation) {
	return (
		reservation.status === "CONFIRMED" && reservation.checkIn > businessDate()
	);
}

const CHECKING_CANCELLATION = "Comprobando si la reserva se canceló…";
const UNCONFIRMED_CANCELLATION =
	"No pudimos confirmar si la reserva se canceló. Comprobá el estado antes de volver a intentar.";
const STILL_CONFIRMED =
	"La cancelación no se completó: la reserva sigue confirmada. Podés volver a intentar.";

// Only a 4xx proves that the server refused. After a lost, late, unreadable or
// 5xx answer the reservation may already be cancelled.
function isUncertainResult(error) {
	if (error.staleResponse) return true;
	if (error.status === undefined) return Boolean(error.cause);
	return error.status < 400 || error.status >= 500;
}

export default function MyReservationsPage() {
	useDocumentTitle("Mis reservas");
	const [reservations, setReservations] = useState([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [pendingIds, setPendingIds] = useState(new Set());
	const pendingIdsRef = useRef(new Set());
	const [cancellationErrors, setCancellationErrors] = useState({});
	const [cancelTarget, setCancelTarget] = useState(null);

	function loadReservations() {
		return getMyReservations()
			.then(setReservations)
			.catch((err) => setError(err.message))
			.finally(() => setLoading(false));
	}

	useEffect(() => {
		loadReservations();
	}, []);

	function retryLoad() {
		setError("");
		setLoading(true);
		loadReservations();
	}

	function showCancellationError(id, message) {
		setCancellationErrors((current) => ({ ...current, [id]: message }));
	}

	async function checkCancellation(id) {
		showCancellationError(id, CHECKING_CANCELLATION);
		let latest;
		try {
			latest = (await getMyReservations()).find((item) => item.id === id);
		} catch {
			// The result stays unknown; the guest can check again.
		}
		// A newer attempt reports its own result.
		if (pendingIdsRef.current.has(id)) return;
		if (latest) {
			// A cancellation is final, so an older answer must not undo it.
			setReservations((current) =>
				current.map((item) =>
					item.id === id && item.status !== "CANCELLED" ? latest : item,
				),
			);
		}
		showCancellationError(
			id,
			latest ? STILL_CONFIRMED : UNCONFIRMED_CANCELLATION,
		);
	}

	function handleCancelRequest(reservation) {
		if (pendingIdsRef.current.has(reservation.id)) return;
		setCancelTarget(reservation);
	}

	async function confirmCancelReservation() {
		const reservation = cancelTarget;
		if (!reservation || pendingIdsRef.current.has(reservation.id)) return;

		pendingIdsRef.current.add(reservation.id);
		setPendingIds(new Set(pendingIdsRef.current));
		showCancellationError(reservation.id, "");
		let uncertain = false;
		try {
			const cancelled = await cancelReservation(reservation.id);
			setReservations((current) =>
				current.map((item) => (item.id === reservation.id ? cancelled : item)),
			);
		} catch (err) {
			uncertain = isUncertainResult(err);
			if (!uncertain)
				showCancellationError(
					reservation.id,
					err.message || "No se pudo cancelar. Intentá nuevamente.",
				);
		} finally {
			pendingIdsRef.current.delete(reservation.id);
			setPendingIds(new Set(pendingIdsRef.current));
			setCancelTarget(null);
		}
		// Not awaited: the dialog stays locked until this handler settles.
		if (uncertain) checkCancellation(reservation.id);
	}

	if (loading) {
		return (
			<main className="page-container">
				<p>Cargando reservas...</p>
			</main>
		);
	}

	return (
		<main className="page-container my-reservations">
			<div className="reservations-header">
				<h1>Mis reservas</h1>
				{reservations.length > 0 && (
					<span className="reservations-count">
						{reservations.length}{" "}
						{reservations.length === 1 ? "reserva" : "reservas"}
					</span>
				)}
			</div>

			{error && (
				<div role="alert">
					<p className="error">{error}</p>
					<button
						type="button"
						className="reservations-back"
						onClick={retryLoad}
					>
						Reintentar
					</button>
				</div>
			)}

			{!error && reservations.length === 0 ? (
				<div className="reservations-empty">
					<p>No tenés reservas todavía.</p>
					<Link to="/" className="reservations-back">
						Explorar alojamientos
					</Link>
				</div>
			) : (
				<div className="reservations-list">
					{reservations.map((r) => {
						const nights = calcNights(r.checkIn, r.checkOut);
						const createdAtLabel = reservationCreatedAtLabel(r);
						return (
							<article key={r.id} className="reservation-card">
								<div className="reservation-card-header">
									<div>
										<h2>{r.lodgingName}</h2>
										<p className="reservation-location">
											<MapPin size={13} />
											{r.city}
										</p>
									</div>
									<span
										className={`reservation-status ${r.status?.toLowerCase()}`}
									>
										{statusLabel(r.status)}
									</span>
								</div>

								<div className="reservation-card-body">
									<div className="reservation-row">
										<Calendar size={14} />
										<span>
											{fmtDate(r.checkIn)} → {fmtDate(r.checkOut)}
										</span>
										{nights > 0 && (
											<span className="reservation-nights">
												{nights} {nights === 1 ? "noche" : "noches"}
											</span>
										)}
									</div>
									<div className="reservation-row">
										<span>Número de reserva: {r.id}</span>
									</div>
									{createdAtLabel && (
										<div className="reservation-row">
											<Calendar size={14} />
											<span>{createdAtLabel}</span>
										</div>
									)}
									{hasReservationNotes(r.notes) && (
										<div className="reservation-row">
											<span>Notas: {r.notes.trim()}</span>
										</div>
									)}
								</div>

								<div className="reservation-card-footer">
									<span className="reservation-total">
										Total:{" "}
										<strong>
											{Number.isFinite(r.totalPrice)
												? formatPesos(r.totalPrice)
												: "Precio no disponible"}
										</strong>
									</span>
									<Link
										to={`/lodgings/${r.lodgingId}`}
										className="reservation-link"
									>
										Ver alojamiento <ExternalLink size={13} />
									</Link>
								</div>
								{canCancel(r) && (
									<div className="reservation-actions">
										<button
											type="button"
											className="reservation-cancel"
											disabled={pendingIds.has(r.id)}
											onClick={() => handleCancelRequest(r)}
										>
											{pendingIds.has(r.id)
												? "Cancelando..."
												: "Cancelar reserva"}
										</button>
										{cancellationErrors[r.id] && (
											<p className="reservation-cancel-error" role="alert">
												{cancellationErrors[r.id]}
											</p>
										)}
										{cancellationErrors[r.id] === UNCONFIRMED_CANCELLATION && (
											<button
												type="button"
												className="reservations-back reservation-check"
												onClick={() => checkCancellation(r.id)}
											>
												Comprobar estado
											</button>
										)}
									</div>
								)}
							</article>
						);
					})}
				</div>
			)}

			<ConfirmDialog
				show={cancelTarget !== null}
				message="¿Querés cancelar esta reserva?"
				onConfirm={confirmCancelReservation}
				onCancel={() => setCancelTarget(null)}
				testId="confirm-cancel-reservation"
			/>
		</main>
	);
}
