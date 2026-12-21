import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter/wght.css";
import App from "./App";
import "./App.css";
import "./layout.css";
import "react-datepicker/dist/react-datepicker.css";
import "./styles/datepicker.css";

async function bootstrap() {
	// Solo `npm run dev:mock` define VITE_DEV_MOCK; en build DEV es false y el
	// bloque (con MSW) se elimina del bundle.
	if (import.meta.env.DEV && import.meta.env.VITE_DEV_MOCK === "1") {
		const { startMockApi } = await import("./mocks/browser");
		await startMockApi();
	}
	createRoot(document.getElementById("root")).render(
		<StrictMode>
			<App />
		</StrictMode>,
	);
}

bootstrap();
