const whole = new Intl.NumberFormat("es-AR");
const fractional = new Intl.NumberFormat("es-AR", {
	minimumFractionDigits: 2,
	maximumFractionDigits: 2,
});

export function formatPesos(amount) {
	const formatter = Number.isInteger(amount) ? whole : fractional;
	return `ARS $${formatter.format(amount)}`;
}
