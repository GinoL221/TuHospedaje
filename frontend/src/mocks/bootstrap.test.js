import { afterEach, describe, expect, it, vi } from "vitest";

describe("arranque de la aplicación", () => {
	afterEach(() => {
		vi.unstubAllEnvs();
		vi.doUnmock("./browser");
		vi.doUnmock("../App");
		vi.doUnmock("react-dom/client");
		vi.resetModules();
		document.body.replaceChildren();
	});

	it.each([
		[false, "1"],
		[true, "0"],
	])("no carga MSW con DEV=%s y VITE_DEV_MOCK=%s", async (dev, flag) => {
		vi.resetModules();
		vi.stubEnv("DEV", dev);
		vi.stubEnv("VITE_DEV_MOCK", flag);
		const load = vi.fn(() => ({ startMockApi: vi.fn() }));
		vi.doMock("./browser", load);
		vi.doMock("../App", () => ({ default: () => null }));
		const render = vi.fn();
		vi.doMock("react-dom/client", () => ({ createRoot: () => ({ render }) }));
		document.body.innerHTML = '<div id="root"></div>';
		await import("../main.jsx");
		expect(render).toHaveBeenCalledOnce();
		expect(load).not.toHaveBeenCalled();
	});
	it.each(["importación", "inicio"])(
		"muestra el error real si falla la %s de MSW",
		async (failure) => {
			vi.resetModules();
			vi.stubEnv("DEV", true);
			vi.stubEnv("VITE_DEV_MOCK", "1");
			vi.doMock("../App", () => ({ default: () => null }));
			const render = vi.fn();
			vi.doMock("react-dom/client", () => ({ createRoot: () => ({ render }) }));
			const startMockApi = vi
				.fn()
				.mockRejectedValue(new Error("inicio fallido"));
			vi.doMock("./browser", () => {
				if (failure === "importación") throw new Error("importación fallida");
				return {
					startMockApi,
				};
			});
			document.body.innerHTML = '<div id="root"></div>';
			await import("../main.jsx");
			await vi.waitFor(() =>
				expect(document.querySelector("main h1")?.textContent).toBe(
					"No se pudo iniciar el modo mock",
				),
			);
			expect(document.querySelector("main").textContent).toContain(
				"127.0.0.1:15173",
			);
			expect(document.querySelector("main").textContent).toContain(
				"service worker",
			);
			expect(document.querySelector("main").textContent).toContain("API real");
			expect(startMockApi).toHaveBeenCalledTimes(failure === "inicio" ? 1 : 0);
			expect(render).not.toHaveBeenCalled();
		},
	);

	it("el arranque real espera al worker antes de montar", async () => {
		vi.resetModules();
		vi.stubEnv("DEV", true);
		vi.stubEnv("VITE_DEV_MOCK", "1");
		vi.doMock("../App", () => ({ default: () => null }));
		const render = vi.fn();
		vi.doMock("react-dom/client", () => ({ createRoot: () => ({ render }) }));
		let finish;
		const startMockApi = vi.fn(
			() =>
				new Promise((resolve) => {
					finish = resolve;
				}),
		);
		vi.doMock("./browser", () => ({ startMockApi }));
		document.body.innerHTML = '<div id="root"></div>';
		await import("../main.jsx");
		await vi.waitFor(() => expect(startMockApi).toHaveBeenCalledOnce());
		expect(render).not.toHaveBeenCalled();
		finish();
		await vi.waitFor(() => expect(render).toHaveBeenCalledOnce());
	});
});
