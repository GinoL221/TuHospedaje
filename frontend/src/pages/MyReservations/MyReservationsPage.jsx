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
import { isUncertainResult } from "../../utils/uncertainResult";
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
	"La reserva sigue confirmada por ahora. La cancelación puede demorar: comprobá el estado antes de volver a intentar.";
// The result is still unknown while one of these is shown.
const UNCERTAIN_MESSAGES = new Set([
	CHECKING_CANCELLATION,
	UNCONFIRMED_CANCELLATION,
	STILL_CONFIRMED,
]);

// Cancellations whose result no page has shown yet. They outlive the page, so a
// guest who leaves and returns still sees them. Only the owner's list reads them.
const pendingCancellations = new Map();

async function loadReservations() {
	const list = await getMyReservations();
	if (!Array.isArray(list))
		throw new Error("No pudimos procesar la respuesta del servidor.");
	return list;
}

export default function MyReservationsPage() {
	useDocumentTitle("Mis reservas");
	const [reservations, setReservations] = useState([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [retrying, setRetrying] = useState(false);
	const titleRef = useRef(null);
	const [pendingIds, setPendingIds] = useState(new Set());
	const pendingIdsRef = useRef(new Set());
	const [cancellationErrors, setCancellationErrors] = useState({});
	const [cancelTarget, setCancelTarget] = useState(null);
	// Latest check per reservation: an older answer must not replace its result.
	const latestCheckRef = useRef({});
	const mountedRef = useRef(false);

	function showReservations(list) {
		setReservations(list);
		for (const { id } of list) {
			if (pendingCancellations.has(id)) followCancellation(id);
		}
	}

	// The button stays mounted while it works, so keyboard focus is not lost.
	async function retryLoad() {
		if (retrying) return;
		setRetrying(true);
		try {
			showReservations(await loadReservations());
			setError("");
			titleRef.current?.focus();
		} catch (err) {
			setError(err.message);
		} finally {
			setRetrying(false);
		}
	}

	function showCancellationError(id, message) {
		setCancellationErrors((current) => ({ ...current, [id]: message }));
	}

	async function checkCancellation(id) {
		const check = Symbol();
		latestCheckRef.current[id] = check;
		showCancellationError(id, CHECKING_CANCELLATION);
		let latest;
		try {
			latest = (await loadReservations()).find((item) => item.id === id);
		} catch {
			// The result stays unknown; the guest can check again.
		}
		// A newer attempt or check reports its own result.
		if (latestCheckRef.current[id] !== check) return;
		if (latest) {
			setReservations((current) =>
				current.map((item) => (item.id === id ? latest : item)),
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

	async function followCancellation(id) {
		if (pendingIdsRef.current.has(id)) return;
		pendingIdsRef.current.add(id);
		setPendingIds(new Set(pendingIdsRef.current));
		showCancellationError(id, "");
		latestCheckRef.current[id] = null;
		let cancelled;
		let failure;
		try {
			cancelled = await pendingCancellations.get(id);
		} catch (err) {
			failure = err;
		}
		// The guest left: the result waits for the next visit.
		if (!mountedRef.current) return;
		pendingCancellations.delete(id);
		pendingIdsRef.current.delete(id);
		setPendingIds(new Set(pendingIdsRef.current));
		if (cancelled) {
			setReservations((current) =>
				current.map((item) => (item.id === id ? cancelled : item)),
			);
		} else if (failure && !isUncertainResult(failure)) {
			showCancellationError(
				id,
				failure.message || "No se pudo cancelar. Intentá nuevamente.",
			);
		} else {
			// Not awaited: the dialog stays locked until this handler settles.
			checkCancellation(id);
		}
	}

	async function confirmCancelReservation() {
		const reservation = cancelTarget;
		if (!reservation || pendingIdsRef.current.has(reservation.id)) return;

		pendingCancellations.set(reservation.id, cancelReservation(reservation.id));
		await followCancellation(reservation.id);
		setCancelTarget(null);
	}

	useEffect(() => {
		mountedRef.current = true;
		loadReservations()
			.then(showReservations)
			.catch((err) => setError(err.message))
			.finally(() => setLoading(false));
		return () => {
			mountedRef.current = false;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps -- loads once per visit
	}, []);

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
				<h1 ref={titleRef} tabIndex={-1}>
					Mis reservas
				</h1>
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
						aria-disabled={retrying}
						onClick={retryLoad}
					>
						{retrying ? "Reintentando…" : "Reintentar"}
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
										<p className="reservation-cancel-policy">
											Podés cancelar sin cargo hasta el día anterior al
											check-in.
										</p>
										{cancellationErrors[r.id] && (
											<p className="reservation-cancel-error" role="alert">
												{cancellationErrors[r.id]}
											</p>
										)}
										{UNCERTAIN_MESSAGES.has(cancellationErrors[r.id]) && (
											<button
												type="button"
												className="reservations-back reservation-check"
												aria-disabled={
													cancellationErrors[r.id] === CHECKING_CANCELLATION
												}
												onClick={() => {
													if (
														cancellationErrors[r.id] !== CHECKING_CANCELLATION
													)
														checkCancellation(r.id);
												}}
											>
												Comprobar estado
											</button>
										)}
									</div>
								)}
								{r.status === "CONFIRMED" && !canCancel(r) && (
									<div className="reservation-actions">
										<p className="reservation-cancel-policy">
											El plazo de cancelación venció el día anterior al
											check-in.
										</p>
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
				pendingLabel="Cancelando…"
				onConfirm={confirmCancelReservation}
				onCancel={() => setCancelTarget(null)}
				testId="confirm-cancel-reservation"
			/>
		</main>
	);
}
