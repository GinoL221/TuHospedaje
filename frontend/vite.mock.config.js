import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { mockDevAssets } from "./mock/devPlugin.js";
import { MOCK_API_URL, MOCK_PORT } from "./src/mocks/api.js";

// Solo `vite serve` (npm run dev:mock). `define` pisa cualquier VITE_API_URL
// de los archivos de entorno y envDir:false evita leerlos, así que jamás se
// apunta a una API real.
export default defineConfig({
	plugins: [react(), mockDevAssets()],
	envDir: false,
	define: {
		"import.meta.env.VITE_API_URL": JSON.stringify(MOCK_API_URL),
		"import.meta.env.VITE_DEV_MOCK": JSON.stringify("1"),
	},
	server: { host: "127.0.0.1", port: MOCK_PORT, strictPort: true },
});
