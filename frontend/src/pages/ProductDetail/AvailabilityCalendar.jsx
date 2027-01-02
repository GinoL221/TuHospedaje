import DatePicker, { registerLocale } from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import "../../styles/datepicker.css";
import CalendarStep from "../../components/CalendarStep";
import { es } from "date-fns/locale/es";
import { minCheckoutDate } from "../../utils/dateRange";

registerLocale("es", es);

function DateRangeInputs({
	checkIn,
	checkOut,
	activeField,
	onActivateField,
	drafts,
	errors,
	onEditDate,
	onCommitDate,
	inputRefs,
	calendarOpen,
	disabled,
	"aria-invalid": ariaInvalid,
	"aria-describedby": ariaDescribedBy,
}) {
	const formatDate = (date) =>
		date
			? new Intl.DateTimeFormat("es-AR", {
					day: "2-digit",
					month: "2-digit",
					year: "numeric",
				}).format(date)
			: "";
	return (
		<div className="date-range-inputs">
			{[
				["checkIn", "Check-in", "product-check-in", checkIn],
				["checkOut", "Check-out", "product-check-out", checkOut],
			].map(([field, label, inputId, date]) => (
				<div className="date-range-field" key={field}>
					<label htmlFor={inputId}>{label}</label>
					<input
						ref={(input) => {
							inputRefs.current[field] = input;
						}}
						id={inputId}
						role="combobox"
						aria-label={label}
						value={drafts[field] ?? formatDate(date)}
						placeholder="dd/mm/aaaa"
						inputMode="numeric"
						disabled={disabled}
						required
						aria-required="true"
						aria-invalid={errors[field] ? "true" : ariaInvalid}
						aria-describedby={[
							ariaDescribedBy || "product-date-format",
							errors[field] && `product-${field}-error`,
						]
							.filter(Boolean)
							.join(" ")}
						aria-expanded={calendarOpen && activeField === field}
						aria-controls={calendarOpen ? "product-range-calendar" : undefined}
						aria-haspopup="dialog"
						onChange={(event) => onEditDate(field, event.target.value)}
						onBlur={() => onCommitDate(field)}
						onClick={() => onActivateField(field)}
						onFocus={() => onActivateField(field)}
						onKeyDown={(event) => {
							if (event.key === "Enter") {
								event.preventDefault();
								event.stopPropagation();
								onCommitDate(field);
							}
						}}
					/>
					{errors[field] && (
						<p
							id={`product-${field}-error`}
							className="availability-alert"
							role="alert"
						>
							{errors[field]}
						</p>
					)}
				</div>
			))}
		</div>
	);
}

export default function AvailabilityCalendar({
	booking,
	availabilityMessageId,
}) {
	const {
		checkIn,
		checkOut,
		activeDateField,
		calendarOpen,
		dateControlsRef,
		dateInputRefs,
		dateDrafts,
		dateErrors,
		hasDateDraft,
		nights,
		selectionConflict,
		availabilityStatus,
		activateDateField,
		closeCalendar,
		handleDateControlKeys,
		selectCalendarDate,
		editTypedDate,
		commitTypedDate,
		clearDates,
		isDateOccupied,
		isRangeAvailable,
	} = booking;
	const instruction =
		activeDateField === "checkIn" ? "Elegí la entrada" : "Elegí la salida";
	const selection =
		nights === 1 ? "1 noche seleccionada" : `${nights} noches seleccionadas`;

	return (
		<div
			className="date-pickers"
			role="group"
			aria-label="Fechas de la estadía"
			aria-describedby={availabilityMessageId}
		>
			<div
				className="date-range-controls"
				ref={dateControlsRef}
				onKeyDown={handleDateControlKeys}
				onBlur={(event) => {
					if (!event.currentTarget.contains(event.relatedTarget))
						closeCalendar();
				}}
			>
				<DateRangeInputs
					checkIn={checkIn}
					checkOut={checkOut}
					activeField={activeDateField}
					onActivateField={activateDateField}
					drafts={dateDrafts}
					errors={dateErrors}
					onEditDate={editTypedDate}
					onCommitDate={commitTypedDate}
					inputRefs={dateInputRefs}
					calendarOpen={calendarOpen}
					disabled={availabilityStatus !== "ready"}
					aria-invalid={selectionConflict.visible ? "true" : undefined}
					aria-describedby={availabilityMessageId}
				/>
				{calendarOpen && (
					<div
						id="product-range-calendar"
						className="product-datepicker-popper"
						role="dialog"
						aria-label="Calendario de la estadía"
					>
						<CalendarStep
							onClose={() => closeCalendar(true)}
							instruction={instruction}
						/>
						<DatePicker
							inline
							locale="es"
							selected={activeDateField === "checkIn" ? checkIn : checkOut}
							onChange={selectCalendarDate}
							selectsStart={activeDateField === "checkIn"}
							selectsEnd={activeDateField === "checkOut"}
							allowSameDay
							startDate={checkIn}
							endDate={checkOut}
							monthsShown={2}
							filterDate={(date) =>
								activeDateField === "checkIn"
									? availabilityStatus === "ready" && !isDateOccupied(date)
									: Boolean(
											checkIn &&
											date > checkIn &&
											isRangeAvailable(checkIn, date),
										)
							}
							minDate={
								activeDateField === "checkOut" && checkIn
									? minCheckoutDate(checkIn)
									: new Date()
							}
							onClickOutside={(event) => {
								if (!dateControlsRef.current?.contains(event.target))
									closeCalendar();
							}}
						/>
					</div>
				)}
			</div>
			<p id="product-date-format" className="availability-status">
				Escribí dd/mm/aaaa y presioná Enter, o elegí las fechas en el
				calendario.
			</p>
			<div className="date-range-actions">
				<p className="date-range-instruction" aria-live="polite">
					{nights > 0 && !hasDateDraft && !calendarOpen
						? selection
						: instruction}
				</p>
				<button
					type="button"
					className="date-range-clear"
					onClick={clearDates}
					disabled={!checkIn && !checkOut && !hasDateDraft}
				>
					Limpiar fechas
				</button>
			</div>
		</div>
	);
}
