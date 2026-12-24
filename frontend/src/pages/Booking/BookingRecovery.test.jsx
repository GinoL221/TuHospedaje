import { fireEvent, waitFor } from "@testing-library/react";
import { Route, Routes, useLocation } from "react-router-dom";
import { customRender, screen } from "../../test/test-utils";
import BookingPage from "./BookingPage";

// Uses the real services: only HTTP is simulated, so these cases cover how the
// page reads each kind of failure instead of a hand-made service error.
const UNCONFIRMED =
	"No pudimos confirmar el resultado de tu reserva. Revisá Mis reservas antes de volver a intentar.";
const lodging = {
	id: 1,
	name: "Cabaña del Lago",
	pricePerNight: 100,
	imageUrls: [],
	features: [],
};
const saved = {
	id: 99,
	lodgingId: 1,
	checkIn: "2027-07-01",
	checkOut: "2027-07-04",
	status: "CONFIRMED",
};
// Same guest, but none of these is the reservation being created.
const unrelated = [
	{ ...saved, id: 1, lodgingId: 2 },
	{ ...saved, id: 2, checkOut: "2027-07-05" },
	{ ...saved, id: 3, status: "CANCELLED" },
];

const json = (body, status = 200) =>
	new Response(JSON.stringify(body), { status });
const offline = () => Promise.reject(new TypeError("Failed to fetch"));

let requests;

// Each entry answers one request, in order; an unexpected request fails. The
// first list is the phone prefill that every visit does.
function stubHttp({ bookings, lists = [] }) {
	const answers = { book: bookings, list: [async () => json([]), ...lists] };
	requests = { book: 0, list: 0 };
	vi.stubGlobal(
		"fetch",
		vi.fn((url, { method }) => {
			const path = new URL(url, window.location.href).pathname;
			if (method === "POST" && path.endsWith("/reservations"))
				return answers.book[requests.book++]();
			if (path.endsWith("/reservations/my"))
				return answers.list[requests.list++]();
			if (path.endsWith("/availability"))
				return Promise.resolve(json({ available: true, occupiedRanges: [] }));
			if (path.endsWith("/lodgings/1")) return Promise.resolve(json(lodging));
			throw new Error(`Unexpected request: ${method} ${path}`);
		}),
	);
}

function Confirmation() {
	const { state } = useLocation();
	return <p>Confirmada #{state.reservation.id}</p>;
}

async function submit() {
	const button = await screen.findByRole("button", {
		name: "Confirmar reserva",
	});
	await waitFor(() => expect(button).toBeEnabled());
	fireEvent.click(button);
}

async function book(http) {
	stubHttp(http);
	customRender(
		<Routes>
			<Route path="/booking/:lodgingId" element={<BookingPage />} />
			<Route path="/booking/confirmation" element={<Confirmation />} />
		</Routes>,
		{
			initialEntries: [
				{
					pathname: "/booking/1",
					state: { checkIn: "2027-07-01", checkOut: "2027-07-04" },
				},
			],
		},
	);
	fireEvent.change(await screen.findByLabelText("Teléfono"), {
		target: { value: "123456" },
	});
	await submit();
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(new Date(2027, 5, 1, 12));
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe("BookingPage - uncertain result", () => {
	it.each([
		["the connection drops", offline],
		["the server answers 503", async () => json({}, 503)],
		["the answer is not valid JSON", async () => new Response("<html>")],
		["the answer has no content", async () => new Response("")],
	])("confirms the saved reservation when %s", async (_, failure) => {
		await book({
			bookings: [failure],
			lists: [async () => json([...unrelated, saved])],
		});

		expect(await screen.findByText("Confirmada #99")).toBeInTheDocument();
		expect(requests).toEqual({ book: 1, list: 2 });
	});

	it.each([
		["does not list the reservation", async () => json(unrelated)],
		["cannot be read", offline],
	])(
		"warns and links to the reservations when the list %s",
		async (_, list) => {
			await book({ bookings: [offline], lists: [list] });

			expect(await screen.findByRole("alert")).toHaveTextContent(UNCONFIRMED);
			expect(
				screen.getByRole("link", { name: "Ver mis reservas" }),
			).toHaveAttribute("href", "/my-reservations");
			expect(requests).toEqual({ book: 1, list: 2 });
		},
	);

	it("looks for the earlier attempt before sending another one", async () => {
		await book({
			bookings: [offline],
			lists: [offline, offline, async () => json([saved])],
		});
		expect(await screen.findByRole("alert")).toHaveTextContent(UNCONFIRMED);

		// Still unknown: nothing is sent again.
		await submit();
		await waitFor(() => expect(requests.list).toBe(3));
		expect(await screen.findByRole("alert")).toHaveTextContent(UNCONFIRMED);

		await submit();
		expect(await screen.findByText("Confirmada #99")).toBeInTheDocument();
		expect(requests).toEqual({ book: 1, list: 4 });
	});

	it("sends the reservation again once the list shows it was not saved", async () => {
		await book({
			bookings: [offline, async () => json(saved, 201)],
			lists: [async () => json([]), async () => json([])],
		});
		expect(await screen.findByRole("alert")).toHaveTextContent(UNCONFIRMED);

		await submit();
		expect(await screen.findByText("Confirmada #99")).toBeInTheDocument();
		expect(requests).toEqual({ book: 2, list: 3 });
	});

	it("keeps the server reason when the reservation is rejected", async () => {
		const reason = "Las fechas seleccionadas ya no están disponibles.";
		await book({ bookings: [async () => json({ error: reason }, 409)] });

		expect(await screen.findByRole("alert")).toHaveTextContent(reason);
		expect(
			screen.queryByRole("link", { name: "Ver mis reservas" }),
		).not.toBeInTheDocument();
		expect(requests).toEqual({ book: 1, list: 1 });
	});
});
