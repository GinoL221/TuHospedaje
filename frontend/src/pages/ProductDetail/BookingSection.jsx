import { Link, useLocation, useNavigate } from "react-router-dom";
import { formatLocalDate } from "../../utils/dateRange";
import { formatPesos } from "../../utils/formatPesos";
import AvailabilityCalendar from "./AvailabilityCalendar";

export default function BookingSection({
	lodgingId: id,
	lodgingName,
	pricePerNight,
	user,
	sessionUncertain,
	booking,
}) {
	const navigate = useNavigate();
	const location = useLocation();
	const {
		checkIn,
		checkOut,
		hasDateDraft,
		selectionConflict,
		availabilityStatus,
		occupiedRanges,
		retryAvailability,
		nights,
	} = booking;
	const total = pricePerNight ? nights * pricePerNight : 0;
	const availabilityMessageId =
		availabilityStatus === "loading" ||
		(availabilityStatus === "ready" && occupiedRanges.length === 0)
			? "product-availability-status"
			: availabilityStatus === "error" || availabilityStatus === "stale"
				? "product-availability-alert"
				: selectionConflict.visible
					? "product-selection-conflict"
					: undefined;

	return (
		<section className="booking-section" aria-label="Reservar este alojamiento">
			<div className="price-display">
				<strong>{formatPesos(pricePerNight)}</strong> / noche
			</div>

			{availabilityStatus === "loading" && (
				<p
					id={availabilityMessageId}
					className="availability-status"
					role="status"
					aria-live="polite"
				>
					Comprobando disponibilidad...
				</p>
			)}
			{(availabilityStatus === "error" || availabilityStatus === "stale") && (
				<div
					id={availabilityMessageId}
					className="availability-alert"
					role="alert"
					aria-live="assertive"
					aria-atomic="true"
				>
					<p>
						{availabilityStatus === "stale"
							? "No pudimos actualizar la disponibilidad. Los datos mostrados pueden estar desactualizados."
							: "No pudimos obtener la disponibilidad de este alojamiento."}
					</p>
					<button type="button" onClick={retryAvailability}>
						Reintentar
					</button>
				</div>
			)}
			{availabilityStatus === "ready" && occupiedRanges.length === 0 && (
				<p
					id={availabilityMessageId}
					className="availability-status availability-status--available"
					role="status"
					aria-live="polite"
				>
					Todas las fechas están disponibles.
				</p>
			)}
			{selectionConflict.visible && (
				<p
					id={availabilityMessageId}
					className="availability-alert"
					role="alert"
					aria-live="assertive"
					aria-atomic="true"
				>
					Las fechas seleccionadas ya no están disponibles. Elegí otro rango.
				</p>
			)}

			<AvailabilityCalendar
				booking={booking}
				availabilityMessageId={availabilityMessageId}
			/>

			{nights > 0 && !hasDateDraft && (
				<p className="total-estimate">
					Total estimado: <strong>{formatPesos(total)}</strong> ({nights}{" "}
					{nights === 1 ? "noche" : "noches"})
				</p>
			)}

			{sessionUncertain ? (
				<p className="login-prompt">
					Falta verificar tu sesión antes de reservar.
				</p>
			) : user ? (
				<button
					className="btn-reserve"
					onClick={() =>
						navigate(`/booking/${id}`, {
							state: {
								checkIn,
								checkOut,
							},
						})
					}
					disabled={
						!checkIn ||
						!checkOut ||
						hasDateDraft ||
						availabilityStatus !== "ready"
					}
				>
					Reservar
				</button>
			) : (
				<p className="login-prompt">
					<Link
						to="/login"
						state={{
							lodgingName,
							from: {
								pathname: location.pathname,
								search: location.search,
								state: {
									...(location.state ?? {}),
									checkIn: formatLocalDate(checkIn),
									checkOut: formatLocalDate(checkOut),
								},
							},
							message:
								"Para reservar necesitás iniciar sesión. Si no tenés cuenta, registrate.",
						}}
					>
						Iniciá sesión para reservar
					</Link>
				</p>
			)}
		</section>
	);
}
