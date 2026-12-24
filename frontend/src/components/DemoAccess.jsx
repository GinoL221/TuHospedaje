import "./DemoAccess.css";

export default function DemoAccess({ demo, disabled, onEnter }) {
	return (
		<section className="demo-access" aria-labelledby="demo-access-title">
			<h3 id="demo-access-title">Probá la demo</h3>
			<p>
				Son cuentas compartidas: lo que cargues lo ven los demás visitantes y se
				borra cada noche. No ingreses datos personales reales.
			</p>
			<button
				type="button"
				disabled={disabled}
				onClick={() => onEnter(demo.guest)}
			>
				Entrar como huésped
			</button>
			<button
				type="button"
				className="demo-access-secondary"
				disabled={disabled}
				onClick={() => onEnter(demo.admin, "/administración")}
			>
				Ver el panel de administración
			</button>
			<p className="demo-access-hint">
				El panel es de solo lectura y se ve desde una computadora.
			</p>
		</section>
	);
}
