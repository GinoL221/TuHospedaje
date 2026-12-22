import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter/wght.css";
import App from "./App";
import "./App.css";
import "./layout.css";
import "react-datepicker/dist/react-datepicker.css";
import "./styles/datepicker.css";

async function bootstrap() {
	const root = document.getElementById("root");
	// Vite elimina por completo el arranque mock del build de producción.
	if (import.meta.env.DEV && import.meta.env.VITE_DEV_MOCK === "1") {
		try {
			const { startMockApi } = await import("./mocks/browser");
			await startMockApi();
		} catch {
			const main = document.createElement("main");
			const heading = document.createElement("h1");
			heading.textContent = "No se pudo iniciar el modo mock";
			const message = document.createElement("p");
			message.textContent =
				"Abrí http://127.0.0.1:15173, verificá que el navegador permita service workers y recargá la página. No se usará la API real.";
			main.append(heading, message);
			root.replaceChildren(main);
			return;
		}
	}
	createRoot(root).render(
		<StrictMode>
			<App />
		</StrictMode>,
	);
}

bootstrap();
