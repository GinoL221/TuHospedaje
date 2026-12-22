import { expect, it, vi } from "vitest";

vi.mock("./fixtures.js", async (importOriginal) => {
	const fixtures = await importOriginal();
	return {
		...fixtures,
		CATALOG: [
			...fixtures.CATALOG,
			{ ...fixtures.CATALOG[0], id: 9 },
			{ ...fixtures.CATALOG[0], id: 10 },
		],
	};
});

import { mockApi } from "./api.js";

it("usa nueve resultados por defecto y conserva el décimo en la página siguiente", () => {
	for (const [query, ids, currentPage] of [
		["", [1, 2, 3, 4, 5, 6, 7, 8, 9], 0],
		["page=&size=", [1, 2, 3, 4, 5, 6, 7, 8, 9], 0],
		["page=1", [10], 1],
	]) {
		const result = mockApi(
			"GET",
			"/lodgings/search",
			new URLSearchParams(query),
		);
		expect(result.status).toBe(200);
		expect(result.body.lodgings.map((lodging) => lodging.id)).toEqual(ids);
		expect(result.body).toMatchObject({
			currentPage,
			totalItems: 10,
			totalPages: 2,
			catalogItems: 10,
		});
	}
});
