import { setupWorker } from "msw/browser";
import { handlers } from "./handlers.js";

export function startMockApi() {
	return setupWorker(...handlers).start({
		serviceWorker: { url: "/mockServiceWorker.js" },
		// Lo no interceptado es solo el mismo origen (Vite, /mock-images) y los
		// íconos de img.icons8.com; el resto ya falló cerrado en `handlers`.
		onUnhandledRequest: "bypass",
	});
}
