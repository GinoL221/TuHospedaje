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
