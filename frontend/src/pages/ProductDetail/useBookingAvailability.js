import { useRef, useState, useEffect } from "react";
import useAvailability from "../../hooks/useAvailability";
import { parseLocalDate } from "../../utils/dateRange";

export function toCalendarDay(value) {
	if (typeof value === "string") {
		const [year, month, day] = value.slice(0, 10).split("-").map(Number);
		if (year && month && day) return new Date(year, month - 1, day);
	}

	const date = new Date(value);
	return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export default function useBookingAvailability(id, initialDates) {
	const [checkIn, setCheckIn] = useState(() =>
		parseLocalDate(initialDates?.checkIn),
	);
	const [checkOut, setCheckOut] = useState(() =>
		parseLocalDate(initialDates?.checkOut),
	);
	const [activeDateField, setActiveDateField] = useState("checkIn");
	const [calendarOpen, setCalendarOpen] = useState(false);
	const dateControlsRef = useRef(null);
	const dateInputRefs = useRef({});
	const ignoreFocusOpening = useRef(false);
	const [dateDrafts, setDateDrafts] = useState({
		checkIn: null,
		checkOut: null,
	});
	const [dateErrors, setDateErrors] = useState({});
	const hasDateDraft = Object.values(dateDrafts).some(
		(value) => value !== null,
	);
	const [selectionConflict, setSelectionConflict] = useState({
		lodgingId: id,
		visible: false,
	});
	if (selectionConflict.lodgingId !== id) {
		setSelectionConflict({ lodgingId: id, visible: false });
	}
	const {
		status: availabilityStatus,
		occupiedRanges,
		load: loadAvailability,
		retry: retryAvailability,
	} = useAvailability(id);

	// A single effect replaces the two duplicated availability fetches: it
	// runs the dateless (full occupied-ranges) load on mount/reset, then
	// re-runs with the selected range only once both dates are picked (a
	// partial selection must not trigger a premature refetch).
	useEffect(() => {
		if ((checkIn && !checkOut) || (!checkIn && checkOut)) return;
		loadAvailability({ checkIn, checkOut });
	}, [checkIn, checkOut, loadAvailability]);

	function isDateOccupied(date) {
		const calendarDate = toCalendarDay(date);
		return occupiedRanges.some(
			(range) =>
				calendarDate >= toCalendarDay(range.checkIn) &&
				calendarDate < toCalendarDay(range.checkOut),
		);
	}

	function isRangeAvailable(start, end) {
		if (availabilityStatus !== "ready" || !start || !end) return false;
		const checkInDate = toCalendarDay(start);
		const checkOutDate = toCalendarDay(end);
		return !occupiedRanges.some(
			(range) =>
				checkInDate < toCalendarDay(range.checkOut) &&
				checkOutDate > toCalendarDay(range.checkIn),
		);
	}

	function activateDateField(field) {
		setActiveDateField(field === "checkOut" && !checkIn ? "checkIn" : field);
		if (ignoreFocusOpening.current) {
			ignoreFocusOpening.current = false;
			return;
		}
		setCalendarOpen(true);
	}

	function closeCalendar(restoreFocus = false) {
		setCalendarOpen(false);
		const input = dateInputRefs.current[activeDateField];
		if (restoreFocus && input && document.activeElement !== input) {
			ignoreFocusOpening.current = true;
			input.focus();
		}
	}

	function handleDateControlKeys(event) {
		if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			closeCalendar(true);
		} else if (
			event.key === "ArrowDown" &&
			Object.values(dateInputRefs.current).includes(event.target)
		) {
			event.preventDefault();
			setCalendarOpen(true);
			const day =
				dateControlsRef.current?.querySelector(
					".react-datepicker__day[tabindex='0'][aria-disabled='false']",
				) ||
				dateControlsRef.current?.querySelector(
					".react-datepicker__day[aria-disabled='false']",
				);
			day?.focus();
		}
	}

	function applyDate(date, field) {
		if (!date || availabilityStatus !== "ready") return false;
		if (field === "checkIn") {
			if (date < toCalendarDay(new Date()) || isDateOccupied(date))
				return false;
			setCheckIn(date);
			if (!checkOut || date >= checkOut || !isRangeAvailable(date, checkOut)) {
				setCheckOut(null);
			}
			setActiveDateField("checkOut");
		} else {
			if (!checkIn || date <= checkIn || !isRangeAvailable(checkIn, date))
				return false;
			setCheckOut(date);
		}
		setSelectionConflict({ lodgingId: id, visible: false });
		return true;
	}

	function selectCalendarDate(date) {
		if (applyDate(date, activeDateField)) {
			if (activeDateField === "checkOut") closeCalendar(true);
			setDateDrafts((current) => ({ ...current, [activeDateField]: null }));
			setDateErrors((current) => ({
				...current,
				[activeDateField]: undefined,
			}));
		}
	}

	function editTypedDate(field, value) {
		setDateDrafts((current) => ({ ...current, [field]: value }));
		setDateErrors((current) => ({ ...current, [field]: undefined }));
	}

	function commitTypedDate(field) {
		const draft = dateDrafts[field];
		if (draft === null) return;
		if (!draft.trim()) {
			if (field === "checkIn") {
				clearDates();
			} else {
				setCheckOut(null);
				setDateDrafts((current) => ({ ...current, checkOut: null }));
				setDateErrors((current) => ({ ...current, checkOut: undefined }));
			}
			return;
		}
		const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(draft.trim());
		const date = match
			? new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]))
			: null;
		if (
			!date ||
			date.getFullYear() !== Number(match[3]) ||
			date.getMonth() !== Number(match[2]) - 1 ||
			date.getDate() !== Number(match[1])
		) {
			setDateErrors((current) => ({
				...current,
				[field]: "Ingresá una fecha válida en formato dd/mm/aaaa.",
			}));
			return;
		}
		if (!applyDate(date, field)) {
			setDateErrors((current) => ({
				...current,
				[field]: "La fecha no está disponible o no forma un rango válido.",
			}));
			return;
		}
		setDateDrafts((current) => ({ ...current, [field]: null }));
		setDateErrors((current) => ({ ...current, [field]: undefined }));
		if (field === "checkOut") closeCalendar(true);
	}

	function clearDates() {
		setCalendarOpen(false);
		setDateDrafts({ checkIn: null, checkOut: null });
		setDateErrors({});
		setCheckIn(null);
		setCheckOut(null);
		setActiveDateField("checkIn");
		setSelectionConflict({ lodgingId: id, visible: false });
	}

	function calcNights() {
		if (!checkIn || !checkOut) return 0;
		return Math.round((checkOut - checkIn) / (1000 * 60 * 60 * 24));
	}

	// A prior selection can become invalid if a refreshed response reveals
	// it now overlaps a confirmed reservation (e.g. a concurrent booking).
	// No stale/failed result may authorize a booking, so the selection is
	// adjusted directly during render (React's documented "adjusting state
	// when a prop changes" pattern, not an effect) and the user gets an
	// explicit conflict message instead. Clearing checkIn/checkOut makes
	// this condition false on the immediate re-render, so it cannot loop.
	if (
		availabilityStatus === "ready" &&
		checkIn &&
		checkOut &&
		!isRangeAvailable(checkIn, checkOut)
	) {
		setCheckIn(null);
		setCheckOut(null);
		setActiveDateField("checkIn");
		setDateDrafts({ checkIn: null, checkOut: null });
		setDateErrors({});
		setSelectionConflict({ lodgingId: id, visible: true });
	}

	return {
		checkIn,
		checkOut,
		activeDateField,
		calendarOpen,
		dateControlsRef,
		dateInputRefs,
		dateDrafts,
		dateErrors,
		hasDateDraft,
		selectionConflict,
		availabilityStatus,
		occupiedRanges,
		retryAvailability,
		activateDateField,
		closeCalendar,
		handleDateControlKeys,
		selectCalendarDate,
		editTypedDate,
		commitTypedDate,
		clearDates,
		isDateOccupied,
		isRangeAvailable,
		nights: calcNights(),
	};
}
