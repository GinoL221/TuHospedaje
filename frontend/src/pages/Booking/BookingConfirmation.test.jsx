import userEvent from "@testing-library/user-event";
import { Routes, Route, useNavigate } from "react-router-dom";
import { customRender, screen } from "../../test/test-utils";
import BookingConfirmationPage from "./BookingConfirmation";

const reservationFixture = {
	id: 99,
	checkIn: "2026-07-01",
	checkOut: "2026-07-04",
	guestName: "Juan Perez",
	guestEmail: "test@example.com",
	totalPrice: 300,
	notes: "Llegamos después de las 22:00",
};

const lodgingFixture = {
	id: 1,
	name: "Cabaña del Lago",
	city: "Bariloche",
	country: "Argentina",
};

function HomeSentinel() {
	const navigate = useNavigate();
	return (
		<button type="button" onClick={() => navigate(-1)}>
			Atrás desde inicio
		</button>
	);
}

function renderConfirmation({ state } = {}) {
	return customRender(
		<Routes>
			<Route
				path="/booking/confirmation"
				element={<BookingConfirmationPage />}
			/>
			<Route path="/" element={<HomeSentinel />} />
			<Route path="/anterior" element={<p>Página anterior</p>} />
		</Routes>,
		{
			initialEntries: [
				"/anterior",
				{ pathname: "/booking/confirmation", state },
			],
		},
	);
}

describe("BookingConfirmationPage - with valid state", () => {
	it.each([
		[450000, "ARS $450.000"],
		[0, "ARS $0"],
		[undefined, "Precio no disponible"],
	])("shows the total %s as %s", (totalPrice, expected) => {
		renderConfirmation({
			state: {
				reservation: { ...reservationFixture, totalPrice },
				lodging: lodgingFixture,
			},
		});
		expect(screen.getByText(expected)).toBeInTheDocument();
	});

	it("shows the lodging name, formatted dates, guest name, and total price", () => {
		renderConfirmation({
			state: { reservation: reservationFixture, lodging: lodgingFixture },
		});

		expect(screen.getByText("Cabaña del Lago")).toBeInTheDocument();
		// fmtDate reverses ISO: "2026-07-01" → "01/07/2026"
		expect(screen.getByText(/01\/07\/2026/)).toBeInTheDocument();
		expect(screen.getByText("Juan Perez")).toBeInTheDocument();
		expect(screen.getByText(/300/)).toBeInTheDocument();
	});

	it("renders navigation links to /my-reservations and /", () => {
		renderConfirmation({
			state: { reservation: reservationFixture, lodging: lodgingFixture },
		});

		expect(
			screen.getByRole("link", { name: "Ver mis reservas" }),
		).toHaveAttribute("href", "/my-reservations");
		expect(
			screen.getByRole("link", { name: "Volver al inicio" }),
		).toHaveAttribute("href", "/");
	});

	it("shows the email confirmation notice", () => {
		renderConfirmation({
			state: { reservation: reservationFixture, lodging: lodgingFixture },
		});

		expect(screen.getByText(/email de confirmación/i)).toBeInTheDocument();
	});

	it("shows the reservation number and non-empty notes", () => {
		renderConfirmation({
			state: { reservation: reservationFixture, lodging: lodgingFixture },
		});

		expect(screen.getByText("Reserva #99")).toBeInTheDocument();
		expect(screen.getByText("Notas")).toBeInTheDocument();
		expect(
			screen.getByText("Llegamos después de las 22:00"),
		).toBeInTheDocument();
	});

	it("omits the notes section when notes are blank", () => {
		renderConfirmation({
			state: {
				reservation: { ...reservationFixture, notes: "   " },
				lodging: lodgingFixture,
			},
		});

		expect(screen.queryByText("Notas")).not.toBeInTheDocument();
	});
});

describe("BookingConfirmationPage - without state", () => {
	it("redirects to / without trapping Back on a confirmation with no state", async () => {
		const user = userEvent.setup();
		renderConfirmation();

		const back = await screen.findByRole("button", {
			name: "Atrás desde inicio",
		});
		await user.click(back);
		expect(await screen.findByText("Página anterior")).toBeInTheDocument();
	});
});
