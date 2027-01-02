import { StrictMode } from "react";
import { Route, Routes, useLocation, useNavigate } from "react-router-dom";
import {
	act,
	customRender,
	screen,
	userEvent,
	waitFor,
} from "../../test/test-utils";
import { get } from "../../services/api";
import Home from "./Home";

vi.mock("../../services/api", () => ({ get: vi.fn() }));

const dates = "checkIn=2099-03-10&checkOut=2099-03-13";
const route = `/?city=Buenos+Aires&${dates}&categories=1&categories=2&page=3`;

function Detail() {
	const { state } = useLocation();
	const navigate = useNavigate();
	return (
		<>
			<button onClick={() => navigate(-1)}>
				Volver {state?.checkIn} {state?.checkOut}
			</button>
			<button onClick={() => navigate(route)}>Otra búsqueda</button>
			<button onClick={() => navigate(-2)}>Entrada anterior</button>
			<button onClick={() => navigate("/login")}>Login</button>
		</>
	);
}

function Login() {
	const navigate = useNavigate();
	return <button onClick={() => navigate(-1)}>Volver al detalle</button>;
}

function renderSearch(onSearch, strict = false, initialEntries) {
	get.mockImplementation(async (url) => {
		if (url.startsWith("/lodgings/search")) {
			if (onSearch) return onSearch();
			return {
				lodgings: [{ id: 3, name: "Palermo Soho" }],
				totalItems: 1,
				catalogItems: 38,
			};
		}
		if (url.startsWith("/lodgings/recommendations")) return { lodgings: [] };
		return [];
	});
	const routes = (
		<Routes>
			<Route path="/" element={<Home />} />
			<Route path="/lodgings/3" element={<Detail />} />
			<Route path="/login" element={<Login />} />
		</Routes>
	);
	customRender(strict ? <StrictMode>{routes}</StrictMode> : routes, {
		route,
		initialEntries,
	});
}

it("carries search dates to the detail and restores the visible filters on back", async () => {
	const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	const user = userEvent.setup();
	renderSearch();
	await user.click(await screen.findByText("Palermo Soho"));
	await user.click(
		screen.getByRole("button", { name: "Volver 2099-03-10 2099-03-13" }),
	);
	expect(await screen.findByRole("combobox", { name: "Ciudad" })).toHaveValue(
		"Buenos Aires",
	);
	expect(screen.getByRole("textbox", { name: "Check-in" })).toHaveValue(
		"10/03/2099",
	);
	expect(screen.getByRole("textbox", { name: "Check-out" })).toHaveValue(
		"13/03/2099",
	);
	expect(await screen.findByText("Palermo Soho")).toBeVisible();
	scroll.mockRestore();
});

it("restores the result focus and position after asynchronous back navigation", async () => {
	const user = userEvent.setup();
	let resolveReturn;
	let calls = 0;
	const result = {
		lodgings: [{ id: 3, name: "Palermo Soho" }],
		totalItems: 1,
		catalogItems: 38,
	};
	const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	renderSearch(() =>
		++calls === 1
			? result
			: new Promise((resolve) => {
					resolveReturn = resolve;
				}),
	);
	const card = await screen.findByRole("link", { name: /Palermo Soho/ });
	Object.defineProperty(window, "scrollY", { configurable: true, value: 420 });
	vi.spyOn(card, "getBoundingClientRect").mockReturnValue({ top: 300 });
	await user.click(card);
	await user.click(screen.getByRole("button", { name: /Volver/ }));
	await waitFor(() => expect(resolveReturn).toBeTypeOf("function"));
	// The card is back 20 px above its place on screen: 420 + 280 - 300.
	const rect = vi
		.spyOn(HTMLAnchorElement.prototype, "getBoundingClientRect")
		.mockReturnValue({ top: 280 });
	await act(async () => resolveReturn(result));
	await waitFor(() =>
		expect(screen.getByRole("link", { name: /Palermo Soho/ })).toHaveFocus(),
	);
	expect(scroll).toHaveBeenCalledWith(0, 400);
	rect.mockRestore();
	scroll.mockRestore();
});

it("does not restore focus after interaction while results load", async () => {
	const user = userEvent.setup();
	let resolveReturn;
	let calls = 0;
	const result = {
		lodgings: [{ id: 3, name: "Palermo Soho" }],
		totalItems: 1,
		catalogItems: 38,
	};
	renderSearch(() =>
		++calls === 1
			? result
			: new Promise((resolve) => {
					resolveReturn = resolve;
				}),
	);
	await user.click(await screen.findByRole("link", { name: /Palermo Soho/ }));
	await user.click(screen.getByRole("button", { name: /Volver/ }));
	await waitFor(() => expect(resolveReturn).toBeTypeOf("function"));
	const city = screen.getByRole("combobox", { name: "Ciudad" });
	await user.click(city);
	await act(async () => resolveReturn(result));
	expect(
		await screen.findByRole("link", { name: /Palermo Soho/ }),
	).not.toHaveFocus();
	expect(city).toHaveFocus();
});

it("does not restore when the selected card is missing on return", async () => {
	const user = userEvent.setup();
	const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	let calls = 0;
	renderSearch(() =>
		++calls === 1
			? { lodgings: [{ id: 3, name: "Palermo Soho" }], totalItems: 1 }
			: { lodgings: [{ id: 4, name: "Otro alojamiento" }], totalItems: 1 },
	);
	await user.click(await screen.findByRole("link", { name: /Palermo Soho/ }));
	await user.click(screen.getByRole("button", { name: /Volver/ }));
	const other = await screen.findByRole("link", { name: /Otro alojamiento/ });
	expect(other).not.toHaveFocus();
	expect(scroll).not.toHaveBeenCalled();
	scroll.mockRestore();
});

it("restores the exact entry in StrictMode after returning through detail", async () => {
	const user = userEvent.setup();
	const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	renderSearch(undefined, true);
	await user.click(await screen.findByRole("link", { name: /Palermo Soho/ }));
	await user.click(screen.getByRole("button", { name: "Login" }));
	await user.click(screen.getByRole("button", { name: "Volver al detalle" }));
	await user.click(screen.getByRole("button", { name: /Volver 2099/ }));
	expect(
		await screen.findByRole("link", { name: /Palermo Soho/ }),
	).toHaveFocus();
	expect(scroll).toHaveBeenCalledOnce();
	scroll.mockRestore();
});

it("ignores a different entry with the same search and direct visits", async () => {
	const user = userEvent.setup();
	const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	renderSearch();
	const initial = await screen.findByRole("link", { name: /Palermo Soho/ });
	expect(initial).not.toHaveFocus();
	expect(scroll).not.toHaveBeenCalled();
	await user.click(initial);
	await user.click(screen.getByRole("button", { name: "Otra búsqueda" }));
	expect(
		await screen.findByRole("link", { name: /Palermo Soho/ }),
	).not.toHaveFocus();
	expect(scroll).not.toHaveBeenCalled();
	scroll.mockRestore();
});

it("ignores a POP to a different entry with the same search", async () => {
	const user = userEvent.setup();
	const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
	renderSearch(undefined, false, [route, route]);
	await user.click(await screen.findByRole("link", { name: /Palermo Soho/ }));
	await user.click(screen.getByRole("button", { name: "Entrada anterior" }));
	expect(
		await screen.findByRole("link", { name: /Palermo Soho/ }),
	).not.toHaveFocus();
	expect(scroll).not.toHaveBeenCalled();
	scroll.mockRestore();
});

it.each(["success", "failure"])(
	"removes return interaction listeners after %s",
	async (outcome) => {
		const user = userEvent.setup();
		let settle;
		let calls = 0;
		const result = {
			lodgings: [{ id: 3, name: "Palermo Soho" }],
			totalItems: 1,
		};
		const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
		renderSearch(() =>
			++calls === 1
				? result
				: new Promise((resolve, reject) => {
						settle =
							outcome === "success"
								? () => resolve(result)
								: () => reject(new Error("failed"));
					}),
		);
		await user.click(await screen.findByRole("link", { name: /Palermo Soho/ }));
		const added = vi.spyOn(window, "addEventListener");
		const removed = vi.spyOn(window, "removeEventListener");
		await user.click(screen.getByRole("button", { name: /Volver/ }));
		await waitFor(() => expect(settle).toBeTypeOf("function"));
		const handlers = added.mock.calls.filter(
			([event, , capture]) => event === "wheel" && capture === true,
		);
		expect(handlers).toHaveLength(1);
		await act(async () => settle());
		if (outcome === "success")
			await screen.findByRole("link", { name: /Palermo Soho/ });
		else await screen.findByRole("alert");
		expect(removed).toHaveBeenCalledWith("wheel", handlers[0][1], true);
		added.mockRestore();
		removed.mockRestore();
		scroll.mockRestore();
	},
);

it("keeps all selected categories and resets pagination on a new city search", async () => {
	const user = userEvent.setup();
	renderSearch();
	const city = await screen.findByRole("combobox", { name: "Ciudad" });
	await user.clear(city);
	await user.type(city, "Salta");
	await user.click(screen.getByRole("button", { name: "Buscar" }));
	expect(await screen.findByText("Palermo Soho")).toBeVisible();
	expect(get).toHaveBeenCalledWith(
		`/lodgings/search?city=Salta&${dates}&categories=1&categories=2`,
	);
});
