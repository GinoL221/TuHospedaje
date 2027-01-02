import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Routes, Route, useLocation, useNavigate } from "react-router-dom";
import {
	customRender,
	screen,
	userEvent,
	makeAuthValue,
	waitFor,
} from "../../test/test-utils";
import ProductDetail from "./ProductDetail";
import { get } from "../../services/api";
import { getAvailability, getLodging } from "../../services/lodgingService";
import {
	getDateCellByLabelPart,
	selectDateByLabelPart,
} from "../../test/date-picker-utils";

vi.mock("../../services/api");
vi.mock("../../services/lodgingService");

function BookingSentinel() {
	return <div data-testid="booking-sentinel">booking page</div>;
}

function LodgingNavigation() {
	const navigate = useNavigate();
	return (
		<>
			<button type="button" onClick={() => navigate("/lodgings/2")}>
				Ver otro alojamiento
			</button>
			<button type="button" onClick={() => navigate("/lodgings/1")}>
				Volver al alojamiento
			</button>
		</>
	);
}

const lodgingFixture = {
	id: 1,
	name: "Cabaña del Lago",
	city: "Bariloche",
	country: "Argentina",
	description: "Una cabaña con vista al lago.",
	pricePerNight: 100,
	imageUrls: ["https://example.com/img.jpg"],
};

function mockGetDefaults({
	lodging = lodgingFixture,
	availability = {},
	ratings = {},
} = {}) {
	getLodging.mockResolvedValue(lodging);
	getAvailability.mockResolvedValue(availability);
	get.mockImplementation((endpoint) => {
		if (endpoint.startsWith("/ratings/lodging/")) {
			return Promise.resolve({ average: 0, count: 0, ratings: [], ...ratings });
		}
		return Promise.resolve(null);
	});
}

function deferred() {
	let resolve;
	let reject;
	const promise = new Promise((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

// Lets a test control each successive call to the availability endpoint
// independently (e.g. the initial dateless load vs. a later dated
// re-fetch triggered by selecting both check-in/check-out).
function mockGetSequenced({
	lodging = lodgingFixture,
	ratings = {},
	availabilityResponses = [{}],
} = {}) {
	getLodging.mockResolvedValue(lodging);
	let availabilityCallIndex = 0;
	getAvailability.mockImplementation(() => {
		const entry =
			availabilityResponses[
				Math.min(availabilityCallIndex, availabilityResponses.length - 1)
			];
		availabilityCallIndex += 1;
		return typeof entry === "function" ? entry() : Promise.resolve(entry);
	});
	get.mockImplementation((endpoint) => {
		if (endpoint.startsWith("/ratings/lodging/"))
			return Promise.resolve({ average: 0, count: 0, ratings: [], ...ratings });
		return Promise.resolve(null);
	});
}

function LoginSentinel() {
	const location = useLocation();
	return (
		<div data-testid="login-sentinel">
			login page, from: {location.state?.from?.pathname ?? "none"}
			{location.state?.lodgingName &&
				`, alojamiento: ${location.state.lodgingName}`}
			{location.state?.message && `, message: ${location.state.message}`}
		</div>
	);
}

function HomeSentinel() {
	return <div data-testid="home-sentinel">home page</div>;
}

function PreviousSentinel() {
	return <div data-testid="previous-sentinel">previous page</div>;
}

function renderProductDetail({
	authValue,
	initialEntries = ["/lodgings/1"],
} = {}) {
	return customRender(
		<Routes>
			<Route path="/" element={<HomeSentinel />} />
			<Route path="/previous" element={<PreviousSentinel />} />
			<Route
				path="/lodgings/:id"
				element={
					<>
						<LodgingNavigation />
						<ProductDetail />
					</>
				}
			/>
			<Route path="/booking/:id" element={<BookingSentinel />} />
			<Route path="/login" element={<LoginSentinel />} />
		</Routes>,
		{ authValue, initialEntries },
	);
}

describe("ProductDetail - rendering lodging detail", () => {
	it("identifies the nightly rate in Argentine pesos", async () => {
		mockGetDefaults();
		renderProductDetail();
		expect(await screen.findByText("ARS $100")).toBeInTheDocument();
	});

	it("shows a loading state before the lodging resolves, then renders the summary", async () => {
		mockGetDefaults();
		renderProductDetail();

		expect(screen.getByRole("status")).toHaveTextContent("Cargando...");

		expect(await screen.findByText("Cabaña del Lago")).toBeInTheDocument();
		expect(getLodging).toHaveBeenCalledWith("1");
		expect(screen.getByText("Bariloche, Argentina")).toBeInTheDocument();
		expect(
			screen.getByText("Una cabaña con vista al lago."),
		).toBeInTheDocument();
	});

	it("shows a lodging load error and retries the same lodging successfully", async () => {
		const retry = deferred();
		getLodging
			.mockRejectedValueOnce(new Error("down"))
			.mockReturnValueOnce(retry.promise);
		getAvailability.mockResolvedValue({});
		get.mockResolvedValue(null);
		const user = userEvent.setup();
		renderProductDetail();

		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("No pudimos cargar el alojamiento.");
		expect(screen.queryByText("Cargando...")).not.toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Reintentar" }));

		expect(screen.getByText("Cargando...")).toHaveAttribute("role", "status");
		retry.resolve(lodgingFixture);
		expect(await screen.findByText("Cabaña del Lago")).toBeInTheDocument();
		expect(getLodging).toHaveBeenNthCalledWith(1, "1");
		expect(getLodging).toHaveBeenNthCalledWith(2, "1");
	});

	it("styles the lodging load error with the page alert", async () => {
		const style = document.createElement("style");
		style.textContent = readFileSync(
			resolve(__dirname, "ProductDetail.css"),
			"utf8",
		);
		document.head.append(style);
		getLodging.mockRejectedValueOnce(new Error("down"));
		getAvailability.mockResolvedValue({});
		get.mockResolvedValue(null);
		renderProductDetail();

		const alert = await screen.findByRole("alert");
		const { display, padding } = window.getComputedStyle(alert);
		style.remove();

		expect({ display, padding }).toEqual({
			display: "grid",
			padding: "12px 16px",
		});
	});

	it("clears a lodging load error and reloads when the lodging id changes", async () => {
		const nextLodging = deferred();
		getLodging.mockImplementation((id) =>
			id === "1" ? Promise.reject(new Error("down")) : nextLodging.promise,
		);
		getAvailability.mockResolvedValue({});
		get.mockResolvedValue(null);
		const user = userEvent.setup();
		renderProductDetail();

		await screen.findByRole("alert");
		await user.click(
			screen.getByRole("button", { name: "Ver otro alojamiento" }),
		);

		expect(screen.getByText("Cargando...")).toHaveAttribute("role", "status");
		nextLodging.resolve({
			...lodgingFixture,
			id: 2,
			name: "Cabaña del Bosque",
		});
		expect(await screen.findByText("Cabaña del Bosque")).toBeInTheDocument();
		expect(
			screen.queryByText("No pudimos cargar el alojamiento."),
		).not.toBeInTheDocument();
		expect(getLodging).toHaveBeenLastCalledWith("2");
	});
});

describe("ProductDetail - lodging service integration", () => {
	it("loads the lodging and availability through lodgingService", async () => {
		getLodging.mockResolvedValue(lodgingFixture);
		getAvailability.mockResolvedValue({ available: true, occupiedRanges: [] });
		mockGetDefaults();
		renderProductDetail();

		await screen.findByText("Cabaña del Lago");

		expect(getLodging).toHaveBeenCalledWith("1");
		expect(getAvailability).toHaveBeenCalledWith("1", {
			checkIn: null,
			checkOut: null,
		});
	});
});

describe("ProductDetail - header navigation placement", () => {
	it("renders the back action after Share so it is the rightmost header control", async () => {
		mockGetDefaults();
		renderProductDetail();

		await screen.findByText("Cabaña del Lago");
		const header = screen.getByRole("heading", { name: "Cabaña del Lago" })
			.parentElement.parentElement;

		expect(
			Array.from(header.children).map(
				(child) => child.getAttribute("aria-label") || child.textContent,
			),
		).toEqual(["Cabaña del LagoBariloche, Argentina", "Compartir", "Volver"]);
		expect(
			screen.getByRole("main", { name: "Cabaña del Lago" }),
		).toHaveAttribute("aria-labelledby", "product-detail-title");
		expect(
			screen.getByRole("region", { name: "Reservar este alojamiento" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Volver" }).querySelector("svg"),
		).toHaveAttribute("aria-hidden", "true");
		const backButton = screen.getByRole("button", { name: "Volver" });
		expect(backButton).toHaveTextContent("Volver");
		expect(backButton).not.toHaveAttribute("aria-label");
	});

	it("navigates back when browser history has a previous entry", async () => {
		mockGetDefaults();
		const historyLength = Object.getOwnPropertyDescriptor(
			window.history,
			"length",
		);
		Object.defineProperty(window.history, "length", {
			configurable: true,
			value: 2,
		});
		const user = userEvent.setup();
		try {
			renderProductDetail({
				initialEntries: ["/previous", "/lodgings/1"],
			});

			await screen.findByText("Cabaña del Lago");
			await user.click(screen.getByRole("button", { name: "Volver" }));

			expect(
				await screen.findByTestId("previous-sentinel"),
			).toBeInTheDocument();
		} finally {
			if (historyLength) {
				Object.defineProperty(window.history, "length", historyLength);
			}
		}
	});

	it("falls back to home when landing directly with no prior history", async () => {
		mockGetDefaults();
		const historyLength = Object.getOwnPropertyDescriptor(
			window.history,
			"length",
		);
		Object.defineProperty(window.history, "length", {
			configurable: true,
			value: 1,
		});
		const user = userEvent.setup();
		try {
			renderProductDetail({ initialEntries: ["/lodgings/1"] });

			await screen.findByText("Cabaña del Lago");
			await user.click(screen.getByRole("button", { name: "Volver" }));

			expect(await screen.findByTestId("home-sentinel")).toBeInTheDocument();
		} finally {
			if (historyLength) {
				Object.defineProperty(window.history, "length", historyLength);
			}
		}
	});

	it("does not override the header controls' DOM order through Share CSS", () => {
		const css = readFileSync(
			resolve(process.cwd(), "src/pages/ProductDetail/ProductDetail.css"),
			"utf8",
		);

		const shareRule = css.match(/\.btn-share\s*{([^}]*)}/)?.[1] ?? "";
		expect(shareRule).not.toMatch(/\border\s*:/);
		expect(css.match(/\.btn-share\s*\{/g)).toHaveLength(1);
		expect(css).toMatch(/\.product-detail\s*\{[^}]*overflow-x:\s*hidden/);
		expect(css).toMatch(
			/\.product-detail \.product-datepicker-popper[^}]*width:\s*min\(640px, calc\(100vw - 32px\)\)/,
		);
		const mobileCalendarRules =
			css.split("@media (max-width: 768px) {")[1]?.split("@media")[0] ?? "";
		expect(mobileCalendarRules).toMatch(
			/\.react-datepicker\s*\{[^}]*flex-direction:\s*column/,
		);
		expect(mobileCalendarRules).toMatch(
			/\.react-datepicker__month-container\s*\{[^}]*width:\s*100%/,
		);
		expect(mobileCalendarRules).toMatch(/overflow-y:\s*auto/);
		expect(css).not.toMatch(
			/\.react-datepicker__month-container:nth-of-type\(2\)[^}]*display:\s*none/,
		);
		expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
	});
});

describe("ProductDetail - useAuth integration for the reserve CTA", () => {
	it("shows a login prompt instead of the reserve button for anonymous users", async () => {
		mockGetDefaults();
		renderProductDetail({ authValue: null });

		await screen.findByText("Cabaña del Lago");

		expect(
			screen.getByRole("link", { name: "Iniciá sesión para reservar" }),
		).toHaveAttribute("href", "/login");
		expect(
			screen.queryByRole("button", { name: "Reservar" }),
		).not.toBeInTheDocument();
	});

	it("preserves the current location as state.from on the login link, so login can redirect back here", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderProductDetail({ authValue: null, initialEntries: ["/lodgings/1"] });

		await screen.findByText("Cabaña del Lago");

		const loginLink = screen.getByRole("link", {
			name: "Iniciá sesión para reservar",
		});
		await user.click(loginLink);

		// Same pattern RequireAuth already uses: the login link must carry
		// state.from = current location, so LoginPage's
		// `location.state?.from?.pathname` resolves back here instead of
		// falling back to "/".
		expect(await screen.findByTestId("login-sentinel")).toHaveTextContent(
			"from: /lodgings/1",
		);
	});

	it("explains the mandatory login and registration path after selecting reserve", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderProductDetail({ authValue: null, initialEntries: ["/lodgings/1"] });

		await screen.findByText("Cabaña del Lago");
		await user.click(
			screen.getByRole("link", { name: "Iniciá sesión para reservar" }),
		);

		expect(await screen.findByTestId("login-sentinel")).toHaveTextContent(
			"message: Para reservar necesitás iniciar sesión. Si no tenés cuenta, registrate.",
		);
		expect(screen.getByTestId("login-sentinel")).toHaveTextContent(
			"alojamiento: Cabaña del Lago",
		);
	});

	it("disables the reserve button for a logged-in user until both dates are selected", async () => {
		mockGetDefaults();
		const authValue = makeAuthValue();
		renderProductDetail({ authValue });

		await screen.findByText("Cabaña del Lago");

		expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
	});
});

// These cases type two full dates with simulated timers; under the load of the
// whole suite they need more than the 5s default, and the per-case patch only
// moved the timeout to the next case in the block.
describe("ProductDetail - S17 typed dates", { timeout: 15000 }, () => {
	beforeEach(() => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		vi.setSystemTime(new Date(2026, 6, 15, 12));
	});
	afterEach(() => vi.useRealTimers());

	async function setup(occupiedRanges = []) {
		mockGetDefaults({ availability: { occupiedRanges } });
		const user = userEvent.setup({
			advanceTimers: vi.advanceTimersByTime,
		});
		renderProductDetail({ authValue: makeAuthValue() });
		await screen.findByText("Cabaña del Lago");
		await waitFor(() =>
			expect(screen.getByLabelText("Check-in")).toBeEnabled(),
		);
		return user;
	}

	async function typeDate(user, field, value, commit = "{Enter}") {
		const input = screen.getByLabelText(field);
		await user.clear(input);
		await user.type(input, value);
		expect(input).toHaveValue(value);
		expect(input).toHaveFocus();
		if (commit === "blur") await user.tab();
		else if (commit) await user.keyboard(commit);
	}

	it("shows concise date placeholders and opens both calendar months", async () => {
		const user = await setup();
		for (const label of ["Check-in", "Check-out"]) {
			expect(screen.getByLabelText(label)).toHaveAttribute(
				"placeholder",
				"dd/mm/aaaa",
			);
		}
		await user.click(screen.getByLabelText("Check-in"));
		expect(
			document.querySelectorAll(".react-datepicker__current-month"),
		).toHaveLength(2);
	});

	it("advances fake timers for typed date interactions", async () => {
		const advanceTimers = vi.spyOn(vi, "advanceTimersByTime");
		try {
			const user = await setup();
			await typeDate(user, "Check-in", "15/07/2026");
			expect(screen.getByLabelText("Check-in")).toHaveValue("15/07/2026");
			expect(screen.getByLabelText("Check-in")).not.toHaveAttribute(
				"aria-invalid",
				"true",
			);
			expect(advanceTimers).toHaveBeenCalledWith(0);
		} finally {
			advanceTimers.mockRestore();
		}
	});

	it.each(["typing", "calendar"])(
		"preserves an invalid opposite draft and blocks booking after valid %s checkout",
		async (method) => {
			const user = await setup();
			await typeDate(user, "Check-in", "15/07/2026");
			await typeDate(user, "Check-out", "20/07/2026");
			await waitFor(() =>
				expect(screen.getByRole("button", { name: "Reservar" })).toBeEnabled(),
			);
			const calls = getAvailability.mock.calls.length;
			await typeDate(user, "Check-in", "31/02/2026");
			expect(getAvailability).toHaveBeenCalledTimes(calls);
			if (method === "typing") await typeDate(user, "Check-out", "21/07/2026");
			else
				await selectDateByLabelPart(
					user,
					screen.getByLabelText("Check-out"),
					"July 21st, 2026",
				);
			await waitFor(() =>
				expect(screen.getByLabelText("Check-out")).toBeEnabled(),
			);
			expect(screen.getByLabelText("Check-out")).toHaveValue("21/07/2026");
			expect(screen.getByLabelText("Check-in")).toHaveValue("31/02/2026");
			expect(screen.getByLabelText("Check-in")).toHaveAttribute(
				"aria-invalid",
				"true",
			);
			expect(
				screen.getByText("Ingresá una fecha válida en formato dd/mm/aaaa."),
			).toHaveAttribute("role", "alert");
			expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
			expect(screen.queryByText(/Total estimado:/)).not.toBeInTheDocument();
			await user.click(screen.getByRole("button", { name: "Reservar" }));
			expect(screen.queryByTestId("booking-sentinel")).not.toBeInTheDocument();
		},
	);

	it("S18 opens one shared calendar without stealing typing focus and supports keyboard entry and Escape", async () => {
		const user = await setup();
		const input = screen.getByLabelText("Check-in");
		await user.click(input);
		expect(document.querySelectorAll(".react-datepicker")).toHaveLength(1);
		await user.type(input, "15/07/2026");
		expect(input).toHaveValue("15/07/2026");
		expect(input).toHaveFocus();
		expect(input).toHaveAttribute("aria-expanded", "true");
		await user.keyboard("{Enter}");
		await user.keyboard("{ArrowDown}");
		expect(document.activeElement).toHaveClass("react-datepicker__day");
		await user.keyboard("{Escape}");
		expect(document.querySelectorAll(".react-datepicker")).toHaveLength(0);
		expect(screen.getByLabelText("Check-out")).toHaveFocus();
		expect(
			screen.queryByRole("button", { name: /Abrir calendario/ }),
		).not.toBeInTheDocument();
	});

	it("closes the calendar after a typed checkout so Reservar is not covered", async () => {
		const user = await setup();
		await typeDate(user, "Check-in", "15/07/2026");
		await user.keyboard("{Escape}");
		expect(document.querySelector(".react-datepicker")).not.toBeInTheDocument();
		await typeDate(user, "Check-out", "20/07/2026");
		expect(document.querySelector(".react-datepicker")).not.toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Reservar" })).toBeEnabled();
	});

	it("accepts both typed endpoints on Enter and blur and books the displayed range", async () => {
		const user = await setup();
		await typeDate(user, "Check-in", "15/07/2026");
		expect(screen.getByLabelText("Check-in")).toHaveValue("15/07/2026");
		expect(screen.getByText("Elegí la salida")).toBeInTheDocument();
		await typeDate(user, "Check-out", "20/07/2026", "blur");
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Reservar" })).toBeEnabled(),
		);
		expect(screen.getByText("5 noches seleccionadas")).toBeInTheDocument();
		expect(screen.queryByText("Elegí la salida")).not.toBeInTheDocument();
		expect(screen.getByText(/Total estimado:/)).toHaveTextContent("5 noches");
		expect(screen.getByText(/Total estimado:/)).toHaveTextContent("$500");
		expect(getAvailability).toHaveBeenLastCalledWith(
			"1",
			expect.objectContaining({
				checkIn: new Date(2026, 6, 15),
				checkOut: new Date(2026, 6, 20),
			}),
		);
		await user.click(screen.getByRole("button", { name: "Reservar" }));
		expect(screen.getByTestId("booking-sentinel")).toBeInTheDocument();
	});

	it.each(["31/02/2026", "15/13/2026", "texto", "15/07/26"])(
		"rejects malformed or impossible typed date %s without availability requests",
		async (value) => {
			const user = await setup();
			const calls = getAvailability.mock.calls.length;
			await typeDate(user, "Check-in", value);
			expect(
				screen.getByText(
					/Ingresá una fecha válida|La fecha no está disponible/,
				),
			).toHaveTextContent("Ingresá una fecha válida en formato dd/mm/aaaa.");
			expect(screen.getByLabelText("Check-in")).toHaveValue(value);
			expect(screen.getByLabelText("Check-in")).toHaveAttribute(
				"aria-invalid",
				"true",
			);
			expect(screen.getByLabelText("Check-out")).toHaveValue("");
			expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
			expect(screen.queryByText(/Total estimado:/)).not.toBeInTheDocument();
			expect(getAvailability).toHaveBeenCalledTimes(calls);
		},
	);

	it.each(["14/07/2026", "17/07/2026"])(
		"rejects past or occupied typed arrival %s",
		async (value) => {
			const user = await setup([
				{ checkIn: "2026-07-17", checkOut: "2026-07-19" },
			]);
			const calls = getAvailability.mock.calls.length;
			await typeDate(user, "Check-in", value);
			expect(
				screen.getByText(
					/Ingresá una fecha válida|La fecha no está disponible/,
				),
			).toHaveTextContent(
				"La fecha no está disponible o no forma un rango válido.",
			);
			expect(screen.getByLabelText("Check-out")).toHaveValue("");
			expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
			expect(getAvailability).toHaveBeenCalledTimes(calls);
		},
	);

	it("accepts occupied check-in as a checkout boundary but rejects occupied nights and same-day departure", async () => {
		const user = await setup([
			{ checkIn: "2026-07-17", checkOut: "2026-07-19" },
		]);
		await typeDate(user, "Check-in", "15/07/2026");
		await typeDate(user, "Check-out", "17/07/2026");
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Reservar" })).toBeEnabled(),
		);
		expect(screen.getByText(/Total estimado:/)).toHaveTextContent("2 noches");
		const calls = getAvailability.mock.calls.length;
		for (const value of ["18/07/2026", "19/07/2026", "15/07/2026"]) {
			await typeDate(user, "Check-out", value);
			expect(
				screen.getByText(
					/Ingresá una fecha válida|La fecha no está disponible/,
				),
			).toHaveTextContent(
				"La fecha no está disponible o no forma un rango válido.",
			);
			expect(screen.getByLabelText("Check-in")).toHaveValue("15/07/2026");
			expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
			expect(getAvailability).toHaveBeenCalledTimes(calls);
		}
	});

	it("blocks uncommitted drafts, preserves a valid end and clears an invalid end on typed arrival changes", async () => {
		const user = await setup();
		await typeDate(user, "Check-in", "15/07/2026");
		await typeDate(user, "Check-out", "20/07/2026");
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Reservar" })).toBeEnabled(),
		);
		await typeDate(user, "Check-in", "16/07/2026", "");
		expect(screen.getByLabelText("Check-in")).toHaveValue("16/07/2026");
		expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
		await user.keyboard("{Enter}");
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Reservar" })).toBeEnabled(),
		);
		expect(screen.getByLabelText("Check-out")).toHaveValue("20/07/2026");
		expect(screen.getByText(/Total estimado:/)).toHaveTextContent("4 noches");
		await typeDate(user, "Check-in", "21/07/2026");
		expect(screen.getByLabelText("Check-out")).toHaveValue("");
		expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
		expect(screen.queryByText(/Total estimado:/)).not.toBeInTheDocument();
	});

	it("keeps the calendar usable after a typed error and resets text and errors with clear dates", async () => {
		const user = await setup();
		await typeDate(user, "Check-in", "31/02/2026");
		expect(
			screen.getByText(/Ingresá una fecha válida|La fecha no está disponible/),
		).toBeInTheDocument();
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 15th, 2026",
		);
		expect(screen.getByLabelText("Check-in")).toHaveValue("15/07/2026");
		expect(
			screen.queryByText(
				/Ingresá una fecha válida|La fecha no está disponible/,
			),
		).not.toBeInTheDocument();
		await typeDate(user, "Check-out", "texto");
		await user.click(screen.getByRole("button", { name: "Limpiar fechas" }));
		expect(screen.getByLabelText("Check-in")).toHaveValue("");
		expect(screen.getByLabelText("Check-out")).toHaveValue("");
		expect(
			screen.queryByText(
				/Ingresá una fecha válida|La fecha no está disponible/,
			),
		).not.toBeInTheDocument();
		expect(screen.getByText("Elegí la entrada")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
	});
});

describe("ProductDetail - navigation to booking", () => {
	beforeEach(() => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		vi.setSystemTime(new Date("2026-07-15"));
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("navigates to /booking/:id with checkIn/checkOut state once dates are selected", async () => {
		mockGetDefaults();
		const authValue = makeAuthValue();
		const user = userEvent.setup();
		renderProductDetail({ authValue });

		await screen.findByText("Cabaña del Lago");

		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 15th, 2026",
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-out"),
			"July 16th, 2026",
		);

		const reserveButton = screen.getByRole("button", { name: "Reservar" });
		expect(reserveButton).not.toBeDisabled();
		await user.click(reserveButton);

		expect(await screen.findByTestId("booking-sentinel")).toBeInTheDocument();
	});

	// NOTE: minCheckoutDate's date-arithmetic contract (day-after-checkIn,
	// month/year rollover, null/undefined fallback) is unit-tested
	// exhaustively in src/utils/dateRange.test.js. This test only checks the
	// thin page-specific wiring: that the check-out DatePicker's minDate prop
	// is actually connected to minCheckoutDate(checkIn), not duplicating the
	// date-math assertions already owned by dateRange.test.js.
	it("S16 edits a partial check-in directly across the next occupied period", async () => {
		mockGetDefaults({
			availability: {
				occupiedRanges: [{ checkIn: "2026-07-16", checkOut: "2026-07-18" }],
			},
		});
		const user = userEvent.setup();
		renderProductDetail({ authValue: makeAuthValue() });
		await screen.findByText("Cabaña del Lago");
		await waitFor(() =>
			expect(screen.getByLabelText("Check-in")).toBeEnabled(),
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 15th, 2026",
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 22nd, 2026",
		);
		expect(screen.getByLabelText("Check-in")).toHaveValue("22/07/2026");
		expect(screen.getByLabelText("Check-out")).toHaveValue("");
		expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
		expect(screen.queryByText(/Total estimado:/)).not.toBeInTheDocument();
	});

	it("S16 edits check-out without replacing an existing check-in", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderProductDetail({ authValue: makeAuthValue() });
		await screen.findByText("Cabaña del Lago");
		await screen.findByText("Todas las fechas están disponibles.");
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 15th, 2026",
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-out"),
			"July 20th, 2026",
		);
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Reservar" })).toBeEnabled(),
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-out"),
			"July 22nd, 2026",
		);
		expect(screen.getByLabelText("Check-in")).toHaveValue("15/07/2026");
		expect(screen.getByLabelText("Check-out")).toHaveValue("22/07/2026");
		expect(screen.getByText(/Total estimado:/)).toHaveTextContent("7 noches");
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Reservar" })).toBeEnabled(),
		);
	});

	it("S16 preserves a valid check-out when editing check-in earlier or later", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderProductDetail({ authValue: makeAuthValue() });
		await screen.findByText("Cabaña del Lago");
		await screen.findByText("Todas las fechas están disponibles.");
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 20th, 2026",
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-out"),
			"July 25th, 2026",
		);
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Reservar" })).toBeEnabled(),
		);
		for (const [day, value, nights] of [
			["July 18th, 2026", "18/07/2026", 7],
			["July 22nd, 2026", "22/07/2026", 3],
		]) {
			await selectDateByLabelPart(user, screen.getByLabelText("Check-in"), day);
			expect(screen.getByLabelText("Check-in")).toHaveValue(value);
			expect(screen.getByLabelText("Check-out")).toHaveValue("25/07/2026");
			expect(screen.getByText(/Total estimado:/)).toHaveTextContent(
				`${nights} noches`,
			);
			await waitFor(() =>
				expect(screen.getByRole("button", { name: "Reservar" })).toBeEnabled(),
			);
		}
	});

	it.each(["July 20th, 2026", "July 22nd, 2026"])(
		"S16 clears check-out when the new check-in is not before it: %s",
		async (day) => {
			mockGetDefaults();
			const user = userEvent.setup();
			renderProductDetail({ authValue: makeAuthValue() });
			await screen.findByText("Cabaña del Lago");
			await screen.findByText("Todas las fechas están disponibles.");
			await selectDateByLabelPart(
				user,
				screen.getByLabelText("Check-in"),
				"July 15th, 2026",
			);
			await selectDateByLabelPart(
				user,
				screen.getByLabelText("Check-out"),
				"July 20th, 2026",
			);
			await waitFor(() =>
				expect(screen.getByRole("button", { name: "Reservar" })).toBeEnabled(),
			);
			await selectDateByLabelPart(user, screen.getByLabelText("Check-in"), day);
			expect(screen.getByLabelText("Check-in")).toHaveValue(
				day.includes("20th") ? "20/07/2026" : "22/07/2026",
			);
			expect(screen.getByLabelText("Check-out")).toHaveValue("");
			expect(screen.queryByText(/Total estimado:/)).not.toBeInTheDocument();
			expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
		},
	);

	it("S16 clears a preserved check-out if the edited stay crosses occupied nights", async () => {
		mockGetDefaults({
			availability: {
				occupiedRanges: [{ checkIn: "2026-07-16", checkOut: "2026-07-18" }],
			},
		});
		const user = userEvent.setup();
		renderProductDetail({ authValue: makeAuthValue() });
		await screen.findByText("Cabaña del Lago");
		await waitFor(() =>
			expect(screen.getByLabelText("Check-in")).toBeEnabled(),
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 18th, 2026",
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-out"),
			"July 20th, 2026",
		);
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Reservar" })).toBeEnabled(),
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 15th, 2026",
		);
		expect(screen.getByLabelText("Check-in")).toHaveValue("15/07/2026");
		expect(screen.getByLabelText("Check-out")).toHaveValue("");
		expect(screen.queryByText(/Total estimado:/)).not.toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
	});

	it("S16 announces the endpoint being edited and advances after selecting check-in", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderProductDetail({ authValue: makeAuthValue() });
		await screen.findByText("Cabaña del Lago");
		await screen.findByText("Todas las fechas están disponibles.");
		expect(screen.getByText("Elegí la entrada")).toHaveAttribute(
			"aria-live",
			"polite",
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 15th, 2026",
		);
		expect(screen.getByText("Elegí la salida")).toBeInTheDocument();
		await user.click(screen.getByLabelText("Check-in"));
		expect(screen.getByText("Elegí la entrada")).toBeInTheDocument();
	});

	it("S16 clears both dates, total and booking eligibility and resets availability", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderProductDetail({ authValue: makeAuthValue() });
		await screen.findByText("Cabaña del Lago");
		await screen.findByText("Todas las fechas están disponibles.");
		expect(
			screen.getByRole("button", { name: "Limpiar fechas" }),
		).toBeDisabled();
		const initialAvailabilityRequest = getAvailability.mock.calls.at(-1);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 15th, 2026",
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-out"),
			"July 20th, 2026",
		);
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Reservar" })).toBeEnabled(),
		);
		await user.click(screen.getByRole("button", { name: "Limpiar fechas" }));
		expect(screen.getByLabelText("Check-in")).toHaveValue("");
		expect(screen.getByLabelText("Check-out")).toHaveValue("");
		expect(screen.queryByText(/Total estimado:/)).not.toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
		expect(
			screen.getByRole("button", { name: "Limpiar fechas" }),
		).toBeDisabled();
		expect(screen.getByText("Elegí la entrada")).toBeInTheDocument();
		await waitFor(() =>
			expect(getAvailability.mock.calls.at(-1)).toEqual(
				initialAvailabilityRequest,
			),
		);
	});

	it("pairs each date label with its input in a separate layout column", async () => {
		mockGetDefaults();
		renderProductDetail({ authValue: makeAuthValue() });

		await screen.findByText("Cabaña del Lago");
		const checkIn = screen.getByRole("combobox", { name: "Check-in" });
		const checkOut = screen.getByRole("combobox", { name: "Check-out" });

		expect(checkIn.parentElement).not.toBe(checkOut.parentElement);
		expect(checkIn.parentElement).toContainElement(
			screen.getByText("Check-in"),
		);
		expect(checkOut.parentElement).toContainElement(
			screen.getByText("Check-out"),
		);
		expect(checkIn).toHaveAccessibleName("Check-in");
		expect(checkOut).toHaveAccessibleName("Check-out");
	});

	it("shows a two-month shared range calendar when the guest opens check-in", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderProductDetail({ authValue: makeAuthValue() });

		await screen.findByText("Cabaña del Lago");
		await screen.findByText("Todas las fechas están disponibles.");
		await user.click(screen.getByLabelText("Check-in"));

		expect(
			document.querySelectorAll(
				".product-datepicker-popper .react-datepicker__month-container",
			),
		).toHaveLength(2);
	});

	it("blocks every checkout date whose stay would cross an occupied night", async () => {
		mockGetSequenced({
			availabilityResponses: [
				{
					available: false,
					occupiedRanges: [{ checkIn: "2026-07-16", checkOut: "2026-07-18" }],
				},
			],
		});
		const user = userEvent.setup();
		renderProductDetail({ authValue: makeAuthValue() });

		await screen.findByText("Cabaña del Lago");
		await waitFor(() =>
			expect(screen.getByLabelText("Check-in")).not.toBeDisabled(),
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 15th, 2026",
		);
		await user.click(screen.getByLabelText("Check-out"));

		expect(getDateCellByLabelPart("July 16th, 2026")).not.toHaveAttribute(
			"aria-disabled",
			"true",
		);
		const occupiedCheckout = getDateCellByLabelPart("July 17th, 2026");
		expect(occupiedCheckout).toHaveAttribute("aria-disabled", "true");
		expect(getDateCellByLabelPart("July 18th, 2026")).toHaveAttribute(
			"aria-disabled",
			"true",
		);
		await user.click(occupiedCheckout);
		expect(screen.getByLabelText("Check-out")).toHaveValue("");
		expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
	});

	it("allows checkout on the first occupied day because the stay is half-open", async () => {
		mockGetSequenced({
			availabilityResponses: [
				{
					available: false,
					occupiedRanges: [{ checkIn: "2026-07-16", checkOut: "2026-07-17" }],
				},
			],
		});
		const user = userEvent.setup();
		renderProductDetail({ authValue: makeAuthValue() });

		await screen.findByText("Cabaña del Lago");
		await waitFor(() =>
			expect(screen.getByLabelText("Check-in")).not.toBeDisabled(),
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 15th, 2026",
		);
		await user.click(screen.getByLabelText("Check-out"));

		const checkoutBoundary = getDateCellByLabelPart("July 16th, 2026");
		expect(checkoutBoundary).not.toHaveAttribute("aria-disabled", "true");
		await user.click(checkoutBoundary);

		expect(screen.getByLabelText("Check-out")).toHaveValue("16/07/2026");
		expect(screen.getByText("1 noche seleccionada")).toBeInTheDocument();
		expect(screen.getByText(/Total estimado:/)).toHaveTextContent("(1 noche)");
		expect(screen.getByRole("button", { name: "Reservar" })).toBeEnabled();
	});

	it("disables the same day as check-in in the check-out calendar, requiring at least one night", async () => {
		mockGetDefaults();
		const authValue = makeAuthValue();
		const user = userEvent.setup();
		renderProductDetail({ authValue });

		await screen.findByText("Cabaña del Lago");

		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 15th, 2026",
		);

		// Open the check-out calendar: the same day must now be disabled,
		// proving minDate={minCheckoutDate(checkIn)} is actually wired up
		// (a booking requires at least one night, so checkOut > checkIn).
		await user.click(screen.getByLabelText("Check-out"));
		const sameDayInCheckoutCalendar = getDateCellByLabelPart("July 15th, 2026");

		expect(sameDayInCheckoutCalendar).toHaveAttribute("aria-disabled", "true");
	});
});

describe("ProductDetail - availability state machine", () => {
	beforeEach(() => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		vi.setSystemTime(new Date("2026-07-15"));
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("shows an accessible loading status while availability resolves, then enables the date pickers", async () => {
		const pending = deferred();
		mockGetSequenced({ availabilityResponses: [() => pending.promise] });
		const authValue = makeAuthValue();
		renderProductDetail({ authValue });

		await screen.findByText("Cabaña del Lago");

		expect(screen.getByText("Comprobando disponibilidad...")).toHaveAttribute(
			"role",
			"status",
		);
		expect(screen.getByLabelText("Check-in")).toBeDisabled();
		expect(screen.getByLabelText("Check-out")).toBeDisabled();
		expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();

		pending.resolve({ available: true, occupiedRanges: [] });
		await screen.findByText("Todas las fechas están disponibles.");

		expect(screen.getByLabelText("Check-in")).not.toBeDisabled();
		expect(screen.getByLabelText("Check-out")).not.toBeDisabled();
	});

	it("shows a usable status with zero occupied ranges instead of an error or indefinite loading state", async () => {
		mockGetSequenced({
			availabilityResponses: [{ available: true, occupiedRanges: [] }],
		});
		renderProductDetail({ authValue: makeAuthValue() });

		await screen.findByText("Cabaña del Lago");

		expect(
			await screen.findByText("Todas las fechas están disponibles."),
		).toHaveAttribute("role", "status");
		expect(
			screen.getByText("Todas las fechas están disponibles."),
		).toHaveAttribute("id", "product-availability-status");
		expect(
			screen.getByRole("group", { name: "Fechas de la estadía" }),
		).toHaveAttribute("aria-describedby", "product-availability-status");
		for (const label of ["Check-in", "Check-out"]) {
			const input = screen.getByLabelText(label);
			expect(input).toBeRequired();
			expect(input).toHaveAttribute("aria-required", "true");
			expect(input).toHaveAttribute(
				"aria-describedby",
				"product-availability-status",
			);
		}
	});

	it("disables occupied dates in the check-in calendar and blocks their selection", async () => {
		mockGetSequenced({
			availabilityResponses: [
				{
					available: false,
					occupiedRanges: [{ checkIn: "2026-07-15", checkOut: "2026-07-16" }],
				},
			],
		});
		const user = userEvent.setup();
		renderProductDetail({ authValue: makeAuthValue() });

		await screen.findByText("Cabaña del Lago");
		await waitFor(() =>
			expect(screen.getByLabelText("Check-in")).not.toBeDisabled(),
		);

		await user.click(screen.getByLabelText("Check-in"));
		const occupiedCell = getDateCellByLabelPart("July 15th, 2026");

		expect(occupiedCell).toHaveAttribute("aria-disabled", "true");
	});

	it("shows an accessible error with Retry on initial failure and keeps controls disabled", async () => {
		mockGetSequenced({
			availabilityResponses: [() => Promise.reject(new Error("down"))],
		});
		renderProductDetail({ authValue: makeAuthValue() });

		await screen.findByText("Cabaña del Lago");

		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("No pudimos obtener la disponibilidad");
		expect(alert).toHaveAttribute("id", "product-availability-alert");
		expect(screen.getByLabelText("Check-in")).toHaveAttribute(
			"aria-describedby",
			"product-availability-alert",
		);
		expect(screen.getByLabelText("Check-in")).toBeDisabled();
		expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
	});

	it("clears the error and enables controls when the user retries successfully", async () => {
		mockGetSequenced({
			availabilityResponses: [
				() => Promise.reject(new Error("down")),
				{ available: true, occupiedRanges: [] },
			],
		});
		const user = userEvent.setup();
		renderProductDetail({ authValue: makeAuthValue() });

		await screen.findByText("Cabaña del Lago");
		await screen.findByRole("alert");

		await user.click(screen.getByRole("button", { name: "Reintentar" }));

		await screen.findByText("Todas las fechas están disponibles.");
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		expect(screen.getByLabelText("Check-in")).not.toBeDisabled();
	});

	it("keeps actionable failure feedback when the initial request and a retry both fail", async () => {
		mockGetSequenced({
			availabilityResponses: [
				() => Promise.reject(new Error("down")),
				() => Promise.reject(new Error("still down")),
			],
		});
		const user = userEvent.setup();
		renderProductDetail({ authValue: makeAuthValue() });

		await screen.findByText("Cabaña del Lago");
		await screen.findByRole("alert");

		await user.click(screen.getByRole("button", { name: "Reintentar" }));

		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("No pudimos obtener la disponibilidad");
		expect(
			screen.getByRole("button", { name: "Reintentar" }),
		).toBeInTheDocument();
	});

	it("marks a stale refresh as non-authoritative and keeps Reserve disabled after a ready state", async () => {
		mockGetSequenced({
			availabilityResponses: [
				{ available: true, occupiedRanges: [] },
				() => Promise.reject(new Error("refresh failed")),
			],
		});
		const user = userEvent.setup();
		renderProductDetail({ authValue: makeAuthValue() });

		await screen.findByText("Cabaña del Lago");
		await screen.findByText("Todas las fechas están disponibles.");

		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 15th, 2026",
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-out"),
			"July 16th, 2026",
		);

		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("No pudimos actualizar la disponibilidad");
		expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
	});

	it("clears an already-selected range and shows a conflict message once a refreshed response marks it occupied", async () => {
		mockGetSequenced({
			availabilityResponses: [
				{ available: true, occupiedRanges: [] },
				{
					available: false,
					occupiedRanges: [{ checkIn: "2026-07-15", checkOut: "2026-07-16" }],
				},
			],
		});
		const user = userEvent.setup();
		renderProductDetail({ authValue: makeAuthValue() });

		await screen.findByText("Cabaña del Lago");
		await screen.findByText("Todas las fechas están disponibles.");

		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 15th, 2026",
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-out"),
			"July 16th, 2026",
		);

		expect(
			await screen.findByText(
				"Las fechas seleccionadas ya no están disponibles. Elegí otro rango.",
			),
		).toHaveAttribute("role", "alert");
		expect(screen.getByLabelText("Check-in")).toHaveValue("");
		expect(screen.getByLabelText("Check-out")).toHaveValue("");
		expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
	});

	it("clears a selection conflict when navigation starts loading another lodging", async () => {
		let availabilityCallIndex = 0;
		getLodging.mockImplementation((id) =>
			Promise.resolve(
				id === "2"
					? { ...lodgingFixture, id: 2, name: "Cabaña del Bosque" }
					: lodgingFixture,
			),
		);
		getAvailability.mockImplementation(() => {
			const responses = [
				{ available: true, occupiedRanges: [] },
				{
					available: false,
					occupiedRanges: [{ checkIn: "2026-07-15", checkOut: "2026-07-16" }],
				},
			];
			return Promise.resolve(responses[Math.min(availabilityCallIndex++, 1)]);
		});
		get.mockImplementation((endpoint) =>
			endpoint.startsWith("/ratings/lodging/")
				? Promise.resolve({ average: 0, count: 0, ratings: [] })
				: Promise.resolve(null),
		);
		const user = userEvent.setup();
		renderProductDetail({ authValue: makeAuthValue() });

		await screen.findByText("Todas las fechas están disponibles.");
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 15th, 2026",
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-out"),
			"July 16th, 2026",
		);
		await screen.findByText(
			"Las fechas seleccionadas ya no están disponibles. Elegí otro rango.",
		);

		await user.click(
			screen.getByRole("button", { name: "Ver otro alojamiento" }),
		);

		await waitFor(() =>
			expect(
				screen.queryByText(
					"Las fechas seleccionadas ya no están disponibles. Elegí otro rango.",
				),
			).not.toBeInTheDocument(),
		);

		await user.click(
			screen.getByRole("button", { name: "Volver al alojamiento" }),
		);
		expect(
			screen.queryByText(
				"Las fechas seleccionadas ya no están disponibles. Elegí otro rango.",
			),
		).not.toBeInTheDocument();
	});

	it("clears a selection conflict after the user reselects a valid date range", async () => {
		mockGetSequenced({
			availabilityResponses: [
				{ available: true, occupiedRanges: [] },
				{
					available: false,
					occupiedRanges: [{ checkIn: "2026-07-15", checkOut: "2026-07-16" }],
				},
			],
		});
		const user = userEvent.setup();
		renderProductDetail({ authValue: makeAuthValue() });

		await screen.findByText("Todas las fechas están disponibles.");
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 15th, 2026",
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-out"),
			"July 16th, 2026",
		);
		await screen.findByText(
			"Las fechas seleccionadas ya no están disponibles. Elegí otro rango.",
		);

		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-in"),
			"July 17th, 2026",
		);
		await selectDateByLabelPart(
			user,
			screen.getByLabelText("Check-out"),
			"July 18th, 2026",
		);

		expect(
			screen.queryByText(
				"Las fechas seleccionadas ya no están disponibles. Elegí otro rango.",
			),
		).not.toBeInTheDocument();
	});
});

describe("ProductDetail - ShareModal", () => {
	it("opens ShareModal with the current lodging's data and the real page URL", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderProductDetail();

		await screen.findByText("Cabaña del Lago");

		expect(
			screen.queryByRole("heading", { name: "Compartir" }),
		).not.toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Compartir" }));

		expect(
			screen.getByRole("heading", { name: "Compartir" }),
		).toBeInTheDocument();
		// Not a hardcoded placeholder: proves the modal is wired to this lodging.
		expect(screen.getByText("Bariloche")).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Copiar enlace" }),
		).toBeInTheDocument();
	});

	it("closes ShareModal when its close button is clicked", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderProductDetail();

		await screen.findByText("Cabaña del Lago");

		await user.click(screen.getByRole("button", { name: "Compartir" }));
		expect(
			screen.getByRole("heading", { name: "Compartir" }),
		).toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Cerrar" }));
		expect(
			screen.queryByRole("heading", { name: "Compartir" }),
		).not.toBeInTheDocument();
	});
});

describe("ProductDetail - GalleryModal", () => {
	it("delegates the first-five preview and full gallery to LodgingGallery", async () => {
		const imageUrls = Array.from(
			{ length: 6 },
			(_, index) => `https://example.com/image-${index + 1}.jpg`,
		);
		mockGetDefaults({ lodging: { ...lodgingFixture, imageUrls } });
		const user = userEvent.setup();
		renderProductDetail();

		await screen.findByText("Cabaña del Lago");
		expect(
			screen.getAllByRole("img", { name: /Cabaña del Lago - \d/ }),
		).toHaveLength(5);
		await user.click(screen.getByRole("button", { name: "Ver más" }));
		expect(screen.getByText("1 / 6")).toBeInTheDocument();
	});

	it("opens GalleryModal showing the real image from the lodging's data", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderProductDetail();

		await screen.findByText("Cabaña del Lago");

		expect(
			screen.queryByRole("dialog", { name: "Galería de imágenes" }),
		).not.toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Abrir galería" }));

		const dialog = screen.getByRole("dialog", { name: "Galería de imágenes" });
		expect(dialog).toBeInTheDocument();
		expect(screen.getByRole("img", { name: "1 de 1" })).toHaveAttribute(
			"src",
			"https://example.com/img.jpg",
		);
	});

	it("navigates to the clicked thumbnail's real image when multiple images exist", async () => {
		const multiImageLodging = {
			...lodgingFixture,
			imageUrls: [
				"https://example.com/img.jpg",
				"https://example.com/img2.jpg",
			],
		};
		mockGetDefaults({ lodging: multiImageLodging });
		const user = userEvent.setup();
		renderProductDetail();

		await screen.findByText("Cabaña del Lago");

		await user.click(screen.getByRole("button", { name: "Ver imagen 2" }));

		expect(screen.getByRole("img", { name: "2 de 2" })).toHaveAttribute(
			"src",
			"https://example.com/img2.jpg",
		);
	});

	it("changes the main image with bounded arrows without opening the modal", async () => {
		const multiImageLodging = {
			...lodgingFixture,
			imageUrls: [
				"https://example.com/img.jpg",
				"https://example.com/img2.jpg",
			],
		};
		mockGetDefaults({ lodging: multiImageLodging });
		const user = userEvent.setup();
		renderProductDetail();

		await screen.findByText("Cabaña del Lago");
		const previous = screen.getByRole("button", { name: "Imagen anterior" });
		const next = screen.getByRole("button", { name: "Imagen siguiente" });

		expect(previous).toBeDisabled();
		expect(next).not.toBeDisabled();
		await user.click(next);

		expect(
			screen
				.getByRole("button", { name: "Abrir galería" })
				.querySelector("img"),
		).toHaveAttribute("src", "https://example.com/img2.jpg");
		expect(next).toBeDisabled();
		expect(previous).not.toBeDisabled();
		expect(
			screen.queryByRole("dialog", { name: "Galería de imágenes" }),
		).not.toBeInTheDocument();
	});

	it("centers the selected mobile thumbnail and disables motion when requested", async () => {
		const scrollIntoView = vi.fn();
		const originalScrollIntoView = Element.prototype.scrollIntoView;
		const originalMatchMedia = window.matchMedia;
		Element.prototype.scrollIntoView = scrollIntoView;
		window.matchMedia = vi.fn((query) => ({
			matches:
				query === "(max-width: 768px)" ||
				query === "(prefers-reduced-motion: reduce)",
		}));

		try {
			mockGetDefaults({
				lodging: {
					...lodgingFixture,
					imageUrls: [
						"https://example.com/img.jpg",
						"https://example.com/img2.jpg",
					],
				},
			});
			const user = userEvent.setup();
			renderProductDetail();

			await screen.findByText("Cabaña del Lago");
			await user.click(
				screen.getByRole("button", { name: "Imagen siguiente en galería" }),
			);

			expect(scrollIntoView).toHaveBeenLastCalledWith({
				inline: "center",
				block: "nearest",
				behavior: "auto",
			});
			expect(
				screen.getByRole("button", { name: "Ver imagen 2" }),
			).toHaveAttribute("aria-current", "true");
		} finally {
			Element.prototype.scrollIntoView = originalScrollIntoView;
			window.matchMedia = originalMatchMedia;
		}
	});
});

describe("ProductDetail - Features detail", () => {
	it("renders only existing images when the gallery has fewer than five", async () => {
		mockGetDefaults({
			lodging: {
				...lodgingFixture,
				imageUrls: [
					"https://example.com/one.jpg",
					"https://example.com/two.jpg",
					"https://example.com/three.jpg",
				],
			},
		});
		renderProductDetail();

		await screen.findByText("Cabaña del Lago");

		expect(
			screen.getAllByRole("img", { name: /Cabaña del Lago - \d/ }),
		).toHaveLength(3);
		expect(screen.getAllByRole("button", { name: /Ver imagen/ })).toHaveLength(
			2,
		);
	});

	it("renders up to four existing secondary images and opens every image from Ver más", async () => {
		const imageUrls = Array.from(
			{ length: 6 },
			(_, index) => `https://example.com/image-${index + 1}.jpg`,
		);
		mockGetDefaults({ lodging: { ...lodgingFixture, imageUrls } });
		const user = userEvent.setup();
		renderProductDetail();

		await screen.findByText("Cabaña del Lago");

		expect(
			screen.getAllByRole("img", { name: /Cabaña del Lago - \d/ }),
		).toHaveLength(5);
		expect(screen.getByRole("button", { name: "Ver más" })).toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Ver más" }));

		expect(
			screen.getByRole("dialog", { name: "Galería de imágenes" }),
		).toBeInTheDocument();
		expect(screen.getByText("1 / 6")).toBeInTheDocument();
	});

	it("renders the lodging's features by name and icon", async () => {
		mockGetDefaults({
			lodging: {
				...lodgingFixture,
				features: [
					{ id: 1, icon: "wifi", name: "WiFi" },
					{ id: 2, icon: "car", name: "Estacionamiento" },
				],
			},
		});
		renderProductDetail();

		await screen.findByText("Cabaña del Lago");

		expect(
			screen.getByRole("heading", { name: "¿Qué ofrece este lugar?" }),
		).toBeInTheDocument();
		expect(screen.getByText("WiFi")).toBeInTheDocument();
		expect(screen.getByText("Estacionamiento")).toBeInTheDocument();
		expect(
			screen.queryByRole("img", { name: "Ícono de WiFi" }),
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole("img", { name: "Ícono de Estacionamiento" }),
		).not.toBeInTheDocument();
		expect(
			document.querySelectorAll('.feature-item > span[aria-hidden="true"]'),
		).toHaveLength(2);
	});

	it("does not render the features section when the lodging has none", async () => {
		mockGetDefaults({ lodging: { ...lodgingFixture, features: [] } });
		renderProductDetail();

		await screen.findByText("Cabaña del Lago");

		expect(
			screen.queryByRole("heading", { name: "¿Qué ofrece este lugar?" }),
		).not.toBeInTheDocument();
	});
});

describe("ProductDetail - Policies detail", () => {
	it("renders the lodging's policies by name and description", async () => {
		mockGetDefaults({
			lodging: {
				...lodgingFixture,
				policies: [
					{
						id: 1,
						icon: "ban",
						name: "No fumar",
						description: "Prohibido fumar dentro del alojamiento.",
					},
				],
			},
		});
		renderProductDetail();

		await screen.findByText("Cabaña del Lago");

		expect(screen.getByText("Políticas")).toBeInTheDocument();
		expect(screen.getByText("No fumar")).toBeInTheDocument();
		expect(
			screen.getByText("Prohibido fumar dentro del alojamiento."),
		).toBeInTheDocument();
	});

	it("does not render the policies section when the lodging has none", async () => {
		mockGetDefaults({ lodging: { ...lodgingFixture, policies: [] } });
		renderProductDetail();

		await screen.findByText("Cabaña del Lago");

		expect(screen.queryByText("Políticas")).not.toBeInTheDocument();
	});

	it("underlines the policies block title to emphasize importance (US 26)", () => {
		const css = readFileSync(resolve(__dirname, "ProductDetail.css"), "utf8");
		const titleRule = css.match(/\.policies-title\s*\{([^}]*)\}/)?.[1];

		expect(titleRule).toBeDefined();
		expect(titleRule).toMatch(/border-bottom:\s*2px solid/);
		expect(titleRule).not.toMatch(/border-bottom:\s*none/);
	});
});

describe("ProductDetail - ReviewsSection integration", () => {
	it("renders the nested ReviewsSection with data fetched for this lodging", async () => {
		mockGetDefaults({ ratings: { average: 4.2, count: 5, ratings: [] } });
		renderProductDetail();

		await screen.findByText("Cabaña del Lago");

		await waitFor(() => expect(get).toHaveBeenCalledWith("/ratings/lodging/1"));
		expect(await screen.findByText("4.2")).toBeInTheDocument();
		expect(screen.getByText("(5 reseñas)")).toBeInTheDocument();
	});
});

describe("ProductDetail - date restoration from location state", () => {
	it("restores check-in and check-out dates from location.state after login/registration flow", async () => {
		mockGetDefaults();
		renderProductDetail({
			initialEntries: [
				{
					pathname: "/lodgings/1",
					state: {
						checkIn: "2026-10-15",
						checkOut: "2026-10-20",
					},
				},
			],
		});

		await screen.findByText("Cabaña del Lago");

		expect(screen.getByLabelText("Check-in")).toHaveValue("15/10/2026");
		expect(screen.getByLabelText("Check-out")).toHaveValue("20/10/2026");
	});

	it("reserves viewport height in .product-detail-state to prevent Footer CLS while loading", () => {
		const css = readFileSync(
			"src/pages/ProductDetail/ProductDetail.css",
			"utf8",
		);
		expect(css).toMatch(
			/\.product-detail-state\s*\{[^}]*min-height:\s*100dvh/s,
		);
	});
});
