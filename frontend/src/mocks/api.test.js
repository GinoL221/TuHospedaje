import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { mockApi, MOCK_ORIGIN } from "./api.js";
import { CATALOG } from "./fixtures.js";

const NOW = new Date(2026, 0, 1);
const call = (method, path) => {
	const url = new URL(path, MOCK_ORIGIN);
	return mockApi(method, url.pathname, url.searchParams, NOW);
};

describe("mock API (modo dev:mock)", () => {
	it("usa un origen loopback con puerto fijo 15173", () => {
		expect(MOCK_ORIGIN).toBe("http://127.0.0.1:15173");
	});

	it("lista categorías con la forma del contrato", () => {
		const { status, body } = call("GET", "/categories");
		expect(status).toBe(200);
		expect(body[0]).toEqual(
			expect.objectContaining({
				id: expect.any(Number),
				name: expect.any(String),
				icon: expect.any(String),
			}),
		);
	});

	it("autocompleta ciudades de Buenos Aires y Bariloche", () => {
		expect(call("GET", "/lodgings/cities?q=bar").body).toEqual(["Bariloche"]);
		expect(call("GET", "/lodgings/cities?q=bue").body).toEqual([
			"Buenos Aires",
		]);
		expect(call("GET", "/lodgings/cities?q=zzz").body).toEqual([]);
	});

	it("busca por ciudad y categoría", () => {
		const { body } = call(
			"GET",
			"/lodgings/search?city=Bariloche&categories=1",
		);
		expect(body.lodgings.length).toBeGreaterThan(0);
		expect(body.lodgings.every((l) => l.city === "Bariloche")).toBe(true);
		expect(body.totalItems).toBe(body.lodgings.length);
		expect(body.catalogItems).toBe(CATALOG.length);
	});

	it("respeta la paginación de búsqueda y sus totales", () => {
		for (const [query, ids, currentPage, totalItems, totalPages] of [
			["", [1, 2, 3, 4, 5, 6, 7, 8], 0, 8, 1],
			["?page=&size=", [1, 2, 3, 4, 5, 6, 7, 8], 0, 8, 1],
			["?page=1&size=3", [4, 5, 6], 1, 8, 3],
			["?page=2&size=3", [7, 8], 2, 8, 3],
			["?page=4&size=3", [], 4, 8, 3],
			["?city=inexistente&page=2&size=3", [], 2, 0, 0],
			["?size=100", [1, 2, 3, 4, 5, 6, 7, 8], 0, 8, 1],
		]) {
			const { status, body } = call("GET", `/lodgings/search${query}`);
			expect(status).toBe(200);
			expect(body.lodgings.map((lodging) => lodging.id)).toEqual(ids);
			expect(body).toMatchObject({
				currentPage,
				totalItems,
				totalPages,
				catalogItems: 8,
			});
		}
	});

	it("rechaza paginación inválida", () => {
		for (const query of [
			"page=-1",
			"page=x",
			"page=1.5",
			"page=2147483648",
			"size=0",
			"size=-1",
			"size=101",
			"size=x",
			"size=1.5",
		]) {
			expect(call("GET", `/lodgings/search?${query}`).status).toBe(400);
		}
	});

	it("conserva días locales al cruzar el fin del horario de verano", () => {
		const script = `import { mockApi } from './src/mocks/api.js';
			const result = mockApi('GET', '/lodgings/1/availability', new URLSearchParams(), new Date(2026, 9, 24));
			console.log(JSON.stringify(result.body.occupiedRanges));`;
		const output = execFileSync(
			process.execPath,
			["--input-type=module", "-e", script],
			{
				env: { ...process.env, TZ: "America/New_York" },
				encoding: "utf8",
			},
		);
		expect(JSON.parse(output)).toEqual([
			{ checkIn: "2026-11-04", checkOut: "2026-11-08" },
		]);
	});

	it("excluye alojamientos ocupados en las fechas buscadas", () => {
		const free = call(
			"GET",
			"/lodgings/search?city=Buenos%20Aires&checkIn=2026-01-02&checkOut=2026-01-04",
		);
		const busy = call(
			"GET",
			"/lodgings/search?city=Buenos%20Aires&checkIn=2026-01-12&checkOut=2026-01-14",
		);
		expect(busy.body.totalItems).toBeLessThan(free.body.totalItems);
	});

	it("devuelve recomendaciones paginadas con revision", () => {
		const { body } = call(
			"GET",
			"/lodgings/recommendations?seed=a&page=0&size=3",
		);
		expect(body.lodgings).toHaveLength(3);
		expect(body).toEqual(
			expect.objectContaining({
				currentPage: 0,
				revision: expect.any(String),
				reset: false,
			}),
		);
		expect(body.totalPages).toBe(Math.ceil(CATALOG.length / 3));
	});

	it("devuelve detalle con fotos locales, disponibilidad y calificaciones", () => {
		const id = CATALOG[0].id;
		const detail = call("GET", `/lodgings/${id}`).body;
		expect(detail.imageUrls.length).toBeGreaterThan(1);
		expect(detail.imageUrls.every((u) => u.startsWith("/mock-images/"))).toBe(
			true,
		);
		expect(
			call("GET", `/lodgings/${id}/availability`).body.occupiedRanges[0],
		).toEqual({
			checkIn: "2026-01-12",
			checkOut: "2026-01-16",
		});
		const ratings = call("GET", `/ratings/lodging/${id}`).body;
		expect(ratings.count).toBe(ratings.ratings.length);
	});

	it("responde 404 a alojamientos inexistentes", () => {
		expect(call("GET", "/lodgings/9999").status).toBe(404);
	});

	it("no es la demo pública", () => {
		expect(call("GET", "/demo")).toEqual({
			status: 200,
			body: { enabled: false },
		});
	});

	it("trata al visitante como anónimo: auth/me y refresh dan 401", () => {
		expect(call("GET", "/auth/me").status).toBe(401);
		expect(call("POST", "/auth/refresh").status).toBe(401);
	});

	it("falla cerrado ante escrituras y endpoints no soportados", () => {
		for (const [m, p] of [
			["POST", "/auth/login"],
			["POST", "/ratings"],
			["PUT", "/lodgings/1"],
			["DELETE", "/favorites/1"],
			["GET", "/favorites"],
			["GET", "/admin/users"],
		]) {
			const r = call(m, p);
			expect(r.status).toBe(501);
			expect(r.body.error).toMatch(/modo mock/i);
		}
	});
});
