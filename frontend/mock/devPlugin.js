import { createReadStream, existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOG, IMAGE_COUNT } from "../src/mocks/fixtures.js";

const IMAGES_ROOT = resolve(
	dirname(fileURLToPath(import.meta.url)),
	"../../assets/canonical-lodging-images",
);
const ALLOWED_DIRS = new Set(CATALOG.map((l) => l.dir));
const IMAGE_PATH = /^\/mock-images\/([\w-]+)\/(\d+)\.jpg$/;
const WORKER_PATH = "/mockServiceWorker.js";
const CANONICAL_HOST = "127.0.0.1:15173";
const LOCALHOST = "localhost:15173";
const imageFiles = new Map();

// Solo carpetas del catálogo y un índice acotado: no hay lectura arbitraria.
export function masterFor(pathname) {
	const match = pathname.match(IMAGE_PATH);
	if (!match) return null;
	const [, dir, index] = match;
	if (!ALLOWED_DIRS.has(dir) || Number(index) >= IMAGE_COUNT) return null;
	const masters = join(IMAGES_ROOT, dir, "masters");
	if (!imageFiles.has(dir)) {
		imageFiles.set(
			dir,
			existsSync(masters)
				? readdirSync(masters)
						.filter((f) => f.endsWith(".jpg"))
						.sort()
						.slice(0, IMAGE_COUNT)
				: [],
		);
	}
	const file = imageFiles.get(dir)[Number(index)];
	return file ? join(masters, file) : null;
}

// Solo para `vite serve` con vite.mock.config.js: nada va a public/ ni al build.
export function mockDevAssets() {
	const workerFile = join(
		dirname(createRequire(import.meta.url).resolve("msw/package.json")),
		"lib/mockServiceWorker.js",
	);
	return {
		name: "tuhospedaje-mock-dev-assets",
		apply: "serve",
		configureServer(server) {
			server.middlewares.use((req, res, next) => {
				if (req.method === "GET" && req.headers.host === LOCALHOST) {
					if (
						!req.url.startsWith("/") ||
						req.url.startsWith("//") ||
						req.url.startsWith("/\\")
					) {
						res.statusCode = 400;
						return res.end();
					}
					res.statusCode = 302;
					res.setHeader("Location", `http://${CANONICAL_HOST}${req.url}`);
					return res.end();
				}
				const { pathname } = new URL(req.url, "http://localhost");
				const isMockPath =
					pathname === WORKER_PATH || pathname.startsWith("/mock-images/");
				if (req.method !== "GET" || !isMockPath) return next();
				if (req.headers.host !== CANONICAL_HOST) {
					res.statusCode = 403;
					return res.end();
				}
				const file =
					pathname === WORKER_PATH ? workerFile : masterFor(pathname);
				if (!file) {
					res.statusCode = 404;
					return res.end();
				}
				res.setHeader(
					"Content-Type",
					file === workerFile ? "text/javascript" : "image/jpeg",
				);
				res.setHeader("Cache-Control", "no-cache");
				createReadStream(file)
					.on("error", () => {
						if (res.headersSent) return res.destroy();
						res.statusCode = 500;
						res.end();
					})
					.pipe(res);
			});
		},
	};
}
