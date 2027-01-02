import { useEffect, useRef } from "react";
import DatePicker, { registerLocale } from "react-datepicker";
import { es } from "date-fns/locale/es";
import "react-datepicker/dist/react-datepicker.css";
import "../../styles/datepicker.css";
import CalendarStep from "../../components/CalendarStep";

registerLocale("es", es);

/** @type {import("react-datepicker").DatePickerProps["popperModifiers"]} */
const homeCalendarModifiers = [
	{
		name: "homeViewport",
		fn: ({ x, rects }) => ({
			// Both pickers use fixed coordinates, so x is relative to the viewport.
			x: Math.max(
				8,
				Math.min(
					x,
					document.documentElement.clientWidth - rects.floating.width - 8,
				),
			),
		}),
	},
];

export default function SearchDatePicker({
	id,
	name,
	selected,
	onChange,
	selectsStart,
	selectsEnd,
	startDate,
	endDate,
	minDate,
	placeholderText,
	ariaLabel,
	ariaInvalid,
	ariaDescribedBy,
	instruction,
	containerRef,
	openOnMount,
	onMountedOpen,
}) {
	const pickerRef = useRef(null);

	useEffect(() => {
		if (!openOnMount) return;
		pickerRef.current?.setFocus?.();
		pickerRef.current?.setOpen?.(true);
		onMountedOpen?.();
	}, [openOnMount, onMountedOpen]);

	function closePicker() {
		containerRef.current
			?.querySelector("input")
			?.focus({ preventScroll: true });
		pickerRef.current?.setOpen?.(false, true);
	}

	function handleDayEscape(event) {
		if (
			event.key !== "Escape" ||
			!event.target.closest(
				".react-datepicker__day, .react-datepicker__navigation, .calendar-close",
			)
		)
			return;
		event.preventDefault();
		event.stopPropagation();
		closePicker();
	}

	return (
		<div ref={containerRef} onKeyDownCapture={handleDayEscape}>
			<label htmlFor={id}>{ariaLabel}</label>
			<DatePicker
				id={id}
				ref={pickerRef}
				name={name}
				selected={selected}
				onChange={onChange}
				selectsStart={selectsStart}
				selectsEnd={selectsEnd}
				popperProps={{ strategy: "fixed" }}
				popperModifiers={homeCalendarModifiers}
				monthsShown={2}
				startDate={startDate}
				endDate={endDate}
				minDate={minDate}
				placeholderText={placeholderText}
				ariaLabel={ariaLabel}
				aria-invalid={ariaInvalid}
				aria-describedby={ariaDescribedBy}
				dateFormat="dd/MM/yyyy"
				locale="es"
				popperClassName="home-datepicker-popper"
			>
				<CalendarStep onClose={closePicker} instruction={instruction} />
			</DatePicker>
		</div>
	);
}
