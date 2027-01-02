import { useEffect, useRef, useState } from "react";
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
	const escapeCloseRef = useRef(false);
	const restoreFramesRef = useRef({ outer: null, inner: null });
	const [suppressOpenOnFocus, setSuppressOpenOnFocus] = useState(false);

	function cancelPendingFocusRestore() {
		if (restoreFramesRef.current.outer !== null) {
			cancelAnimationFrame(restoreFramesRef.current.outer);
			restoreFramesRef.current.outer = null;
		}
		if (restoreFramesRef.current.inner !== null) {
			cancelAnimationFrame(restoreFramesRef.current.inner);
			restoreFramesRef.current.inner = null;
		}
	}

	useEffect(
		() => () => {
			if (restoreFramesRef.current.outer !== null) {
				cancelAnimationFrame(restoreFramesRef.current.outer);
				restoreFramesRef.current.outer = null;
			}
			if (restoreFramesRef.current.inner !== null) {
				cancelAnimationFrame(restoreFramesRef.current.inner);
				restoreFramesRef.current.inner = null;
			}
		},
		[],
	);

	useEffect(() => {
		if (!openOnMount) return;
		pickerRef.current?.setFocus?.();
		pickerRef.current?.setOpen?.(true);
		onMountedOpen?.();
	}, [openOnMount, onMountedOpen]);

	function scheduleFocusRestore() {
		escapeCloseRef.current = false;
		cancelPendingFocusRestore();
		setSuppressOpenOnFocus(true);

		// Wait two animation frames so focus is restored strictly after
		// react-datepicker's single-rAF deferBlur() finishes (WebKit runs
		// setTimeout(0) before rAF, letting deferBlur() blur back to body).
		restoreFramesRef.current.outer = requestAnimationFrame(() => {
			restoreFramesRef.current.outer = null;
			restoreFramesRef.current.inner = requestAnimationFrame(() => {
				restoreFramesRef.current.inner = null;
				const input = containerRef.current?.querySelector("input");
				if (input && document.activeElement !== input) {
					input.focus({ preventScroll: true });
				}
				setSuppressOpenOnFocus(false);
			});
		});
	}

	function handleDatePickerKeyDown(event) {
		if (event.key === "Escape") {
			escapeCloseRef.current = true;
		}
	}

	function handleCalendarOpen() {
		escapeCloseRef.current = false;
		cancelPendingFocusRestore();
		setSuppressOpenOnFocus(false);
	}

	function handleCalendarClose() {
		if (!escapeCloseRef.current) return;
		scheduleFocusRestore();
	}

	function closePicker() {
		escapeCloseRef.current = true;
		pickerRef.current?.setOpen?.(false, true);
		scheduleFocusRestore();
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
				onKeyDown={handleDatePickerKeyDown}
				onCalendarOpen={handleCalendarOpen}
				onCalendarClose={handleCalendarClose}
				preventOpenOnFocus={suppressOpenOnFocus}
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
