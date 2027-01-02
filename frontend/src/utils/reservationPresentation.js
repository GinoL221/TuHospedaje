export function hasReservationNotes(notes) {
	return typeof notes === "string" && notes.trim().length > 0;
}

export function formatReservationDate(isoDate) {
	if (!isoDate) return "-";
	const raw = String(isoDate);
	if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
	const [year, month, day] = raw.split("-");
	return `${day}/${month}/${year}`;
}

export function reservationCreatedAtLabel({ createdAt, createdAtDerived }) {
	if (!createdAt) return null;

	const [date, time = ""] = createdAt.split("T");
	const formattedDate = date.split("-").reverse().join("/");
	const formattedTime = time.slice(0, 5);
	const label = createdAtDerived ? "Fecha estimada" : "Fecha de creación";

	return `${label}: ${formattedDate} ${formattedTime}`.trim();
}

/**
 * The same stamp without the sentence label, for tables whose column header
 * already says what the value is. A derived date keeps its qualifier.
 */
export function reservationCreatedAtValue({ createdAt, createdAtDerived }) {
	const stamp = reservationCreatedAtLabel({ createdAt, createdAtDerived })
		?.replace(/^Fecha (de creación|estimada): /, "")
		.trim();
	if (!stamp) return null;

	return createdAtDerived ? `estimada · ${stamp}` : stamp;
}
