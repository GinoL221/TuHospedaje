import { act, waitFor } from "@testing-library/react";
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
	"La reserva sigue confirmada por ahora. La cancelación puede demorar: comprobá el estado antes de volver a intentar.";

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

describe("MyReservationsPage - older checks and late cancellations", () => {
	// A slow check started before the guest tried again.
	function stubSlowCheck({ cancellation, laterLists = [] }) {
		let resolveCheck;
		stubHttp({
			lists: [
				async () => json([reservation]),
				() => new Promise((resolve) => (resolveCheck = resolve)),
				...laterLists,
			],
			cancellations: [offline, cancellation],
		});
		return async () => {
			resolveCheck(json([reservation]));
			await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
		};
	}

	it("keeps the server reason of a retry when an older check finishes later", async () => {
		const user = userEvent.setup();
		const reason = "La reserva cambió. Intentá de nuevo.";
		const finishOlderCheck = stubSlowCheck({
			cancellation: async () => json({ error: reason }, 409),
		});
		customRender(<MyReservationsPage />);
		await cancelFirstReservation(user);
		await waitFor(() => expect(requests.list).toBe(2));
		await cancelFirstReservation(user);
		expect(await screen.findByText(reason)).toBeInTheDocument();

		await finishOlderCheck();
		expect(screen.getByText(reason)).toBeInTheDocument();
	});

	it("does not use a check older than the retry as the result of the retry", async () => {
		const user = userEvent.setup();
		const finishOlderCheck = stubSlowCheck({
			cancellation: offline,
			laterLists: [offline],
		});
		customRender(<MyReservationsPage />);
		await cancelFirstReservation(user);
		await waitFor(() => expect(requests.list).toBe(2));
		await cancelFirstReservation(user);
		expect(await screen.findByText(UNCONFIRMED)).toBeInTheDocument();

		await finishOlderCheck();
		expect(screen.getByText(UNCONFIRMED)).toBeInTheDocument();
	});

	it("does not claim that a timed out cancellation failed and lets the guest check again", async () => {
		const user = userEvent.setup();
		stubHttp({
			lists: [
				async () => json([reservation]),
				async () => json([reservation]),
				async () => json([cancelled]),
			],
			// fetchWithDeadline reads this abort as its own 15 s deadline.
			cancellations: [
				() => Promise.reject(new DOMException("Aborted", "AbortError")),
			],
		});
		customRender(<MyReservationsPage />);
		await cancelFirstReservation(user);

		expect(await screen.findByText(STILL_CONFIRMED)).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Comprobar estado" }));
		expect(await screen.findByText("Cancelada")).toBeInTheDocument();
		expect(requests).toEqual({ list: 3, cancel: 1 });
	});
});

describe("MyReservationsPage - keyboard focus", () => {
	it("keeps the focus on the check button when the result is still unknown", async () => {
		const user = userEvent.setup();
		stubHttp({
			lists: [async () => json([reservation]), offline, offline],
			cancellations: [offline],
		});
		customRender(<MyReservationsPage />);
		await cancelFirstReservation(user);
		await screen.findByText(UNCONFIRMED);
		await user.click(screen.getByRole("button", { name: "Comprobar estado" }));

		await waitFor(() => expect(requests.list).toBe(3));
		expect(await screen.findByText(UNCONFIRMED)).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Comprobar estado" }),
		).toHaveFocus();
	});

	it("keeps the focus on retry after another failure and moves it to the title once loaded", async () => {
		const user = userEvent.setup();
		stubHttp({ lists: [offline, offline, async () => json([reservation])] });
		customRender(<MyReservationsPage />);

		await user.click(await screen.findByRole("button", { name: "Reintentar" }));
		await waitFor(() => expect(requests.list).toBe(2));
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Reintentar" })).toHaveFocus(),
		);

		await user.keyboard("{Enter}");
		expect(await screen.findByText("Cabaña del Lago")).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "Mis reservas" })).toHaveFocus();
	});
});

describe("MyReservationsPage - one request at a time", () => {
	it("sends one check while the previous one is still running", async () => {
		const user = userEvent.setup();
		let resolveCheck;
		stubHttp({
			lists: [
				async () => json([reservation]),
				offline,
				() => new Promise((resolve) => (resolveCheck = resolve)),
			],
			cancellations: [offline],
		});
		customRender(<MyReservationsPage />);
		await cancelFirstReservation(user);
		await screen.findByText(UNCONFIRMED);
		const check = screen.getByRole("button", { name: "Comprobar estado" });
		await user.dblClick(check);

		expect(requests.list).toBe(3);
		expect(check).toHaveAttribute("aria-disabled", "true");
		resolveCheck(json([cancelled]));
		expect(await screen.findByText("Cancelada")).toBeInTheDocument();
	});

	it("sends one list request when retry is pressed twice", async () => {
		const user = userEvent.setup();
		let resolveList;
		stubHttp({
			lists: [offline, () => new Promise((resolve) => (resolveList = resolve))],
		});
		customRender(<MyReservationsPage />);
		await user.dblClick(
			await screen.findByRole("button", { name: "Reintentar" }),
		);

		expect(requests.list).toBe(2);
		expect(
			screen.getByRole("button", { name: "Reintentando…" }),
		).toHaveAttribute("aria-disabled", "true");
		resolveList(json([]));
		expect(
			await screen.findByText("No tenés reservas todavía."),
		).toBeInTheDocument();
	});
});

describe("MyReservationsPage - empty answers", () => {
	const empty = async () => new Response("");

	it("offers a retry when the list arrives empty of content", async () => {
		const user = userEvent.setup();
		stubHttp({ lists: [empty, empty, async () => json([reservation])] });
		customRender(<MyReservationsPage />);

		await user.click(await screen.findByRole("button", { name: "Reintentar" }));
		expect(screen.getByRole("alert")).toHaveTextContent(
			"No pudimos procesar la respuesta del servidor.",
		);
		expect(
			screen.queryByText("No tenés reservas todavía."),
		).not.toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Reintentar" }));

		expect(await screen.findByText("Cabaña del Lago")).toBeInTheDocument();
		expect(requests.list).toBe(3);
	});

	it("checks the real state when the cancellation answer has no content", async () => {
		const user = userEvent.setup();
		stubHttp({
			lists: [async () => json([reservation]), async () => json([cancelled])],
			cancellations: [empty],
		});
		customRender(<MyReservationsPage />);
		await cancelFirstReservation(user);

		expect(await screen.findByText("Cancelada")).toBeInTheDocument();
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		expect(requests).toEqual({ list: 2, cancel: 1 });
	});
});

describe("MyReservationsPage - leaving while a cancellation is pending", () => {
	// Cancels, leaves before the answer and returns the way to settle the request.
	async function leaveWhileCancelling(lists) {
		const user = userEvent.setup();
		let settle;
		stubHttp({
			lists: [async () => json([reservation, other]), ...lists],
			cancellations: [() => new Promise((resolve) => (settle = resolve))],
		});
		const { unmount } = customRender(<MyReservationsPage />);
		await cancelFirstReservation(user);
		expect(screen.getByRole("status")).toHaveTextContent("Cancelando…");
		unmount();
		return (answer) => act(async () => settle(answer));
	}

	it("still shows the cancellation in progress and then its result", async () => {
		const settle = await leaveWhileCancelling([
			async () => json([reservation, other]),
		]);
		customRender(<MyReservationsPage />);

		expect(
			await screen.findByRole("button", { name: "Cancelando..." }),
		).toBeDisabled();
		expect(
			screen.getByRole("button", { name: "Cancelar reserva" }),
		).toBeEnabled();

		await settle(json(cancelled));
		expect(await screen.findByText("Cancelada")).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Cancelando..." }),
		).not.toBeInTheDocument();
		expect(requests).toEqual({ list: 2, cancel: 1 });
	});

	it("reports a cancellation that failed while the guest was away", async () => {
		const settle = await leaveWhileCancelling([
			async () => json([reservation, other]),
			async () => json([reservation, other]),
		]);
		await settle(json({}, 503));
		// Nobody is looking at the page, so nothing is checked yet.
		expect(requests).toEqual({ list: 1, cancel: 1 });
		customRender(<MyReservationsPage />);

		expect(await screen.findByText(STILL_CONFIRMED)).toBeInTheDocument();
		expect(requests).toEqual({ list: 3, cancel: 1 });
	});

	it("does not show the result to an account that does not own the reservation", async () => {
		const settle = await leaveWhileCancelling([
			async () => json([other]),
			async () => json([cancelled]),
		]);
		await settle(json(cancelled));
		const { unmount } = customRender(<MyReservationsPage />);

		expect(await screen.findByText("Casa del Bosque")).toBeInTheDocument();
		expect(screen.queryByText("Cabaña del Lago")).not.toBeInTheDocument();
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		expect(requests).toEqual({ list: 2, cancel: 1 });
		unmount();

		customRender(<MyReservationsPage />);
		expect(await screen.findByText("Cancelada")).toBeInTheDocument();
	});
});
