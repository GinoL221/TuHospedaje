import { describe, expect, it } from "vitest";
import { masterFor } from "./devPlugin.js";

const BA = "lodging-001-hotel-buenos-aires-centro";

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

	it("resuelve la primera foto del catálogo", () => {
		expect(masterFor(`/mock-images/${BA}/0.jpg`)).toMatch(
			/masters\/lodging-001-scene-01-fachada-acceso-urbano-v001\.jpg$/,
		);
	});
});
