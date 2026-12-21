import { getResponse } from "msw";
import { describe, expect, it } from "vitest";
import { handlers } from "./handlers.js";
import { MOCK_ORIGIN } from "./api.js";

const resolve = (url, method = "GET") =>
	getResponse(handlers, new Request(url, { method }));

describe("handlers de MSW (fallo cerrado)", () => {
	it("convierte la API real en localhost:8080 en error de red", async () => {
		for (const method of ["GET", "POST"]) {
			const res = await resolve("http://localhost:8080/api/x", method);
			expect(res?.type).toBe("error");
		}
		expect((await resolve("https://example.com/api/x"))?.type).toBe("error");
	});

	it("responde /api del origen mock con fixtures", async () => {
		const res = await resolve(`${MOCK_ORIGIN}/api/categories`);
		expect(res.status).toBe(200);
	});

	it("deja pasar assets del mismo origen sin interceptarlos", async () => {
		expect(await resolve(`${MOCK_ORIGIN}/src/main.jsx`)).toBeUndefined();
		expect(
			await resolve(`${MOCK_ORIGIN}/mock-images/lodging-001/0.jpg`),
		).toBeUndefined();
	});

	it("no intercepta GET a img.icons8.com pero sí otros métodos", async () => {
		const url = "https://img.icons8.com/ios-filled/50/ffffff/facebook.png";
		expect(await resolve(url)).toBeUndefined();
		expect((await resolve(url, "POST"))?.type).toBe("error");
	});
});
