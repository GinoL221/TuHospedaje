export default function CalendarStep({ instruction, onClose }) {
	return (
		<div className="calendar-step">
			<strong>{instruction}:</strong>
			<button
				type="button"
				className="calendar-close"
				aria-label="Cerrar calendario"
				onClick={onClose}
			>
				Cerrar
			</button>
		</div>
	);
}
