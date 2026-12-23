import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import { getCurrentUser } from "../services/authService";
import { getLodging, getAvailability } from "../services/lodgingService";
import { get } from "../services/api";
import Header from "./Header/Header";
import PublicSessionNotice from "./PublicSessionNotice";
import ProductDetail from "../pages/ProductDetail/ProductDetail";

vi.mock("../services/authService", () => ({
	getCurrentUser: vi.fn(),
	login: vi.fn(),
	register: vi.fn(),
	logout: vi.fn(),
}));
vi.mock("../services/lodgingService", () => ({
	getLodging: vi.fn(),
	getAvailability: vi.fn(),
}));
vi.mock("../services/api", () => ({ get: vi.fn(), post: vi.fn() }));

function deferred() {
	let resolve;
	let reject;
	const promise = new Promise((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

function Home() {
	return (
		<main>
			<PublicSessionNotice />
			<Link to="/lodgings/1">Ver alojamiento</Link>
		</main>
	);
}

function setup() {
	return render(
		<MemoryRouter initialEntries={["/"]}>
			<AuthProvider>
				<Header />
				<Routes>
					<Route path="/" element={<Home />} />
					<Route path="/lodgings/:id" element={<ProductDetail />} />
				</Routes>
			</AuthProvider>
		</MemoryRouter>,
	);
}

beforeEach(() => {
	vi.spyOn(console, "error").mockImplementation(() => {});
	getCurrentUser.mockReset();
	getLodging.mockResolvedValue({
		id: 1,
		name: "Cabaña",
		city: "Salta",
		country: "Argentina",
		description: "Vista al valle",
		pricePerNight: 100,
		imageUrls: [],
	});
	getAvailability.mockResolvedValue({ occupiedRanges: [] });
	get.mockImplementation((url) =>
		Promise.resolve(
			url.endsWith("/eligibility")
				? { eligible: true }
				: {
						average: 5,
						count: 1,
						ratings: [
							{
								id: 1,
								userName: "Visitante",
								score: 5,
								comment: "Hermoso",
								createdAt: "2026-01-01",
							},
						],
					},
		),
	);
});
afterEach(() => vi.restoreAllMocks());

const notice =
	"No pudimos comprobar tu sesión. Podés seguir explorando alojamientos mientras tanto.";

describe("public session recovery with the real provider", () => {
	it.each(["authenticated", "unauthenticated"])(
		"retains exploration and recovers to %s after an unsuccessful retry",
		async (outcome) => {
			const initial = deferred();
			const firstRetry = deferred();
			const secondRetry = deferred();
			getCurrentUser
				.mockReturnValueOnce(initial.promise)
				.mockReturnValueOnce(firstRetry.promise)
				.mockReturnValueOnce(secondRetry.promise);
			const user = userEvent.setup();
			setup();
			expect(screen.queryByText(notice)).not.toBeInTheDocument();
			expect(screen.queryByText("Iniciar sesión")).not.toBeInTheDocument();
			await act(async () => initial.reject(new Error("offline")));
			expect(screen.getByText(notice)).toBeInTheDocument();
			expect(getCurrentUser).toHaveBeenCalledTimes(1);
			const retry = screen.getByRole("button", { name: "Reintentar" });
			retry.focus();
			await user.keyboard("{Enter}");
			expect(screen.getByText(notice)).toBeInTheDocument();
			expect(
				screen.getByRole("button", { name: /Reintentando/ }),
			).toHaveAttribute("aria-disabled", "true");
			expect(screen.queryByText("Iniciar sesión")).not.toBeInTheDocument();
			expect(screen.queryByText("Crear cuenta")).not.toBeInTheDocument();
			await user.keyboard("{Enter}");
			expect(getCurrentUser).toHaveBeenCalledTimes(2);
			await act(async () => firstRetry.reject(new Error("offline")));
			expect(screen.getByRole("button", { name: "Reintentar" })).toHaveFocus();
			await user.click(screen.getByRole("link", { name: "Ver alojamiento" }));
			expect(
				await screen.findByRole("heading", { name: "Cabaña" }),
			).toBeInTheDocument();
			expect(screen.getAllByText(notice)).toHaveLength(1);
			expect(await screen.findByText("Hermoso")).toBeInTheDocument();
			expect(screen.getByLabelText("Check-in")).toBeEnabled();
			expect(
				screen.getByText("Falta verificar tu sesión antes de reservar."),
			).toBeInTheDocument();
			expect(
				screen.queryByRole("link", { name: "Iniciá sesión para reservar" }),
			).not.toBeInTheDocument();
			expect(
				screen.queryByRole("button", { name: "Reservar" }),
			).not.toBeInTheDocument();
			expect(
				screen.queryByRole("heading", { name: "Dejá tu reseña" }),
			).not.toBeInTheDocument();
			await user.click(screen.getByRole("button", { name: "Reintentar" }));
			expect(screen.getByText("Verificando sesión…")).toBeInTheDocument();
			if (outcome === "authenticated") {
				await act(async () =>
					secondRetry.resolve({
						email: "ana@example.test",
						firstName: "Ana",
						role: "USER",
					}),
				);
				expect(screen.getByText("Mi perfil")).toBeInTheDocument();
				expect(screen.getByRole("button", { name: "Reservar" })).toBeDisabled();
				expect(
					await screen.findByRole("heading", { name: "Dejá tu reseña" }),
				).toBeInTheDocument();
			} else {
				await act(async () =>
					secondRetry.reject(
						Object.assign(new Error("anonymous"), {
							silentRefreshRejected: true,
						}),
					),
				);
				expect(screen.getByText("Iniciar sesión")).toBeInTheDocument();
				expect(screen.getByText("Crear cuenta")).toBeInTheDocument();
				expect(
					screen.getByRole("link", { name: "Iniciá sesión para reservar" }),
				).toBeInTheDocument();
			}
			expect(screen.queryByText(notice)).not.toBeInTheDocument();
			expect(
				screen.getByRole("button", { name: "Volver" }),
			).toBeInTheDocument();
		},
	);

	it("communicates checking in the header after navigating during a retry", async () => {
		const pending = deferred();
		getCurrentUser
			.mockRejectedValueOnce(new Error("offline"))
			.mockReturnValueOnce(pending.promise);
		const user = userEvent.setup();
		setup();
		await screen.findByText(notice);
		await user.click(screen.getByRole("button", { name: "Reintentar" }));
		await user.click(screen.getByRole("link", { name: "Ver alojamiento" }));
		expect(
			await screen.findByRole("heading", { name: "Cabaña" }),
		).toBeInTheDocument();
		expect(
			within(screen.getByRole("navigation")).getByText("Verificando sesión…"),
		).toBeInTheDocument();
		expect(screen.queryByText("Iniciar sesión")).not.toBeInTheDocument();
		await act(async () => pending.reject(new Error("offline")));
		await waitFor(() => expect(screen.getAllByText(notice)).toHaveLength(1));
	});
});
