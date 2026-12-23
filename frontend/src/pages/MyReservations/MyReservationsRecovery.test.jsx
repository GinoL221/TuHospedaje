import { waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { customRender, screen } from "../../test/test-utils";
import MyReservationsPage from "./MyReservationsPage";

// Uses the real services: only HTTP is simulated, so these cases cover how the
// page reads each kind of failure instead of a hand-made service error.
const reservation = {
	id: 1,
	lodgingId: 10,
	lodgingName: "Cabaña del Lago",
	city: "Bariloche",
	status: "CONFIRMED",
	checkIn: "2099-07-01",
	checkOut: "2099-07-04",
	totalPrice: 300,
};
const cancelled = { ...reservation, status: "CANCELLED" };
const other = { ...reservation, id: 2, lodgingName: "Casa del Bosque" };

const UNCONFIRMED =
	"No pudimos confirmar si la reserva se canceló. Comprobá el estado antes de volver a intentar.";
const STILL_CONFIRMED =
	"La cancelación no se completó: la reserva sigue confirmada. Podés volver a intentar.";

const json = (body, status = 200) =>
	new Response(JSON.stringify(body), { status });
const offline = () => Promise.reject(new TypeError("Failed to fetch"));

let requests;

// Each entry answers one request, in order; an unexpected request fails.
function stubHttp({ lists, cancellations = [] }) {
	requests = { list: 0, cancel: 0 };
	vi.stubGlobal(
		"fetch",
		vi.fn((url, { method }) => {
			const path = new URL(url, window.location.href).pathname;
			if (method === "GET" && path.endsWith("/reservations/my"))
				return lists[requests.list++]();
			if (method === "PATCH" && path.endsWith("/reservations/1/cancel"))
				return cancellations[requests.cancel++]();
			throw new Error(`Unexpected request: ${method} ${path}`);
		}),
	);
}

async function cancelFirstReservation(user) {
	const [button] = await screen.findAllByRole("button", {
		name: "Cancelar reserva",
	});
	await user.click(button);
	await user.click(screen.getByTestId("confirm-cancel-reservation-yes"));
}

afterEach(() => vi.unstubAllGlobals());

describe("MyReservationsPage - uncertain cancellation", () => {
	it.each([
		["the connection drops", offline],
		["the server answers 503", async () => json({}, 503)],
		["the answer is not valid JSON", async () => new Response("<html>")],
	])("shows the real state when %s after cancelling", async (_, failure) => {
		const user = userEvent.setup();
		stubHttp({
			lists: [
				async () => json([reservation, other]),
				async () => json([cancelled, other]),
			],
			cancellations: [failure],
		});
		customRender(<MyReservationsPage />);
		await cancelFirstReservation(user);

		expect(await screen.findByText("Cancelada")).toBeInTheDocument();
		expect(screen.getAllByText("Confirmada")).toHaveLength(1);
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		expect(requests).toEqual({ list: 2, cancel: 1 });
	});

	it("says the reservation is still confirmed when the server did not cancel it", async () => {
		const user = userEvent.setup();
		stubHttp({
			lists: [async () => json([reservation]), async () => json([reservation])],
			cancellations: [offline],
		});
		customRender(<MyReservationsPage />);
		await cancelFirstReservation(user);

		expect(await screen.findByText(STILL_CONFIRMED)).toBeInTheDocument();
		expect(screen.getByText("Confirmada")).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Cancelar reserva" }),
		).toBeEnabled();
		expect(requests).toEqual({ list: 2, cancel: 1 });
	});

	it("warns that the result is unknown and lets the guest check it later", async () => {
		const user = userEvent.setup();
		stubHttp({
			lists: [
				async () => json([reservation]),
				offline,
				async () => json([cancelled]),
			],
			cancellations: [offline],
		});
		customRender(<MyReservationsPage />);
		await cancelFirstReservation(user);

		expect(await screen.findByText(UNCONFIRMED)).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Comprobar estado" }));

		expect(await screen.findByText("Cancelada")).toBeInTheDocument();
		expect(screen.queryByText(UNCONFIRMED)).not.toBeInTheDocument();
		expect(requests).toEqual({ list: 3, cancel: 1 });
	});

	it("keeps the server reason and does not check again when the cancellation is rejected", async () => {
		const user = userEvent.setup();
		const reason = "Ya no se puede cancelar esta reserva.";
		stubHttp({
			lists: [async () => json([reservation])],
			cancellations: [async () => json({ error: reason }, 400)],
		});
		customRender(<MyReservationsPage />);
		await cancelFirstReservation(user);

		expect(await screen.findByText(reason)).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Comprobar estado" }),
		).not.toBeInTheDocument();
		expect(requests).toEqual({ list: 1, cancel: 1 });
	});

	it("does not undo a successful retry with an older check", async () => {
		const user = userEvent.setup();
		let resolveCheck;
		stubHttp({
			lists: [
				async () => json([reservation]),
				() => new Promise((resolve) => (resolveCheck = resolve)),
			],
			cancellations: [offline, async () => json(cancelled)],
		});
		customRender(<MyReservationsPage />);
		await cancelFirstReservation(user);
		await waitFor(() => expect(requests.list).toBe(2));
		await cancelFirstReservation(user);
		expect(await screen.findByText("Cancelada")).toBeInTheDocument();

		resolveCheck(json([reservation]));
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(screen.getByText("Cancelada")).toBeInTheDocument();
		expect(screen.queryByText("Confirmada")).not.toBeInTheDocument();
	});
});

describe("MyReservationsPage - list recovery", () => {
	it("retries the list after a failed load", async () => {
		const user = userEvent.setup();
		stubHttp({ lists: [offline, offline, async () => json([reservation])] });
		customRender(<MyReservationsPage />);

		await user.click(await screen.findByRole("button", { name: "Reintentar" }));
		await user.click(await screen.findByRole("button", { name: "Reintentar" }));

		expect(await screen.findByText("Cabaña del Lago")).toBeInTheDocument();
		expect(
			screen.queryByText(/No pudimos conectarnos/),
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Reintentar" }),
		).not.toBeInTheDocument();
		expect(requests.list).toBe(3);
	});
});
