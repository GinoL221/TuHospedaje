import { Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { customRender, screen, userEvent } from "../../test/test-utils";
import { get } from "../../services/api";
import Home from "./Home";

vi.mock("../../services/api", () => ({ get: vi.fn() }));

const dates = "checkIn=2099-03-10&checkOut=2099-03-13";
const route = `/?city=Buenos+Aires&${dates}&categories=1&categories=2&page=3`;

function Detail() {
	const { state } = useLocation();
	const navigate = useNavigate();
	return (
		<button onClick={() => navigate(-1)}>
			Volver {state?.checkIn} {state?.checkOut}
		</button>
	);
}

function renderSearch() {
	get.mockImplementation(async (url) => {
		if (url.startsWith("/lodgings/search"))
			return {
				lodgings: [{ id: 3, name: "Palermo Soho" }],
				totalItems: 1,
				catalogItems: 38,
			};
		if (url.startsWith("/lodgings/recommendations")) return { lodgings: [] };
		return [];
	});
	customRender(
		<Routes>
			<Route path="/" element={<Home />} />
			<Route path="/lodgings/3" element={<Detail />} />
		</Routes>,
		{ route },
	);
}

it("carries search dates to the detail and restores the visible filters on back", async () => {
	const user = userEvent.setup();
	renderSearch();
	await user.click(await screen.findByText("Palermo Soho"));
	await user.click(
		screen.getByRole("button", { name: "Volver 2099-03-10 2099-03-13" }),
	);
	expect(await screen.findByRole("combobox", { name: "Ciudad" })).toHaveValue(
		"Buenos Aires",
	);
	expect(screen.getByPlaceholderText("Check-in")).toHaveValue("10/03/2099");
	expect(screen.getByPlaceholderText("Check-out")).toHaveValue("13/03/2099");
	expect(await screen.findByText("Palermo Soho")).toBeVisible();
});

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
