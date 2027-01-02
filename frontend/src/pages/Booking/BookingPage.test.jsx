import { act } from "react";
import { Routes, Route } from "react-router-dom";
import { readFileSync } from "node:fs";
import {
	customRender,
	screen,
	userEvent,
	makeAuthValue,
	waitFor,
	fireEvent,
} from "../../test/test-utils";
import BookingPage from "./BookingPage";
import { forgetDemo } from "../../hooks/useDemo";
import { get } from "../../services/api";
import {
	createReservation as post,
	getMyReservations,
} from "../../services/reservationService";
import {
	getDateCellByLabelPart,
	selectDateByLabelPart,
} from "../../test/date-picker-utils";

vi.mock("../../services/api");
vi.mock("../../services/reservationService");

beforeEach(() => {
	getMyReservations.mockResolvedValue([]);
});

function ConfirmationSentinel() {
	return <div data-testid="confirmation-sentinel">confirmation page</div>;
}

const lodgingFixture = {
	id: 1,
	name: "Cabaña del Lago",
	city: "Bariloche",
	country: "Argentina",
	pricePerNight: 100,
	description: "Una cabaña con vista al lago.",
	imageUrls: ["https://example.com/img.jpg"],
	features: [{ id: 1, icon: "wifi", name: "WiFi" }],
};

function mockGetDefaults({
	lodging = lodgingFixture,
	myReservations = [],
	availability = { available: true, occupiedRanges: [] },
} = {}) {
	getMyReservations.mockResolvedValue(myReservations);
	get.mockImplementation((endpoint) => {
		if (endpoint === "/reservations/my") {
			return Promise.resolve(myReservations);
		}
		if (endpoint.startsWith(`/lodgings/${lodging?.id ?? 1}/availability`)) {
			return Promise.resolve(availability);
		}
		if (endpoint === `/lodgings/${lodging?.id ?? 1}`) {
			return Promise.resolve(lodging);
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
// independently (initial load, a dated re-load, and the submit-time
// preflight all hit the same endpoint).
function mockGetSequenced({
	lodging = lodgingFixture,
	myReservations = [],
	availabilityResponses = [{}],
} = {}) {
	getMyReservations.mockResolvedValue(myReservations);
	let availabilityCallIndex = 0;
	get.mockImplementation((endpoint) => {
		if (endpoint === "/reservations/my") {
			return Promise.resolve(myReservations);
		}
		if (endpoint.startsWith(`/lodgings/${lodging.id}/availability`)) {
			const entry =
				availabilityResponses[
					Math.min(availabilityCallIndex, availabilityResponses.length - 1)
				];
			availabilityCallIndex += 1;
			return typeof entry === "function" ? entry() : Promise.resolve(entry);
		}
		if (endpoint === `/lodgings/${lodging.id}`) return Promise.resolve(lodging);
		return Promise.resolve(null);
	});
}

function renderBookingPage({
	authValue,
	initialEntries = ["/booking/1"],
	route = "/booking/:lodgingId",
} = {}) {
	return customRender(
		<Routes>
			<Route path={route} element={<BookingPage />} />
			<Route path="/booking/confirmation" element={<ConfirmationSentinel />} />
		</Routes>,
		{ authValue, initialEntries },
	);
}

describe("BookingPage - loading and summary", () => {
	it.each([
		[450000, "ARS $450.000"],
		[0, "ARS $0"],
		[undefined, "Precio no disponible"],
	])("shows the nightly price %s as %s", async (pricePerNight, expected) => {
		mockGetDefaults({ lodging: { ...lodgingFixture, pricePerNight } });
		renderBookingPage();
		expect(await screen.findByText(expected)).toBeInTheDocument();
	});

	it("shows a loading state before the lodging resolves, then renders the summary", async () => {
		mockGetDefaults();
		renderBookingPage();

		expect(screen.getByText("Cargando...")).toBeInTheDocument();
		expect(screen.getByRole("status")).toHaveTextContent("Cargando...");
		expect(screen.getByRole("main")).toHaveAttribute("aria-busy", "true");

		expect(await screen.findByText("Cabaña del Lago")).toBeInTheDocument();
		expect(screen.getByText("Bariloche, Argentina")).toBeInTheDocument();
		expect(
			screen.getByText("Una cabaña con vista al lago."),
		).toBeInTheDocument();
	});

	it("renders the lodging's image and features in the summary", async () => {
		mockGetDefaults();
		renderBookingPage();

		await screen.findByText("Cabaña del Lago");

		const image = screen.getByRole("img", { name: "Cabaña del Lago - 1" });
		expect(image).toHaveAttribute("src", "https://example.com/img.jpg");

		expect(screen.getByText("WiFi")).toBeInTheDocument();
	});

	it("omits the image and features blocks when the lodging has none", async () => {
		mockGetDefaults({
			lodging: { ...lodgingFixture, imageUrls: [], features: [] },
		});
		renderBookingPage();

		await screen.findByText("Cabaña del Lago");

		expect(
			screen.queryByRole("img", { name: "Cabaña del Lago" }),
		).not.toBeInTheDocument();
		expect(screen.queryByText("WiFi")).not.toBeInTheDocument();
	});
});

describe("BookingPage - root lodging failure recovery", () => {
	it("renders an alert with a keyboard-operable retry after the root lodging request fails", async () => {
		get.mockImplementation((endpoint) => {
			if (endpoint === "/lodgings/1") return Promise.reject(new Error("down"));
			if (endpoint === "/reservations/my") return Promise.resolve([]);
			if (endpoint.startsWith("/lodgings/1/availability")) {
				return Promise.resolve({ available: true, occupiedRanges: [] });
			}
			return Promise.resolve(null);
		});
		const user = userEvent.setup();
		renderBookingPage();

		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("No se pudo cargar el alojamiento.");
		const retry = screen.getByRole("button", {
			name: "Reintentar alojamiento",
		});
		retry.focus();
		await user.keyboard("{Enter}");

		await waitFor(() => {
			expect(
				get.mock.calls.filter(([endpoint]) => endpoint === "/lodgings/1"),
			).toHaveLength(2);
		});
	});

	it("retries only the root lodging request and recovers without repeating reservations or availability", async () => {
		let lodgingAttempts = 0;
		get.mockImplementation((endpoint) => {
			if (endpoint === "/lodgings/1") {
				lodgingAttempts += 1;
				return lodgingAttempts === 1
					? Promise.reject(new Error("down"))
					: Promise.resolve(lodgingFixture);
			}
			if (endpoint === "/reservations/my") return Promise.resolve([]);
			if (endpoint.startsWith("/lodgings/1/availability")) {
				return Promise.resolve({ available: true, occupiedRanges: [] });
			}
			return Promise.resolve(null);
		});
		const user = userEvent.setup();
		renderBookingPage();

		await user.click(
			await screen.findByRole("button", { name: "Reintentar alojamiento" }),
		);
		expect(await screen.findByText("Cabaña del Lago")).toBeInTheDocument();
		expect(
			get.mock.calls.filter(([endpoint]) => endpoint === "/lodgings/1"),
		).toHaveLength(2);
		expect(getMyReservations).toHaveBeenCalledTimes(1);
		expect(
			get.mock.calls.filter(([endpoint]) =>
				endpoint.startsWith("/lodgings/1/availability"),
			),
		).toHaveLength(1);
		expect(post).not.toHaveBeenCalled();
	});

	it("restores focus to the newly rendered retry button when a retry fails again", async () => {
		get.mockImplementation((endpoint) => {
			if (endpoint === "/lodgings/1") return Promise.reject(new Error("down"));
			if (endpoint === "/reservations/my") return Promise.resolve([]);
			if (endpoint.startsWith("/lodgings/1/availability")) {
				return Promise.resolve({ available: true, occupiedRanges: [] });
			}
			return Promise.resolve(null);
		});
		const user = userEvent.setup();
		renderBookingPage();

		await user.click(
			await screen.findByRole("button", { name: "Reintentar alojamiento" }),
		);

		expect(
			await screen.findByRole("button", { name: "Reintentar alojamiento" }),
		).toHaveFocus();
	});
});

describe("BookingPage - public demo", () => {
	afterEach(forgetDemo);

	it("warns that other visitors see the phone and the notes", async () => {
		forgetDemo();
		mockGetDefaults();
		const defaults = get.getMockImplementation();
		get.mockImplementation((endpoint) =>
			endpoint === "/demo"
				? Promise.resolve({ enabled: true, guest: {}, admin: {} })
				: defaults(endpoint),
		);
		renderBookingPage();

		expect(await screen.findByText(/Usá datos inventados/)).toBeInTheDocument();
	});
});

describe("BookingPage - semantic form groups", () => {
	it("names the form groups and connects availability feedback to date fields", async () => {
		mockGetDefaults();
		renderBookingPage();

		await screen.findByText("Cabaña del Lago");
		await screen.findByText("Todas las fechas están disponibles.");

		expect(
			screen.getByRole("form", { name: "Datos de la reserva" }),
		).toHaveAttribute("aria-labelledby", "booking-form-title");
		expect(
			screen.getByRole("group", { name: "Tus datos" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("group", { name: "Detalles del huésped" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("group", { name: "Fechas de la estadía" }),
		).toHaveAttribute("aria-describedby", "booking-availability-message");
		expect(screen.getByLabelText("Check-in")).toHaveAttribute(
			"aria-describedby",
			"booking-availability-message",
		);
	});
});

describe("BookingPage - guest phone prefill", () => {
	it("shows a related non-error notice on failure and still permits validation and submission", async () => {
		mockGetDefaults();
		getMyReservations.mockRejectedValue(new Error("private server details"));
		post.mockResolvedValue({ id: 99 });
		const user = userEvent.setup();
		renderBookingPage({
			initialEntries: [
				{
					pathname: "/booking/1",
					state: { checkIn: "2026-07-01", checkOut: "2026-07-04" },
				},
			],
		});

		const notice = await screen.findByText(
			"No pudimos recuperar tu teléfono. Ingresalo para continuar.",
		);
		const phone = screen.getByLabelText("Teléfono");
		expect(phone).toHaveAccessibleDescription(notice.textContent);
		expect(phone).toHaveAttribute("aria-invalid", "false");
		expect(notice).not.toHaveAttribute("role", "alert");
		expect(
			screen.queryByText("private server details"),
		).not.toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Confirmar reserva" }),
		).toBeEnabled();
		await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));
		expect(screen.getByText("Ingresá un teléfono válido.")).toBeInTheDocument();
		expect(phone).toHaveAccessibleDescription(
			/No pudimos recuperar tu teléfono.*Ingresá un teléfono válido\./,
		);
		expect(post).not.toHaveBeenCalled();
		await user.type(phone, "123456");
		expect(screen.queryByText(notice.textContent)).not.toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));
		expect(post).toHaveBeenCalledWith(
			expect.objectContaining({ guestPhone: "123456" }),
		);
		expect(
			await screen.findByTestId("confirmation-sentinel"),
		).toBeInTheDocument();
	});

	it.each(["success", "failure"])(
		"ignores a late %s after manual input even if cleared",
		async (outcome) => {
			const pending = deferred();
			mockGetDefaults();
			getMyReservations.mockReturnValue(pending.promise);
			const user = userEvent.setup();
			renderBookingPage();
			const phone = await screen.findByLabelText("Teléfono");
			await user.type(phone, "123456");
			await user.clear(phone);
			await act(async () => {
				if (outcome === "success") pending.resolve([{ guestPhone: "999999" }]);
				else pending.reject(new Error("private server details"));
			});
			expect(phone).toHaveValue("");
			expect(
				screen.queryByText(
					"No pudimos recuperar tu teléfono. Ingresalo para continuar.",
				),
			).not.toBeInTheDocument();
			expect(
				screen.getByRole("button", { name: "Ocultar detalles del huésped" }),
			).toBeInTheDocument();
		},
	);

	it("does not apply an obsolete response after unmount", async () => {
		const pending = deferred();
		mockGetDefaults();
		getMyReservations
			.mockReturnValueOnce(pending.promise)
			.mockResolvedValueOnce([]);
		const first = renderBookingPage();
		await screen.findByLabelText("Teléfono");
		first.unmount();
		renderBookingPage();
		await screen.findByLabelText("Teléfono");
		await act(async () => pending.resolve([{ guestPhone: "999999" }]));
		expect(screen.getByLabelText("Teléfono")).toHaveValue("");
		expect(
			screen.queryByText(
				"No pudimos recuperar tu teléfono. Ingresalo para continuar.",
			),
		).not.toBeInTheDocument();
	});

	it("prefills guestPhone from the latest prior reservation", async () => {
		// API returns reservations ordered by checkIn DESC: most recent first
		mockGetDefaults({
			myReservations: [
				{ id: 2, guestPhone: "222222" }, // most recent (comes first in DESC list)
				{ id: 1, guestPhone: "111111" }, // older reservation
			],
		});
		renderBookingPage();

		await screen.findByText("Cabaña del Lago");

		await waitFor(() =>
			expect(
				screen.getByRole("button", {
					name: "Mostrar detalles del huésped",
				}),
			).toBeInTheDocument(),
		);
		await userEvent.setup().click(
			screen.getByRole("button", {
				name: "Mostrar detalles del huésped",
			}),
		);
		expect(screen.getByLabelText("Teléfono")).toHaveValue("222222");
	});

	it("leaves guestPhone empty when there are no prior reservations", async () => {
		mockGetDefaults({ myReservations: [] });
		renderBookingPage();

		await screen.findByText("Cabaña del Lago");

		const phoneInput = screen.getByLabelText("Teléfono");
		expect(phoneInput.value).toBe("");
		expect(
			screen.queryByText(
				"No pudimos recuperar tu teléfono. Ingresalo para continuar.",
			),
		).not.toBeInTheDocument();
	});
});

describe("BookingPage - total computed from nights x price", () => {
	it("formats the three-night total with Argentine grouping", async () => {
		mockGetDefaults({ lodging: { ...lodgingFixture, pricePerNight: 150000 } });
		renderBookingPage({
			initialEntries: [
				{
					pathname: "/booking/1",
					state: { checkIn: "2026-07-01", checkOut: "2026-07-04" },
				},
			],
		});
		expect(await screen.findByText("ARS $450.000")).toBeInTheDocument();
	});

	it("keeps the calculated total at zero for a missing nightly price", async () => {
		mockGetDefaults({
			lodging: { ...lodgingFixture, pricePerNight: undefined },
		});
		renderBookingPage({
			initialEntries: [
				{
					pathname: "/booking/1",
					state: { checkIn: "2026-07-01", checkOut: "2026-07-04" },
				},
			],
		});
		expect(await screen.findByText("ARS $0")).toBeInTheDocument();
	});
	it("computes and displays the total for a 3-night stay preloaded via location.state", async () => {
		mockGetDefaults();
		const authValue = makeAuthValue();
		renderBookingPage({
			authValue,
			initialEntries: [
				{
					pathname: "/booking/1",
					state: { checkIn: "2026-07-01", checkOut: "2026-07-04" },
				},
			],
		});

		await screen.findByText("Cabaña del Lago");

		expect(screen.getByText(/3 noches/)).toBeInTheDocument();
		expect(screen.getByText("ARS $300")).toBeInTheDocument();
	});

	it("uses the singular '1 noche' label for a 1-night stay", async () => {
		mockGetDefaults();
		const authValue = makeAuthValue();
		const { container } = renderBookingPage({
			authValue,
			initialEntries: [
				{
					pathname: "/booking/1",
					state: { checkIn: "2026-07-01", checkOut: "2026-07-02" },
				},
			],
		});

		await screen.findByText("Cabaña del Lago");

		const totalText = container.querySelector(".booking-total").textContent;
		expect(totalText).toMatch(/1 noche\b/);
		expect(totalText).not.toMatch(/1 noches/);
		expect(totalText).toContain("$100");
	});

	it("computes a total of $0 when the lodging has no pricePerNight", async () => {
		mockGetDefaults({ lodging: { ...lodgingFixture, pricePerNight: 0 } });
		const authValue = makeAuthValue();
		const { container } = renderBookingPage({
			authValue,
			initialEntries: [
				{
					pathname: "/booking/1",
					state: { checkIn: "2026-07-01", checkOut: "2026-07-04" },
				},
			],
		});

		await screen.findByText("Cabaña del Lago");

		const totalText = container.querySelector(".booking-total").textContent;
		expect(totalText).toMatch(/3 noches/);
		expect(totalText).toContain("$0");
	});
});

// NOTE: This describe block only verifies the submit button's disabled state
// based on whether checkIn/checkOut are present. It does NOT cover the actual
// occupied-dates filtering logic (isDateOccupied / the filterDate prop passed
// to react-datepicker). Testing that would require interacting with the
// react-datepicker calendar widget directly, which is a known coverage gap.
describe("BookingPage - submit button enablement", () => {
	it("disables the submit button until both dates are selected", async () => {
		mockGetDefaults({
			availability: {
				occupiedRanges: [{ checkIn: "2026-07-10", checkOut: "2026-07-15" }],
			},
		});
		renderBookingPage();

		await screen.findByText("Cabaña del Lago");

		expect(
			screen.getByRole("button", { name: "Confirmar reserva" }),
		).toBeDisabled();
	});

	it("enables the submit button once both dates are preloaded via location.state", async () => {
		mockGetDefaults();
		renderBookingPage({
			initialEntries: [
				{
					pathname: "/booking/1",
					state: { checkIn: "2026-07-01", checkOut: "2026-07-04" },
				},
			],
		});

		await screen.findByText("Cabaña del Lago");

		expect(
			screen.getByRole("button", { name: "Confirmar reserva" }),
		).not.toBeDisabled();
	});
});

describe("BookingPage - submit without dates", () => {
	it("shows an inline error and does not call post when dates are missing", async () => {
		mockGetDefaults();
		const { container } = renderBookingPage();

		await screen.findByText("Cabaña del Lago");

		// The submit button is disabled with no dates selected, so we dispatch the
		// form's submit event directly to exercise the handleSubmit guard clause
		// (the same code path the spec requires us to characterize).
		fireEvent.change(screen.getByLabelText("Teléfono"), {
			target: { value: "123456" },
		});
		fireEvent.submit(container.querySelector("form.booking-form"));

		expect(
			await screen.findByText("Seleccioná un rango de fechas."),
		).toBeInTheDocument();
		expect(
			screen.getByRole("form", { name: "Datos de la reserva" }),
		).toHaveAttribute("aria-describedby", "booking-form-error");
		expect(
			screen.getByRole("group", { name: "Fechas de la estadía" }),
		).toHaveAttribute(
			"aria-describedby",
			"booking-availability-message booking-form-error",
		);
		expect(post).not.toHaveBeenCalled();
	});
});

describe("BookingPage - successful reservation", () => {
	it("includes non-empty optional notes in the reservation request", async () => {
		mockGetDefaults();
		post.mockResolvedValue({ id: 99 });
		const authValue = makeAuthValue();
		const user = userEvent.setup();
		renderBookingPage({
			authValue,
			initialEntries: [
				{
					pathname: "/booking/1",
					state: { checkIn: "2026-07-01", checkOut: "2026-07-04" },
				},
			],
		});

		await screen.findByText("Cabaña del Lago");
		await user.type(screen.getByLabelText("Teléfono"), "123456");
		await user.type(
			screen.getByLabelText("Notas"),
			"Llegamos después de las 22",
		);
		await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));

		expect(post).toHaveBeenCalledWith(
			expect.objectContaining({
				notes: "Llegamos después de las 22",
			}),
		);
	});

	it("omits blank optional notes from the reservation request", async () => {
		mockGetDefaults();
		post.mockResolvedValue({ id: 99 });
		const user = userEvent.setup();
		renderBookingPage({
			initialEntries: [
				{
					pathname: "/booking/1",
					state: { checkIn: "2026-07-01", checkOut: "2026-07-04" },
				},
			],
		});

		await screen.findByText("Cabaña del Lago");
		await user.type(screen.getByLabelText("Teléfono"), "123456");
		await user.type(screen.getByLabelText("Notas"), "   ");
		await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));

		expect(post).toHaveBeenCalledWith(
			expect.not.objectContaining({
				notes: expect.anything(),
			}),
		);
	});

	it("navigates to /booking/confirmation with reservation and lodging state", async () => {
		mockGetDefaults();
		const reservationFixture = {
			id: 99,
			checkIn: "2026-07-01",
			checkOut: "2026-07-04",
		};
		post.mockResolvedValue(reservationFixture);
		const user = userEvent.setup();
		const authValue = makeAuthValue();
		renderBookingPage({
			authValue,
			initialEntries: [
				{
					pathname: "/booking/1",
					state: { checkIn: "2026-07-01", checkOut: "2026-07-04" },
				},
			],
		});

		await screen.findByText("Cabaña del Lago");

		const phoneInput = screen.getByLabelText("Teléfono");
		await user.type(phoneInput, "123456");
		await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));

		const reservationPayload = post.mock.calls[0][0];
		expect(reservationPayload).toEqual({
			lodgingId: 1,
			checkIn: "2026-07-01",
			checkOut: "2026-07-04",
			guestPhone: "123456",
		});
		expect(reservationPayload).not.toHaveProperty("guestName");
		expect(reservationPayload).not.toHaveProperty("guestEmail");
		expect(
			await screen.findByTestId("confirmation-sentinel"),
		).toBeInTheDocument();
	});
});

describe("BookingPage - reservation submit error", () => {
	it("renders the server error message and stops loading on a failed reservation", async () => {
		mockGetDefaults();
		post.mockRejectedValue(
			new Error("Las fechas seleccionadas ya no están disponibles."),
		);
		const { container } = renderBookingPage({
			initialEntries: [
				{
					pathname: "/booking/1",
					state: { checkIn: "2026-07-01", checkOut: "2026-07-04" },
				},
			],
		});

		await screen.findByText("Cabaña del Lago");

		fireEvent.change(screen.getByLabelText("Teléfono"), {
			target: { value: "123456" },
		});
		fireEvent.submit(container.querySelector("form.booking-form"));

		expect(
			await screen.findByText(
				"Las fechas seleccionadas ya no están disponibles.",
			),
		).toBeInTheDocument();
		expect(
			screen.getByRole("form", { name: "Datos de la reserva" }),
		).toHaveAttribute("aria-describedby", "booking-form-error");
		expect(
			screen.getByRole("button", { name: "Confirmar reserva" }),
		).not.toBeDisabled();
	});
});

// NOTE: minCheckoutDate's date-arithmetic contract (day-after-checkIn,
// month/year rollover, null/undefined fallback) is unit-tested exhaustively
// in src/utils/dateRange.test.js. The test below only checks the thin
// page-specific wiring: that the check-out DatePicker's minDate prop is
// actually connected to minCheckoutDate(checkIn), not duplicating the
// date-math assertions already owned by dateRange.test.js.
describe("BookingPage - check-out calendar minimum date", () => {
	beforeEach(() => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		vi.setSystemTime(new Date("2026-07-15"));
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("disables the same day as check-in in the check-out calendar, requiring at least one night", async () => {
		mockGetDefaults();
		const authValue = makeAuthValue();
		const user = userEvent.setup();
		renderBookingPage({ authValue });

		await screen.findByText("Cabaña del Lago");
		await waitFor(() =>
			expect(screen.getByLabelText("Check-in")).not.toBeDisabled(),
		);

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

// Covers isDateOccupied / the filterDate prop wired into both DatePickers:
// dates that overlap an existing reservation must be blocked, using the same
// [checkIn, checkOut) exclusive-end semantics as the backend
// (LodgingServiceImpl.checkAvailability). There was previously zero test
// coverage of this filtering behavior.
describe("BookingPage - occupied date filtering", () => {
	const originalTimezone = process.env.TZ;

	beforeEach(() => {
		process.env.TZ = "America/Argentina/Buenos_Aires";
		vi.useFakeTimers({ shouldAdvanceTime: true });
		// Use a midday local time, not UTC midnight: "2026-07-01" parses as UTC
		// midnight, which in a UTC-3 timezone is "2026-06-30T21:00" local time,
		// shifting the DatePicker's default-open month to June and breaking
		// any assertion on July dates.
		vi.setSystemTime(new Date("2026-07-01T12:00:00"));
	});

	afterEach(() => {
		vi.useRealTimers();
		if (originalTimezone === undefined) {
			delete process.env.TZ;
		} else {
			process.env.TZ = originalTimezone;
		}
	});

	it("interprets date-only occupied ranges correctly in Argentina time", async () => {
		// A date-only API string parses as the previous local day when treated as
		// UTC midnight in Argentina (UTC-3). The calendar must retain the API day.
		expect(new Date("2026-07-20").getDate()).toBe(19);
		mockGetDefaults({
			availability: {
				occupiedRanges: [{ checkIn: "2026-07-20", checkOut: "2026-07-23" }],
			},
		});
		const user = userEvent.setup();
		renderBookingPage({ authValue: makeAuthValue() });

		await screen.findByText("Cabaña del Lago");
		await waitFor(() =>
			expect(screen.getByLabelText("Check-in")).not.toBeDisabled(),
		);

		await user.click(screen.getByLabelText("Check-in"));

		for (const label of [
			"July 20th, 2026",
			"July 21st, 2026",
			"July 22nd, 2026",
		]) {
			expect(getDateCellByLabelPart(label)).toHaveAttribute(
				"aria-disabled",
				"true",
			);
		}
		expect(getDateCellByLabelPart("July 23rd, 2026")).toHaveAttribute(
			"aria-disabled",
			"false",
		);
	});

	it("blocks dates inside an existing reservation while leaving its checkout day and outside dates selectable", async () => {
		// Existing reservation occupies July 20-22 (checkOut 23 is exclusive,
		// i.e. the 3-night stay is [2026-07-20, 2026-07-23)).
		mockGetDefaults({
			availability: {
				occupiedRanges: [{ checkIn: "2026-07-20", checkOut: "2026-07-23" }],
			},
		});
		const authValue = makeAuthValue();
		const user = userEvent.setup();
		renderBookingPage({ authValue });

		await screen.findByText("Cabaña del Lago");
		await waitFor(() =>
			expect(screen.getByLabelText("Check-in")).not.toBeDisabled(),
		);

		const checkInInput = screen.getByLabelText("Check-in");
		await user.click(checkInInput);

		const july20 = getDateCellByLabelPart("July 20th, 2026");
		const july21 = getDateCellByLabelPart("July 21st, 2026");
		const july22 = getDateCellByLabelPart("July 22nd, 2026");
		const july23 = getDateCellByLabelPart("July 23rd, 2026");
		const july25 = getDateCellByLabelPart("July 25th, 2026");

		// Strictly inside the occupied range: blocked.
		expect(july20).toHaveAttribute("aria-disabled", "true");
		expect(july21).toHaveAttribute("aria-disabled", "true");
		expect(july22).toHaveAttribute("aria-disabled", "true");

		// The reservation's checkout day is the exclusive upper bound, so it
		// must remain selectable (this is what makes same-day turnover work).
		expect(july23).toHaveAttribute("aria-disabled", "false");

		// A date outside the occupied range entirely is also selectable.
		expect(july25).toHaveAttribute("aria-disabled", "false");
	});

	it("allows checkout on an occupied start date when the stay ends at that boundary", async () => {
		mockGetDefaults({
			availability: {
				available: true,
				occupiedRanges: [{ checkIn: "2026-07-20", checkOut: "2026-07-23" }],
			},
		});
		const user = userEvent.setup();
		renderBookingPage({ authValue: makeAuthValue() });

		await screen.findByText("Cabaña del Lago");
		await waitFor(() =>
			expect(screen.getByLabelText("Check-in")).not.toBeDisabled(),
		);

		await user.click(screen.getByLabelText("Check-in"));
		await user.click(getDateCellByLabelPart("July 17th, 2026"));

		const checkOutInput = screen.getByLabelText("Check-out");
		await user.click(checkOutInput);
		const july20 = getDateCellByLabelPart("July 20th, 2026");
		const july21 = getDateCellByLabelPart("July 21st, 2026");
		const july24 = getDateCellByLabelPart("July 24th, 2026");

		// Checkout on the next reservation's start date is an exclusive boundary.
		expect(july20).toHaveAttribute("aria-disabled", "false");
		// A checkout inside or after crossing that occupied stay still overlaps.
		expect(july21).toHaveAttribute("aria-disabled", "true");
		expect(july24).toHaveAttribute("aria-disabled", "true");

		await user.click(july20);
		expect(checkOutInput).toHaveValue("20/07/2026");
	});
});

describe("BookingPage - availability preflight and conflict recovery", () => {
	const preloadedDatesEntry = {
		pathname: "/booking/1",
		state: { checkIn: "2026-07-01", checkOut: "2026-07-04" },
	};

	it("keeps the submit button disabled while preloaded dates await the current availability load", async () => {
		const pending = deferred();
		mockGetSequenced({ availabilityResponses: [() => pending.promise] });
		renderBookingPage({
			authValue: makeAuthValue(),
			initialEntries: [preloadedDatesEntry],
		});

		await screen.findByText("Cabaña del Lago");

		expect(screen.getByRole("status")).toHaveTextContent(
			"Comprobando disponibilidad",
		);
		expect(
			screen.getByRole("button", { name: "Confirmar reserva" }),
		).toBeDisabled();

		pending.resolve({ available: true, occupiedRanges: [] });

		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: "Confirmar reserva" }),
			).not.toBeDisabled(),
		);
	});

	it("blocks a direct form submit and shows an inline message until availability reports ready, without calling post", async () => {
		const pending = deferred();
		mockGetSequenced({ availabilityResponses: [() => pending.promise] });
		const { container } = renderBookingPage({
			authValue: makeAuthValue(),
			initialEntries: [preloadedDatesEntry],
		});

		await screen.findByText("Cabaña del Lago");

		fireEvent.change(screen.getByLabelText("Teléfono"), {
			target: { value: "123456" },
		});
		fireEvent.submit(container.querySelector("form.booking-form"));

		expect(
			await screen.findByText(
				"Estamos verificando la disponibilidad. Probá de nuevo en un instante.",
			),
		).toBeInTheDocument();
		expect(post).not.toHaveBeenCalled();

		pending.resolve({ available: true, occupiedRanges: [] });
	});

	it("runs a successful range preflight before creating the reservation", async () => {
		mockGetSequenced({
			availabilityResponses: [
				{ available: true, occupiedRanges: [] },
				{ available: true, occupiedRanges: [] },
			],
		});
		const reservationFixture = {
			id: 99,
			checkIn: "2026-07-01",
			checkOut: "2026-07-04",
		};
		post.mockResolvedValue(reservationFixture);
		const authValue = makeAuthValue();
		const user = userEvent.setup();
		renderBookingPage({
			authValue,
			initialEntries: [preloadedDatesEntry],
		});

		await screen.findByText("Cabaña del Lago");
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: "Confirmar reserva" }),
			).not.toBeDisabled(),
		);

		await user.type(screen.getByLabelText("Teléfono"), "123456");
		await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));

		const reservationPayload = post.mock.calls[0][0];
		expect(reservationPayload).toEqual({
			lodgingId: 1,
			checkIn: "2026-07-01",
			checkOut: "2026-07-04",
			guestPhone: "123456",
		});
		expect(reservationPayload).not.toHaveProperty("guestName");
		expect(reservationPayload).not.toHaveProperty("guestEmail");
		expect(
			await screen.findByTestId("confirmation-sentinel"),
		).toBeInTheDocument();
	});

	it("shows an inline conflict message and never calls post when the preflight finds the range unavailable", async () => {
		mockGetSequenced({
			availabilityResponses: [
				{ available: true, occupiedRanges: [] },
				{
					available: false,
					occupiedRanges: [{ checkIn: "2026-07-01", checkOut: "2026-07-04" }],
				},
			],
		});
		const authValue = makeAuthValue();
		const user = userEvent.setup();
		renderBookingPage({
			authValue,
			initialEntries: [preloadedDatesEntry],
		});

		await screen.findByText("Cabaña del Lago");
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: "Confirmar reserva" }),
			).not.toBeDisabled(),
		);

		await user.type(screen.getByLabelText("Teléfono"), "123456");
		await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));

		expect(
			await screen.findByText(
				"Las fechas seleccionadas ya no están disponibles. Elegí otro rango.",
			),
		).toHaveAttribute("role", "alert");
		expect(post).not.toHaveBeenCalled();
		expect(
			screen.queryByTestId("confirmation-sentinel"),
		).not.toBeInTheDocument();
	});

	it("keeps the backend overlap rejection as final authority, shows an inline conflict, and refreshes availability for recovery", async () => {
		mockGetSequenced({
			availabilityResponses: [
				{ available: true, occupiedRanges: [] },
				{ available: true, occupiedRanges: [] },
				{
					available: false,
					occupiedRanges: [{ checkIn: "2026-07-01", checkOut: "2026-07-04" }],
				},
			],
		});
		post.mockRejectedValue(
			new Error("Las fechas seleccionadas ya no están disponibles."),
		);
		const authValue = makeAuthValue();
		const user = userEvent.setup();
		renderBookingPage({
			authValue,
			initialEntries: [preloadedDatesEntry],
		});

		await screen.findByText("Cabaña del Lago");
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: "Confirmar reserva" }),
			).not.toBeDisabled(),
		);

		await user.type(screen.getByLabelText("Teléfono"), "123456");
		await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));

		expect(
			await screen.findByText(
				"Las fechas seleccionadas ya no están disponibles.",
			),
		).toHaveAttribute("role", "alert");
		expect(post).toHaveBeenCalledTimes(1);
		expect(
			screen.queryByTestId("confirmation-sentinel"),
		).not.toBeInTheDocument();

		// Recovery refresh: a third availability call (beyond the initial load
		// and the pre-post preflight) proves the hook re-fetched current
		// occupied ranges after the backend rejected the booking.
		await waitFor(() =>
			expect(
				get.mock.calls.filter((call) =>
					call[0].startsWith("/lodgings/1/availability"),
				).length,
			).toBe(3),
		);
	});

	it("shows an accessible error with Retry when the initial availability load fails, and clears it on a successful retry", async () => {
		mockGetSequenced({
			availabilityResponses: [
				() => Promise.reject(new Error("down")),
				{ available: true, occupiedRanges: [] },
			],
		});
		const user = userEvent.setup();
		renderBookingPage({
			authValue: makeAuthValue(),
			initialEntries: [preloadedDatesEntry],
		});

		await screen.findByText("Cabaña del Lago");

		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("No pudimos obtener la disponibilidad");
		expect(
			screen.getByRole("button", { name: "Confirmar reserva" }),
		).toBeDisabled();
		expect(screen.getByLabelText("Check-in")).not.toBeDisabled();
		expect(screen.getByLabelText("Check-out")).not.toBeDisabled();

		await user.click(screen.getByRole("button", { name: "Reintentar" }));

		await screen.findByText("Todas las fechas están disponibles.");
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Confirmar reserva" }),
		).not.toBeDisabled();
	});

	it("keeps date inputs editable after a stale refresh while submission remains blocked", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		vi.setSystemTime(new Date("2026-07-01T12:00:00"));
		try {
			mockGetSequenced({
				availabilityResponses: [
					{ available: true, occupiedRanges: [] },
					() => Promise.reject(new Error("down")),
				],
			});
			const user = userEvent.setup();
			renderBookingPage({
				authValue: makeAuthValue(),
				initialEntries: [preloadedDatesEntry],
			});

			await screen.findByText("Cabaña del Lago");
			await waitFor(() =>
				expect(
					screen.getByRole("button", { name: "Confirmar reserva" }),
				).not.toBeDisabled(),
			);
			await selectDateByLabelPart(
				user,
				screen.getByLabelText("Check-in"),
				"July 2nd, 2026",
			);

			await screen.findByRole("alert");
			expect(screen.getByLabelText("Check-in")).not.toBeDisabled();
			expect(screen.getByLabelText("Check-out")).not.toBeDisabled();
			expect(
				screen.getByRole("button", { name: "Confirmar reserva" }),
			).toBeDisabled();
		} finally {
			vi.useRealTimers();
		}
	});

	it("asks the user to retry when the preflight returns no technical result", async () => {
		mockGetSequenced({
			availabilityResponses: [{ available: true, occupiedRanges: [] }, null],
		});
		const user = userEvent.setup();
		renderBookingPage({
			authValue: makeAuthValue(),
			initialEntries: [preloadedDatesEntry],
		});

		await screen.findByText("Cabaña del Lago");
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: "Confirmar reserva" }),
			).not.toBeDisabled(),
		);
		await user.type(screen.getByLabelText("Teléfono"), "123456");
		await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));

		expect(
			await screen.findByText(
				"No pudimos verificar la disponibilidad. Reintentá antes de confirmar la reserva.",
			),
		).toHaveAttribute("role", "alert");
		expect(post).not.toHaveBeenCalled();
	});
});

describe("BookingPage - current user via useAuth", () => {
	it("renders the authenticated user's name and email as read-only fields", async () => {
		mockGetDefaults();
		const authValue = makeAuthValue();
		renderBookingPage({ authValue });

		await screen.findByText("Cabaña del Lago");

		expect(screen.getByLabelText("Nombre")).toHaveValue(
			authValue.user.firstName,
		);
		expect(screen.getByLabelText("Apellido")).toHaveValue(
			authValue.user.lastName,
		);
		expect(screen.getByLabelText("Email")).toHaveValue(authValue.user.email);
	});
});

describe("BookingPage - guest details disclosure", () => {
	it("shows guest initials when the account has no image", async () => {
		mockGetDefaults({ myReservations: [] });
		renderBookingPage({
			authValue: makeAuthValue({
				user: {
					firstName: "Test",
					lastName: "User",
					email: "test@example.com",
					imageUrl: null,
				},
			}),
		});

		await screen.findByText("Cabaña del Lago");
		const avatar = screen.getByRole("img", { name: "Perfil de Test User" });
		expect(avatar).toHaveClass("user-avatar-initials", "guest-profile-image");
		expect(avatar).toHaveTextContent("TU");
	});

	it("uses local initials for a stored legacy guest avatar", async () => {
		mockGetDefaults({ myReservations: [] });
		renderBookingPage({
			authValue: makeAuthValue({
				user: {
					firstName: "Test",
					lastName: "User",
					email: "test@example.com",
					imageUrl: "https://ui-avatars.com/api/?name=Test+User",
				},
			}),
		});
		await screen.findByText("Cabaña del Lago");
		const avatar = screen.getByRole("img", { name: "Perfil de Test User" });
		expect(avatar.tagName).toBe("SPAN");
		expect(avatar).toHaveClass("user-avatar-initials", "guest-profile-image");
		expect(avatar).toHaveTextContent("TU");
	});
	it("expands missing phone details, keeps identity visible, and focuses the required phone on submit", async () => {
		mockGetDefaults({ myReservations: [] });
		const { container } = renderBookingPage({
			authValue: {
				...makeAuthValue(),
				user: {
					firstName: "Test",
					lastName: "User",
					email: "test@example.com",
					imageUrl: "https://example.com/profile.jpg",
				},
			},
			initialEntries: [
				{
					pathname: "/booking/1",
					state: { checkIn: "2026-07-01", checkOut: "2026-07-04" },
				},
			],
		});

		await screen.findByText("Cabaña del Lago");
		expect(screen.getByLabelText("Nombre")).toBeVisible();
		expect(
			screen.getByRole("region", { name: "Detalles del huésped" }),
		).toBeVisible();
		const avatar = screen.getByRole("img", { name: "Perfil de Test User" });
		expect(avatar).toHaveAttribute("src", "https://example.com/profile.jpg");
		fireEvent.error(avatar);
		expect(
			screen.getByRole("img", { name: "Perfil de Test User" }),
		).toHaveTextContent("TU");
		expect(
			screen.getByRole("img", { name: "Perfil de Test User" }),
		).toHaveClass("user-avatar-initials");

		fireEvent.submit(container.querySelector("form.booking-form"));

		expect(
			await screen.findByText("Ingresá un teléfono válido."),
		).toBeInTheDocument();
		expect(screen.getByLabelText("Teléfono")).toHaveFocus();
		expect(screen.getByLabelText("Teléfono")).toHaveAttribute(
			"aria-invalid",
			"true",
		);
		expect(screen.getByLabelText("Teléfono")).toHaveAttribute(
			"aria-describedby",
			"booking-phone-error",
		);
	});

	it("shows the Spanish phone error on a real submit-button click, not just a synthetic form submit", async () => {
		mockGetDefaults({ myReservations: [] });
		const user = userEvent.setup();
		renderBookingPage({
			authValue: {
				...makeAuthValue(),
				user: {
					firstName: "Test",
					lastName: "User",
					email: "test@example.com",
				},
			},
			initialEntries: [
				{
					pathname: "/booking/1",
					state: { checkIn: "2026-07-01", checkOut: "2026-07-04" },
				},
			],
		});

		await screen.findByText("Cabaña del Lago");
		await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));

		expect(
			await screen.findByText("Ingresá un teléfono válido."),
		).toBeInTheDocument();
		expect(post).not.toHaveBeenCalled();
	});

	it("keeps a prefilled phone collapsed and prevents collapsing blank details", async () => {
		mockGetDefaults({ myReservations: [{ guestPhone: "123456" }] });
		const user = userEvent.setup();
		renderBookingPage();

		await screen.findByText("Cabaña del Lago");
		const toggle = screen.getByRole("button", {
			name: "Mostrar detalles del huésped",
		});
		expect(toggle).toHaveAttribute("aria-expanded", "false");
		await user.click(toggle);
		await user.clear(screen.getByLabelText("Teléfono"));
		await user.click(
			screen.getByRole("button", { name: "Ocultar detalles del huésped" }),
		);

		expect(
			screen.getByRole("region", { name: "Detalles del huésped" }),
		).toBeVisible();
		expect(screen.getByText("Ingresá un teléfono válido.")).toBeInTheDocument();
	});
});

describe("BookingPage - local calendar dates", () => {
	const originalTimezone = process.env.TZ;

	beforeAll(() => {
		process.env.TZ = "America/Argentina/Buenos_Aires";
	});

	afterAll(() => {
		if (originalTimezone === undefined) {
			delete process.env.TZ;
		} else {
			process.env.TZ = originalTimezone;
		}
	});

	it("shows the same calendar day that the reservation books", async () => {
		mockGetDefaults();
		post.mockResolvedValue({ id: 99 });
		const authValue = makeAuthValue();
		const user = userEvent.setup();
		renderBookingPage({
			authValue,
			initialEntries: [
				{
					pathname: "/booking/1",
					state: { checkIn: "2026-10-15", checkOut: "2026-10-18" },
				},
			],
		});

		await screen.findByText("Cabaña del Lago");

		expect(screen.getByPlaceholderText("Check-in")).toHaveValue("15/10/2026");
		expect(screen.getByPlaceholderText("Check-out")).toHaveValue("18/10/2026");

		await user.type(screen.getByLabelText("Teléfono"), "123456");
		await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));

		expect(post).toHaveBeenCalledWith(
			expect.objectContaining({
				checkIn: "2026-10-15",
				checkOut: "2026-10-18",
			}),
		);
	});
});

describe("BookingPage - form input hints and aria-invalid defaults", () => {
	it("exposes name, enterKeyHint, and aria-invalid=false on editable booking fields before validation", async () => {
		mockGetDefaults();
		renderBookingPage();

		await screen.findByText("Cabaña del Lago");

		const phone = screen.getByLabelText("Teléfono");
		expect(phone).toHaveAttribute("name", "guestPhone");
		expect(phone).toHaveAttribute("enterkeyhint", "next");
		expect(phone).toHaveAttribute("aria-invalid", "false");

		const notes = screen.getByLabelText("Notas");
		expect(notes).toHaveAttribute("name", "notes");
		expect(notes).toHaveAttribute("enterkeyhint", "done");
	});
});

describe("BookingPage - container queries contract", () => {
	it("uses container queries on .booking-form, scopes gallery image sizing to @media (min-width: 901px), and removes gallery-wrapper overrides", () => {
		const css = readFileSync("src/pages/Booking/BookingPage.css", "utf8");

		expect(css).toMatch(
			/\.booking-form\s*\{[^}]*container-type:\s*inline-size;/s,
		);
		expect(css).toMatch(
			/@container\s+[\w-]*\s*\(max-width:\s*\d+px\)\s*\{[\s\S]*?\.booking-field-grid--identity,[\s\S]*?\.booking-field-grid--dates[\s\S]*?grid-template-columns:\s*1fr;/,
		);
		expect(css).toMatch(/@media\s*\(max-width:\s*960px\)/);
		expect(css).toMatch(/@media\s*\(max-width:\s*768px\)/);
		expect(css).toMatch(
			/@media\s*\(min-width:\s*901px\)\s*\{\s*\.booking-summary\s+\.gallery-main-trigger\s+img\s*\{[\s\S]*?aspect-ratio:\s*16\s*\/\s*10;[\s\S]*?\}\s*\}/,
		);
		expect(css).not.toMatch(/\.booking-summary\s+\.gallery-wrapper/);
	});

	it("compacts the booking summary rhythm and renders read-only identity fields as plain text", () => {
		const css = readFileSync("src/pages/Booking/BookingPage.css", "utf8");

		expect(css).toMatch(/\.booking-summary\s*\{[^}]*gap:\s*12px;/s);
		expect(css).toMatch(
			/\.booking-description\s*\{[^}]*-webkit-line-clamp:\s*3;/s,
		);
		expect(css).toMatch(
			/\.booking-identity-fieldset\s+input\[readonly\]\s*\{[^}]*border:\s*none;[^}]*background:\s*transparent;[^}]*padding:\s*4px\s+0;[^}]*font-weight:\s*600;[^}]*color:\s*var\(--secondary\);[^}]*cursor:\s*default;/s,
		);
	});
});
