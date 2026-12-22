// @vitest-environment node
import { PassThrough, Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";

vi.mock("node:fs", async (importOriginal) => {
	const actual = await importOriginal();
	return {
		...actual,
		readdirSync: vi.fn(actual.readdirSync),
		createReadStream: vi.fn(actual.createReadStream),
	};
});
import { createReadStream, readdirSync } from "node:fs";
import { masterFor, mockDevAssets } from "./devPlugin.js";

const BA = "lodging-001-hotel-buenos-aires-centro";
const photo = `/mock-images/${BA}/0.jpg`;

function middleware() {
	let handler;
	mockDevAssets().configureServer({
		middlewares: {
			use(fn) {
				handler = fn;
			},
		},
	});
	return handler;
}
async function request(url, { host = "127.0.0.1:15173", method = "GET" } = {}) {
	const res = new PassThrough();
	res.statusCode = 200;
	res.headers = {};
	res.setHeader = (name, value) => {
		res.headers[name.toLowerCase()] = value;
	};
	let next = false;
	const chunks = [];
	res.on("data", (chunk) => chunks.push(chunk));
	const ended = new Promise((resolve) => res.on("end", resolve));
	middleware()({ url, method, headers: { host } }, res, () => {
		next = true;
		res.end();
	});
	await ended;
	return {
		status: res.statusCode,
		headers: res.headers,
		body: Buffer.concat(chunks),
		next,
	};
}

describe("masterFor (lista cerrada de fotos)", () => {
	it.each([
		"/mock-images/lodging-004-hostel-cordoba-backpackers/0.jpg",
		`/mock-images/${BA}/5.jpg`,
		"/mock-images/%2e%2e%2fpackage.json",
		`/mock-images/${BA}/-1.jpg`,
		"/mock-images/__proto__/0.jpg",
	])("rechaza %s", (pathname) => {
		expect(masterFor(pathname)).toBeNull();
	});

	it("no consulta el disco si la ruta no coincide", () => {
		readdirSync.mockClear();
		expect(masterFor(`/mock-images/${BA}/0.png`)).toBeNull();
		expect(readdirSync).not.toHaveBeenCalled();
	});

	it("resuelve la primera foto del catálogo sin releer el directorio", () => {
		readdirSync.mockClear();
		expect(masterFor(photo)).toMatch(
			/masters\/lodging-001-scene-01-fachada-acceso-urbano-v001\.jpg$/,
		);
		expect(masterFor(photo)).toMatch(/\.jpg$/);
		expect(readdirSync).toHaveBeenCalledTimes(1);
	});
});

describe("middleware público de assets mock", () => {
	it("sirve el worker y la foto con su MIME", async () => {
		const worker = await request("/mockServiceWorker.js");
		expect(worker.status).toBe(200);
		expect(worker.headers["content-type"]).toBe("text/javascript");
		expect(worker.body.length).toBeGreaterThan(0);
		const image = await request(photo);
		expect(image.status).toBe(200);
		expect(image.headers["content-type"]).toBe("image/jpeg");
		expect(image.body.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
	});
	it("rechaza rutas y hosts no permitidos y deja pasar métodos distintos de GET", async () => {
		expect((await request("/mock-images/no/0.jpg")).status).toBe(404);
		for (const host of [
			"evil.example:15173",
			"127.0.0.1",
			"localhost.evil:15173",
		]) {
			const response = await request(photo, { host });
			expect(response.status).toBe(403);
			expect(response.body.length).toBe(0);
			const worker = await request("/mockServiceWorker.js", { host });
			expect(worker.status).toBe(403);
			expect(worker.body.length).toBe(0);
		}
		expect((await request(photo, { method: "POST" })).next).toBe(true);
		expect((await request("/other")).next).toBe(true);
	});
	it("redirige localhost al origen fijo conservando ruta y búsqueda sin redirección abierta", async () => {
		const response = await request("/lodgings/1?x=2", {
			host: "localhost:15173",
		});
		expect(response.status).toBe(302);
		expect(response.headers.location).toBe(
			"http://127.0.0.1:15173/lodgings/1?x=2",
		);
		const evil = await request("//evil.example/path", {
			host: "localhost:15173",
		});
		expect(evil.headers.location).toBeUndefined();
	});
	it("responde 500 si falla el stream", async () => {
		createReadStream.mockImplementationOnce(
			() =>
				new Readable({
					read() {
						this.destroy(new Error("fallo"));
					},
				}),
		);
		const response = await request("/mockServiceWorker.js");
		expect(response.status).toBe(500);
		expect(response.body.length).toBe(0);
	});
});
