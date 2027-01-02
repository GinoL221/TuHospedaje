import { Routes, Route, useLocation } from "react-router-dom";
import { readFileSync } from "node:fs";
import { fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { customRender, screen, waitFor } from "../../test/test-utils";
import Home from "./Home";
import { get } from "../../services/api";

vi.mock("../../services/api", () => ({
	get: vi.fn(),
}));

const { registerLocaleMock } = vi.hoisted(() => ({
	registerLocaleMock: vi.fn(),
}));

vi.mock("react-datepicker", () => ({
	registerLocale: registerLocaleMock,
	default: ({
		placeholderText,
		ariaLabel,
		selected,
		onChange,
		locale,
		popperClassName,
		monthsShown,
		id,
		name,
		"aria-invalid": ariaInvalid,
		"aria-describedby": ariaDescribedBy,
	}) => (
		<input
			id={id}
			name={name}
			placeholder={placeholderText}
			aria-label={ariaLabel}
			aria-invalid={ariaInvalid}
			aria-describedby={ariaDescribedBy}
			data-testid={`datepicker-${ariaLabel}`}
			data-locale={locale}
			data-popper-class={popperClassName}
			data-months-shown={monthsShown}
			value={
				selected
					? `${selected.getFullYear()}-${String(selected.getMonth() + 1).padStart(2, "0")}-${String(selected.getDate()).padStart(2, "0")}`
					: ""
			}
			onChange={(e) => {
				const val = e.target.value;
				if (!val) {
					onChange(null);
					return;
				}
				if (val instanceof Date) {
					onChange(val);
					return;
				}
				if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
					const [y, m, d] = val.split("-").map(Number);
					onChange(new Date(y, m - 1, d));
					return;
				}
				onChange(new Date(val));
			}}
		/>
	),
}));

vi.mock("../../components/ProductCard/ProductCard", () => ({
	default: ({
		lodging,
		defaultFavorite = false,
		onFavoriteToggle,
		showUnratedMessage = false,
		imagePriority,
	}) => (
		<div
			data-testid="product-card"
			data-favorite={defaultFavorite}
			data-show-unrated-message={showUnratedMessage}
			data-image-priority={imagePriority}
		>
			{lodging.name}
			{onFavoriteToggle && (
				<button
					type="button"
					aria-label="Toggle favorite"
					onClick={() => onFavoriteToggle(lodging.id, !defaultFavorite)}
				>
					Toggle favorite
				</button>
			)}
		</div>
	),
}));

const FIXED_SEED = "11111111-1111-4111-8111-111111111111";

const lodgingFixture = {
	id: 1,
	name: "Cabaña del Lago",
	pricePerNight: 100,
	imageUrls: [],
};
const categoryFixture = {
	id: 1,
	name: "Cabaña",
	icon: "tree-pine",
	imageUrl: null,
};

function recommendationsPage({
	lodgings = [lodgingFixture],
	currentPage = 0,
	totalPages = 1,
	revision = "rev-1",
	reset = false,
} = {}) {
	return {
		lodgings,
		currentPage,
		totalItems: lodgings.length,
		totalPages,
		revision,
		reset,
	};
}

function mockGetDefaults({
	recommendations = recommendationsPage(),
	categories = [],
	favorites = [],
	categoryLodgings = [lodgingFixture],
} = {}) {
	get.mockImplementation((endpoint) => {
		if (endpoint.startsWith("/lodgings/recommendations")) {
			// Echo the requested page back as currentPage, like the real
			// backend does for an in-range request (see RecommendationPageResponse).
			const requestedPage =
				Number(
					new URL(endpoint, "http://localhost").searchParams.get("page"),
				) || 0;
			return Promise.resolve({
				...recommendations,
				currentPage: requestedPage,
			});
		}
		if (endpoint.startsWith("/lodgings?category="))
			return Promise.resolve(categoryLodgings);
		if (endpoint.startsWith("/lodgings/search"))
			return Promise.resolve({
				lodgings: categoryLodgings,
				totalItems: categoryLodgings.length,
				catalogItems: categoryLodgings.length,
			});
		if (endpoint === "/categories") return Promise.resolve(categories);
		if (endpoint === "/favorites") return Promise.resolve(favorites);
		if (endpoint.startsWith("/lodgings/cities")) return Promise.resolve([]);
		return Promise.resolve(null);
	});
}

function SearchSentinel() {
	const location = useLocation();
	return <div data-testid="search-sentinel">{location.search}</div>;
}

function renderHome({ authValue, route = "/" } = {}) {
	return customRender(
		<Routes>
			<Route path="/" element={<Home />} />
			<Route path="/search" element={<SearchSentinel />} />
		</Routes>,
		{ authValue, route },
	);
}

beforeEach(() => {
	sessionStorage.clear();
	get.mockReset();
	vi.spyOn(crypto, "randomUUID").mockReturnValue(FIXED_SEED);
});

describe("Home - lodgings render", () => {
	it("matches each visible search label to its accessible name", () => {
		mockGetDefaults();
		renderHome();
		for (const name of ["Ciudad", "Check-in", "Check-out"]) {
			expect(
				screen.getByText(name, { selector: "label" }).control,
			).toHaveAccessibleName(name);
		}
	});

	it("keeps the postcard when filtering only by category or page", () => {
		mockGetDefaults();
		renderHome({ route: "/?categories=1&page=1" });
		expect(screen.getByRole("img", { name: /Bariloche/ })).toBeVisible();
	});

	it("links to destinations without losing applied filters or carrying the page", () => {
		mockGetDefaults();
		renderHome({
			route:
				"/?city=Salta&checkIn=2030-01-10&checkOut=2030-01-12&categories=1&page=2",
		});
		for (const name of ["Buenos Aires", "Bariloche", "Ver todos"]) {
			const params = new URL(screen.getByRole("link", { name }).href)
				.searchParams;
			expect(Object.fromEntries(params)).toEqual({
				...(name === "Ver todos" ? {} : { city: name }),
				checkIn: "2030-01-10",
				checkOut: "2030-01-12",
				categories: "1",
			});
		}
	});

	it("pairs the search with a Bariloche postcard before filtering", async () => {
		mockGetDefaults();
		renderHome();
		expect(
			screen.getByRole("heading", { name: /Tu próxima escapada/ }),
		).toBeVisible();
		expect(screen.getByRole("img", { name: /Bariloche/ })).toBeVisible();
		expect(await screen.findByText("Cabaña del Lago")).toBeVisible();
	});

	it("prioritizes comparison over the postcard on a filtered search", async () => {
		mockGetDefaults({ categoryLodgings: [lodgingFixture] });
		renderHome({ route: "/?city=Bariloche" });
		expect(
			await screen.findByRole("heading", { name: "Bariloche a tu ritmo" }),
		).toBeVisible();
		expect(
			screen.queryByRole("img", { name: /Bariloche/ }),
		).not.toBeInTheDocument();
		expect(screen.getByRole("combobox", { name: "Ciudad" })).toHaveValue(
			"Bariloche",
		);
	});

	it("renders lodging cards fetched from the recommendations endpoint on mount", async () => {
		mockGetDefaults();
		renderHome();

		expect(await screen.findByText("Cabaña del Lago")).toBeInTheDocument();
		expect(screen.getByTestId("product-card")).toHaveAttribute(
			"data-show-unrated-message",
			"true",
		);
		expect(get).toHaveBeenCalledWith(
			`/lodgings/recommendations?seed=${FIXED_SEED}&page=0&size=8`,
		);
	});

	it("shows the empty state when the recommendations catalog is empty", async () => {
		mockGetDefaults({
			recommendations: recommendationsPage({ lodgings: [], totalPages: 0 }),
		});
		renderHome();

		expect(
			await screen.findByText(
				"No hay alojamientos cargados todavía. Volvé más tarde.",
			),
		).toBeInTheDocument();
	});
});

function deferred() {
	let resolve;
	let reject;
	const promise = new Promise((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

describe("Home - pending list transition", () => {
	it("keeps the previous recommendation cards visible and marks the list busy while refresh is in flight", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderHome();
		await screen.findByText("Cabaña del Lago");

		const pending = deferred();
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/recommendations"))
				return pending.promise;
			if (endpoint === "/categories") return Promise.resolve([]);
			return Promise.resolve(null);
		});

		crypto.randomUUID.mockReturnValue("22222222-2222-4222-8222-222222222222");
		await user.click(
			screen.getByRole("button", { name: "Actualizar recomendaciones" }),
		);

		const list = screen.getByRole("list", { name: "Recomendaciones" });
		expect(screen.getByText("Cabaña del Lago")).toBeInTheDocument();
		expect(list).toHaveAttribute("aria-busy", "true");
		expect(list).toHaveClass("is-pending");
		expect(screen.getByRole("status")).toHaveTextContent(
			"Cargando recomendaciones...",
		);

		pending.resolve(
			recommendationsPage({
				lodgings: [{ ...lodgingFixture, id: 8, name: "Hotel La Perla" }],
			}),
		);

		expect(await screen.findByText("Hotel La Perla")).toBeInTheDocument();
		expect(screen.queryByText("Cabaña del Lago")).not.toBeInTheDocument();
		expect(
			screen.getByRole("list", { name: "Recomendaciones" }),
		).toHaveAttribute("aria-busy", "false");
	});

	it("keeps the previous page visible and busy until the next page arrives", async () => {
		mockGetDefaults({
			recommendations: recommendationsPage({ totalPages: 2 }),
		});
		const user = userEvent.setup();
		renderHome();
		await screen.findByText("Cabaña del Lago");

		const pending = deferred();
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/recommendations"))
				return pending.promise;
			if (endpoint === "/categories") return Promise.resolve([]);
			return Promise.resolve(null);
		});

		await user.click(screen.getByRole("button", { name: "Siguiente" }));

		expect(screen.getByText("Cabaña del Lago")).toBeInTheDocument();
		expect(
			screen.getByRole("list", { name: "Recomendaciones" }),
		).toHaveAttribute("aria-busy", "true");

		pending.resolve(
			recommendationsPage({
				lodgings: [{ ...lodgingFixture, id: 2, name: "Casa de Playa" }],
				currentPage: 1,
				totalPages: 2,
			}),
		);

		expect(await screen.findByText("Casa de Playa")).toBeInTheDocument();
		expect(screen.queryByText("Cabaña del Lago")).not.toBeInTheDocument();
	});

	it("hides recommendations while category results are pending and renders filtered lodgings", async () => {
		mockGetDefaults({ categories: [categoryFixture] });
		const user = userEvent.setup();
		renderHome();
		await screen.findByText("Cabaña del Lago");

		const pending = deferred();
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/search")) return pending.promise;
			if (endpoint.startsWith("/lodgings/recommendations"))
				return Promise.resolve(recommendationsPage());
			if (endpoint === "/categories") return Promise.resolve([categoryFixture]);
			return Promise.resolve(null);
		});

		await user.click(screen.getByRole("button", { name: /Cabaña/ }));

		expect(
			screen.queryByRole("heading", { name: "Recomendaciones" }),
		).not.toBeInTheDocument();

		pending.resolve({
			lodgings: [{ ...lodgingFixture, id: 4, name: "Cabaña Filtrada" }],
			totalItems: 1,
			catalogItems: 1,
		});

		expect(await screen.findByText("Cabaña Filtrada")).toBeInTheDocument();
		expect(
			screen.queryByRole("heading", { name: "Recomendaciones" }),
		).not.toBeInTheDocument();
	});
});

describe("Home - explicit refresh and catalog reset", () => {
	it("replaces the seed, clears the revision, and resets to page 0 on explicit refresh", async () => {
		mockGetDefaults({
			recommendations: recommendationsPage({ totalPages: 2 }),
		});
		const user = userEvent.setup();
		renderHome();

		await screen.findByText("Cabaña del Lago");

		crypto.randomUUID.mockReturnValue("22222222-2222-4222-8222-222222222222");
		await user.click(
			screen.getByRole("button", { name: "Actualizar recomendaciones" }),
		);

		await waitFor(() =>
			expect(get).toHaveBeenCalledWith(
				"/lodgings/recommendations?seed=22222222-2222-4222-8222-222222222222&page=0&size=8",
			),
		);
	});

	it("adopts an atomic reset from a stale nonzero page without issuing another recommendation request", async () => {
		const pageOneFixture = { ...lodgingFixture, id: 2, name: "Casa de Playa" };
		const resetFixture = { ...lodgingFixture, id: 9, name: "Depto Centro" };
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/recommendations")) {
				const requestedPage = new URL(
					endpoint,
					"http://localhost",
				).searchParams.get("page");
				return Promise.resolve(
					requestedPage === "1"
						? recommendationsPage({
								lodgings: [resetFixture],
								currentPage: 0,
								totalPages: 1,
								revision: "rev-2",
								reset: true,
							})
						: recommendationsPage({
								lodgings: [pageOneFixture],
								currentPage: 0,
								totalPages: 2,
								revision: "rev-1",
							}),
				);
			}
			if (endpoint === "/categories") return Promise.resolve([]);
			if (endpoint === "/favorites") return Promise.resolve([]);
			return Promise.resolve(null);
		});
		const user = userEvent.setup();
		renderHome();

		await screen.findByText("Casa de Playa");
		await user.click(screen.getByRole("button", { name: "Siguiente" }));

		expect(await screen.findByText("Depto Centro")).toBeInTheDocument();
		expect(screen.queryByText("Casa de Playa")).not.toBeInTheDocument();
		expect(screen.queryByText(/Página/)).not.toBeInTheDocument();
		expect(
			JSON.parse(sessionStorage.getItem("tuhospedaje.recommendations.v1")),
		).toEqual({
			seed: FIXED_SEED,
			revision: "rev-2",
		});
		expect(
			get.mock.calls.filter(([endpoint]) =>
				endpoint.startsWith("/lodgings/recommendations"),
			),
		).toHaveLength(2);
	});

	it("keeps later pagination available after a reset already served at page 0", async () => {
		const secondPageFixture = { ...lodgingFixture, id: 10, name: "Loft Norte" };
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/recommendations")) {
				const url = new URL(endpoint, "http://localhost");
				return Promise.resolve(
					url.searchParams.get("page") === "1"
						? recommendationsPage({
								lodgings: [secondPageFixture],
								currentPage: 1,
								totalPages: 2,
								revision: "rev-2",
							})
						: recommendationsPage({
								currentPage: 0,
								totalPages: 2,
								revision: "rev-2",
								reset: true,
							}),
				);
			}
			if (endpoint === "/categories") return Promise.resolve([]);
			if (endpoint === "/favorites") return Promise.resolve([]);
			return Promise.resolve(null);
		});
		const user = userEvent.setup();
		renderHome();

		await screen.findByText("Cabaña del Lago");
		await user.click(screen.getByRole("button", { name: "Siguiente" }));

		expect(await screen.findByText("Loft Norte")).toBeInTheDocument();
		expect(get).toHaveBeenCalledWith(
			`/lodgings/recommendations?seed=${FIXED_SEED}&page=1&size=8&revision=rev-2`,
		);
	});
});

describe("Home - category filter compatibility", () => {
	it("explains multiple selection and clears categories locally without losing the search", async () => {
		mockGetDefaults({
			categories: [categoryFixture, { id: 2, name: "Hotel", icon: "hotel" }],
		});
		const user = userEvent.setup();
		renderHome({ route: "/?city=Salta&page=2" });
		expect(
			await screen.findByText("Podés elegir varias categorías."),
		).toBeVisible();
		const clear = screen.getByText("Limpiar categorías");
		expect(clear).toBeDisabled();
		const cabin = await screen.findByRole("button", { name: "Cabaña" });
		const hotel = screen.getByRole("button", { name: "Hotel" });
		await user.click(cabin);
		await user.click(hotel);
		expect(cabin).toHaveAttribute("aria-pressed", "true");
		expect(hotel).toHaveAttribute("aria-pressed", "true");
		expect(cabin.querySelector(".category-icon svg")).toHaveClass(
			"lucide-check",
		);
		expect(clear).toBeEnabled();
		await user.click(clear);
		expect(cabin).toHaveAttribute("aria-pressed", "false");
		expect(hotel).toHaveAttribute("aria-pressed", "false");
		expect(clear).toBeDisabled();
		// The button hides after clearing, so keyboard users need a new place.
		expect(screen.getByRole("heading", { name: "Categorías" })).toHaveFocus();
		await waitFor(() =>
			expect(get).toHaveBeenCalledWith("/lodgings/search?city=Salta"),
		);
	});
	it("offers alternatives for an empty combined search and keeps them after clearing categories", async () => {
		mockGetDefaults({
			categories: [categoryFixture, { id: 2, name: "Hotel", icon: "hotel" }],
		});
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/search"))
				return Promise.resolve({
					lodgings: [],
					totalItems: 0,
					catalogItems: 3,
				});
			if (endpoint.startsWith("/lodgings/recommendations"))
				return Promise.resolve(recommendationsPage());
			if (endpoint === "/categories")
				return Promise.resolve([
					categoryFixture,
					{ id: 2, name: "Hotel", icon: "hotel" },
				]);
			return Promise.resolve([]);
		});
		const user = userEvent.setup();
		renderHome({
			route:
				"/?city=San%20Mart%C3%ADn&categories=1&categories=2&checkIn=2026-08-01&checkOut=",
		});

		expect(
			await screen.findByText("0 resultados de 3 alojamientos"),
		).toBeInTheDocument();
		expect(
			screen.getByRole("heading", { name: "Categorías" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("heading", { name: "Recomendaciones" }),
		).toBeVisible();
		expect(get).toHaveBeenCalledWith(
			"/lodgings/search?city=San%20Mart%C3%ADn&categories=1&categories=2&checkIn=2026-08-01&checkOut=",
		);

		await user.click(
			screen.getByRole("button", { name: "Limpiar categorías" }),
		);
		expect(await screen.findByText("Cabaña del Lago")).toBeInTheDocument();
		expect(
			screen.getByRole("heading", { name: "Recomendaciones" }),
		).toBeInTheDocument();
		await waitFor(() =>
			expect(get).toHaveBeenCalledWith(
				"/lodgings/search?city=San+Mart%C3%ADn&checkIn=2026-08-01&checkOut=",
			),
		);
	});

	it("calls the category-filtered endpoint (not recommendations) when a category is clicked", async () => {
		mockGetDefaults({ categories: [categoryFixture] });
		const user = userEvent.setup();
		renderHome();

		await screen.findByText("Cabaña del Lago");
		get.mockClear();

		await user.click(screen.getByRole("button", { name: /Cabaña/ }));

		await waitFor(() =>
			expect(get).toHaveBeenCalledWith("/lodgings/search?categories=1"),
		);
		expect(get).not.toHaveBeenCalledWith(
			expect.stringContaining("/lodgings/recommendations"),
		);
	});

	it("shows a single clear button while a category is active and restores recommendations when cleared", async () => {
		mockGetDefaults({ categories: [categoryFixture] });
		const user = userEvent.setup();
		renderHome();

		await screen.findByText("Cabaña del Lago");

		const categoryBtn = screen.getByRole("button", { name: /Cabaña/ });
		await user.click(categoryBtn);
		expect(
			await screen.findByRole("button", { name: "Limpiar categorías" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Mostrar todos" }),
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole("heading", { name: "Recomendaciones" }),
		).not.toBeInTheDocument();

		await user.click(
			screen.getByRole("button", { name: "Limpiar categorías" }),
		);
		expect(
			await screen.findByRole("heading", { name: "Recomendaciones" }),
		).toBeInTheDocument();
		expect(screen.getByText("Limpiar categorías")).toBeDisabled();
	});

	it("renders the category Lucide icon and preserves filter behavior on click", async () => {
		const hotelCategory = {
			id: 2,
			name: "Hoteles",
			icon: "hotel",
		};
		mockGetDefaults({ categories: [hotelCategory] });
		const user = userEvent.setup();
		const { container } = renderHome();

		await screen.findByText("Cabaña del Lago");
		expect(container.querySelector("svg.lucide-hotel")).toBeInTheDocument();

		get.mockClear();
		await user.click(screen.getByRole("button", { name: /Hoteles/ }));

		await waitFor(() =>
			expect(get).toHaveBeenCalledWith("/lodgings/search?categories=2"),
		);
	});

	it("renders the seeded category icon on the home filter chips", async () => {
		mockGetDefaults({ categories: [categoryFixture] });
		const { container } = renderHome();

		await screen.findByText("Cabaña del Lago");
		expect(container.querySelector("svg.lucide-tree-pine")).toBeInTheDocument();
		expect(
			screen.queryByRole("img", { name: /Imagen/ }),
		).not.toBeInTheDocument();
	});
});

describe("Home - stale response rejection", () => {
	it("ignores an out-of-order response from an earlier (page 1) request that resolves after a later (page 0) one", async () => {
		let resolvePage1;
		const pendingPage1 = new Promise((resolve) => {
			resolvePage1 = resolve;
		});
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/recommendations")) {
				const requestedPage = Number(
					new URL(endpoint, "http://localhost").searchParams.get("page"),
				);
				if (requestedPage === 0)
					return Promise.resolve(
						recommendationsPage({
							lodgings: [{ ...lodgingFixture, id: 2, name: "Casa de Playa" }],
							currentPage: 0,
							totalPages: 2,
						}),
					);
				return pendingPage1;
			}
			if (endpoint === "/categories") return Promise.resolve([]);
			if (endpoint === "/favorites") return Promise.resolve([]);
			return Promise.resolve(null);
		});
		const user = userEvent.setup();
		renderHome();
		await screen.findByText("Casa de Playa");

		// Navigate to page 1 (request stays pending), then back to page 0
		// (resolves immediately) before the page 1 response ever arrives.
		await user.click(screen.getByRole("button", { name: "Siguiente" }));
		await user.click(screen.getByRole("button", { name: "Anterior" }));
		await screen.findByText("Casa de Playa");

		resolvePage1(
			recommendationsPage({
				lodgings: [{ ...lodgingFixture, id: 3, name: "Producto Viejo" }],
				currentPage: 1,
				totalPages: 2,
			}),
		);
		await Promise.resolve();
		await Promise.resolve();

		expect(screen.queryByText("Producto Viejo")).not.toBeInTheDocument();
		expect(screen.getByText("Casa de Playa")).toBeInTheDocument();
	});
});

describe("Home - loading failure, retry, and repeated failure", () => {
	it("shows an accessible alert with Retry on load failure and clears it on successful retry", async () => {
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/recommendations"))
				return Promise.reject(new Error("network error"));
			if (endpoint === "/categories") return Promise.resolve([]);
			if (endpoint === "/favorites") return Promise.resolve([]);
			return Promise.resolve(null);
		});
		const user = userEvent.setup();
		renderHome();

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"No pudimos cargar las recomendaciones.",
		);
		expect(screen.queryByTestId("product-card")).not.toBeInTheDocument();

		mockGetDefaults();
		await user.click(screen.getByRole("button", { name: "Reintentar" }));

		expect(await screen.findByText("Cabaña del Lago")).toBeInTheDocument();
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
	});

	it("keeps showing the failure state without stale products after a repeated failure", async () => {
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/recommendations"))
				return Promise.reject(new Error("network error"));
			if (endpoint === "/categories") return Promise.resolve([]);
			if (endpoint === "/favorites") return Promise.resolve([]);
			return Promise.resolve(null);
		});
		const user = userEvent.setup();
		renderHome();

		await screen.findByRole("alert");
		await user.click(screen.getByRole("button", { name: "Reintentar" }));

		expect(await screen.findByRole("alert")).toBeInTheDocument();
		expect(screen.queryByTestId("product-card")).not.toBeInTheDocument();
		expect(
			screen.queryByText(
				"No hay alojamientos cargados todavía. Volvé más tarde.",
			),
		).not.toBeInTheDocument();
	});
});

describe("Home - search and category loading failures", () => {
	it("offers at most three unfiltered alternatives for an empty category search", async () => {
		const alternatives = Array.from({ length: 5 }, (_, i) => ({
			...lodgingFixture,
			id: i + 1,
			name: `Alternativa ${i + 1}`,
		}));
		mockGetDefaults({
			categoryLodgings: [],
			recommendations: recommendationsPage({
				lodgings: alternatives,
				totalPages: 2,
			}),
		});
		renderHome({ route: "/?categories=1" });
		expect(
			await screen.findByText("0 resultados de 0 alojamientos"),
		).toBeVisible();
		expect(
			screen.getByText(
				"Las recomendaciones no usan los filtros de tu búsqueda.",
			),
		).toBeVisible();
		expect(screen.getAllByTestId("product-card")).toHaveLength(3);
		expect(
			screen.queryByRole("button", { name: "Actualizar recomendaciones" }),
		).not.toBeInTheDocument();
	});

	it("does not offer alternatives while a search is pending or fails", async () => {
		const pending = deferred();
		mockGetDefaults();
		const defaults = get.getMockImplementation();
		get.mockImplementation((endpoint) =>
			endpoint.startsWith("/lodgings/search")
				? pending.promise
				: defaults(endpoint),
		);
		renderHome({ route: "/?city=Salta" });
		expect(screen.getByText("Buscando alojamientos...")).toHaveAttribute(
			"role",
			"status",
		);
		expect(
			screen.queryByRole("heading", { name: "Recomendaciones" }),
		).not.toBeInTheDocument();
		pending.reject(new Error("network"));
		expect(
			await screen.findByText("No pudimos realizar la búsqueda."),
		).toBeVisible();
		expect(
			screen.queryByText("Buscando alojamientos..."),
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole("heading", { name: "Recomendaciones" }),
		).not.toBeInTheDocument();
	});

	it("does not offer alternatives for an out-of-range page with matches", async () => {
		mockGetDefaults();
		const defaults = get.getMockImplementation();
		get.mockImplementation((endpoint) =>
			endpoint.startsWith("/lodgings/search")
				? Promise.resolve({
						lodgings: [],
						totalItems: 4,
						catalogItems: 4,
						totalPages: 1,
						currentPage: 4,
					})
				: defaults(endpoint),
		);
		renderHome({ route: "/?city=Salta&page=4" });
		expect(
			await screen.findByText("4 resultados de 4 alojamientos"),
		).toBeVisible();
		expect(
			screen.queryByRole("heading", { name: "Recomendaciones" }),
		).not.toBeInTheDocument();
	});
	it("shows only matching results during city/date searches", async () => {
		mockGetDefaults();
		renderHome({
			route: "/?city=Bariloche&checkIn=2026-07-10&checkOut=2026-07-15",
		});

		expect(
			await screen.findByText("1 resultados de 1 alojamientos"),
		).toBeInTheDocument();
		expect(
			screen.getByRole("heading", { name: "Categorías" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("heading", { name: "Recomendaciones" }),
		).not.toBeInTheDocument();
		await waitFor(() =>
			expect(screen.getAllByTestId("product-card")).toHaveLength(1),
		);
		const cards = screen.getAllByTestId("product-card");
		for (const card of cards) {
			expect(card).toHaveAttribute("data-show-unrated-message", "true");
		}
	});

	it("shows a search failure without false zero results and recovers only through its retry", async () => {
		let searchAttempts = 0;
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/search")) {
				searchAttempts += 1;
				return searchAttempts === 1
					? Promise.reject(new Error("search unavailable"))
					: Promise.resolve({
							lodgings: [lodgingFixture],
							totalItems: 1,
							catalogItems: 1,
						});
			}
			if (endpoint.startsWith("/lodgings/recommendations"))
				return Promise.resolve(recommendationsPage());
			if (endpoint === "/categories") return Promise.resolve([]);
			return Promise.resolve([]);
		});
		const user = userEvent.setup();
		renderHome({ route: "/?city=La%20Plata" });

		const searchAlert = await screen.findByRole("alert");
		expect(searchAlert).toHaveTextContent("No pudimos realizar la búsqueda.");
		expect(
			screen.queryByRole("link", { name: "Limpiar búsqueda" }),
		).not.toBeInTheDocument();
		expect(searchAlert.closest("section")).not.toHaveAttribute("aria-live");
		expect(searchAlert).not.toHaveTextContent(
			"No pudimos cargar las categorías.",
		);
		expect(
			screen.queryByText(/0 resultados de 0 alojamientos/),
		).not.toBeInTheDocument();

		await user.click(
			within(searchAlert).getByRole("button", { name: "Reintentar" }),
		);
		expect(
			await screen.findByText("1 resultados de 1 alojamientos"),
		).toBeInTheDocument();
		expect(
			screen.queryByText("No pudimos realizar la búsqueda."),
		).not.toBeInTheDocument();
	});

	it("keeps a valid empty search response distinct from a search error", async () => {
		mockGetDefaults({ categoryLodgings: [] });
		renderHome({ route: "/?city=La%20Plata" });

		expect(
			await screen.findByText(
				"Las recomendaciones no usan los filtros de tu búsqueda.",
			),
		).toBeVisible();
		const resultCount = await screen.findByText(
			"0 resultados de 0 alojamientos",
		);
		expect(resultCount.closest("section")).toHaveAttribute(
			"aria-live",
			"polite",
		);
		expect(
			screen.queryByText("No pudimos realizar la búsqueda."),
		).not.toBeInTheDocument();
	});

	it("clears the entire empty search, including dates, category and page", async () => {
		mockGetDefaults({ categoryLodgings: [] });
		const user = userEvent.setup();
		customRender(
			<>
				<Home />
				<SearchSentinel />
			</>,
			{
				route:
					"/?city=Salta&checkIn=2030-01-10&checkOut=2030-01-12&categories=1&page=2",
			},
		);
		expect(
			await screen.findByText("Probá con otra ciudad o cambiá las fechas."),
		).toBeVisible();
		await user.click(screen.getByRole("link", { name: "Limpiar búsqueda" }));
		expect(screen.getByTestId("search-sentinel")).toBeEmptyDOMElement();
		expect(screen.getByRole("combobox", { name: "Ciudad" })).toHaveValue("");
		expect(
			screen.queryByText("Resultados de búsqueda"),
		).not.toBeInTheDocument();
	});

	it("shows a category failure without its empty message and recovers independently", async () => {
		let categoryAttempts = 0;
		get.mockImplementation((endpoint) => {
			if (endpoint === "/categories") {
				categoryAttempts += 1;
				return categoryAttempts === 1
					? Promise.reject(new Error("categories unavailable"))
					: Promise.resolve([categoryFixture]);
			}
			if (endpoint.startsWith("/lodgings/recommendations"))
				return Promise.resolve(recommendationsPage());
			return Promise.resolve([]);
		});
		const user = userEvent.setup();
		renderHome();

		const categoryAlert = await screen.findByRole("alert");
		expect(categoryAlert).toHaveTextContent(
			"No pudimos cargar las categorías.",
		);
		expect(
			screen.queryByText("No hay categorías disponibles."),
		).not.toBeInTheDocument();

		await user.click(
			within(categoryAlert).getByRole("button", { name: "Reintentar" }),
		);
		expect(
			await screen.findByRole("button", { name: /Cabaña/ }),
		).toBeInTheDocument();
		expect(
			screen.queryByText("No pudimos cargar las categorías."),
		).not.toBeInTheDocument();
	});

	it("keeps a successful empty category list distinct from a category error", async () => {
		mockGetDefaults({ categories: [] });
		renderHome();

		expect(
			await screen.findByText("No hay categorías disponibles."),
		).toBeInTheDocument();
		expect(
			screen.queryByText("No pudimos cargar las categorías."),
		).not.toBeInTheDocument();
	});

	it("ignores an old search retry rejection after the query changes", async () => {
		const oldRetry = deferred();
		let oldSearchAttempts = 0;
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/search")) {
				const query = new URL(endpoint, "http://localhost").search;
				if (query === "?city=Vieja") {
					oldSearchAttempts += 1;
					return oldSearchAttempts === 1
						? Promise.reject(new Error("old search failed"))
						: oldRetry.promise;
				}
				return Promise.resolve({
					lodgings: [],
					totalItems: 0,
					catalogItems: 1,
				});
			}
			if (endpoint === "/categories") return Promise.resolve([categoryFixture]);
			if (endpoint.startsWith("/lodgings/recommendations"))
				return Promise.resolve(recommendationsPage());
			return Promise.resolve([]);
		});
		const user = userEvent.setup();
		renderHome({ route: "/?city=Vieja" });

		const searchAlert = await screen.findByRole("alert");
		await user.click(
			within(searchAlert).getByRole("button", { name: "Reintentar" }),
		);
		await user.click(await screen.findByRole("button", { name: /Cabaña/ }));
		expect(
			await screen.findByText("0 resultados de 1 alojamientos"),
		).toBeInTheDocument();

		oldRetry.reject(new Error("old retry failed"));
		await Promise.resolve();
		await Promise.resolve();
		expect(
			screen.queryByText("No pudimos realizar la búsqueda."),
		).not.toBeInTheDocument();
	});

	it("ignores an older category retry result after a later retry succeeds", async () => {
		const firstRetry = deferred();
		let categoryAttempts = 0;
		get.mockImplementation((endpoint) => {
			if (endpoint === "/categories") {
				categoryAttempts += 1;
				if (categoryAttempts === 1) return Promise.reject(new Error("failed"));
				if (categoryAttempts === 2) return firstRetry.promise;
				return Promise.resolve([categoryFixture]);
			}
			if (endpoint.startsWith("/lodgings/recommendations"))
				return Promise.resolve(recommendationsPage());
			return Promise.resolve([]);
		});
		const user = userEvent.setup();
		renderHome();

		const categoryAlert = await screen.findByRole("alert");
		await user.click(
			within(categoryAlert).getByRole("button", { name: "Reintentar" }),
		);
		await user.click(
			within(screen.getByRole("alert")).getByRole("button", {
				name: "Reintentar",
			}),
		);
		expect(
			await screen.findByRole("button", { name: /Cabaña/ }),
		).toBeInTheDocument();

		firstRetry.resolve([{ ...categoryFixture, name: "Categoría vieja" }]);
		await Promise.resolve();
		expect(
			screen.queryByRole("button", { name: /Categoría vieja/ }),
		).not.toBeInTheDocument();
	});
});

describe("Home - search form", () => {
	it("prevents native Escape clearing, closes suggestions, and reopens only after editing", async () => {
		mockGetDefaults();
		const defaults = get.getMockImplementation();
		get.mockImplementation((endpoint) =>
			endpoint.startsWith("/lodgings/cities")
				? Promise.resolve(["Bariloche"])
				: defaults(endpoint),
		);
		const user = userEvent.setup();
		renderHome();
		const input = screen.getByRole("combobox", { name: "Ciudad" });
		await user.type(input, "Ba");
		await screen.findByRole("option", { name: "Bariloche" });
		const event = new KeyboardEvent("keydown", {
			key: "Escape",
			bubbles: true,
			cancelable: true,
		});
		fireEvent(input, event);
		expect(event.defaultPrevented).toBe(true);
		expect(input).toHaveValue("Ba");
		expect(input).toHaveAttribute("aria-expanded", "false");
		await user.keyboard("{ArrowDown}");
		expect(input).toHaveAttribute("aria-expanded", "false");
		await user.type(input, "r");
		expect(
			await screen.findByRole("option", { name: "Bariloche" }),
		).toBeVisible();
	});
	it("renders autocomplete loading and empty statuses from the hook state", async () => {
		mockGetDefaults();
		const pendingCities = deferred();
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/cities")) return pendingCities.promise;
			if (endpoint.startsWith("/lodgings/recommendations"))
				return Promise.resolve(recommendationsPage());
			if (endpoint === "/categories") return Promise.resolve([]);
			return Promise.resolve(null);
		});
		const user = userEvent.setup();
		renderHome();

		await user.type(screen.getByRole("combobox"), "Ba");
		const listbox = await screen.findByRole("listbox", {
			name: "Sugerencias de ciudades",
		});
		expect(listbox).toHaveAttribute("aria-busy", "true");
		expect(screen.getByRole("status")).toHaveTextContent("Buscando...");

		pendingCities.resolve([]);
		expect(await screen.findByText("Sin resultados")).toBeInTheDocument();
		expect(listbox).toHaveAttribute("aria-busy", "false");
	});

	it("supports mouse and keyboard selection with listbox semantics", async () => {
		mockGetDefaults();
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/cities"))
				return Promise.resolve(["Bariloche", "Buenos Aires"]);
			if (endpoint.startsWith("/lodgings/recommendations"))
				return Promise.resolve(recommendationsPage());
			if (endpoint === "/categories") return Promise.resolve([]);
			return Promise.resolve(null);
		});
		const user = userEvent.setup();
		renderHome();
		const input = screen.getByRole("combobox", { name: "Ciudad" });

		await user.type(input, "Ba");
		const listbox = await screen.findByRole("listbox", {
			name: "Sugerencias de ciudades",
		});
		expect(input).toHaveAttribute("aria-expanded", "true");
		expect(input).toHaveAttribute("aria-controls", listbox.id);

		const activeOption = screen.getByRole("option", { name: "Bariloche" });
		fireEvent.mouseEnter(activeOption);
		expect(activeOption).toHaveAttribute("aria-selected", "true");
		expect(input).toHaveAttribute("aria-activedescendant", activeOption.id);

		await user.keyboard("{ArrowDown}");
		expect(
			screen.getByRole("option", { name: "Buenos Aires" }),
		).toHaveAttribute("aria-selected", "true");

		await user.keyboard("{ArrowUp}{Enter}");
		expect(input).toHaveValue("Bariloche");
		expect(input).toHaveAttribute("aria-expanded", "false");

		await user.clear(input);
		await user.type(input, "Bu");
		await screen.findByRole("option", { name: "Buenos Aires" });
		fireEvent.mouseDown(screen.getByRole("option", { name: "Buenos Aires" }));
		expect(input).toHaveValue("Buenos Aires");
	});

	it("keeps accessible search field names after filling the form", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderHome();

		const city = screen.getByRole("combobox", { name: "Ciudad" });
		await user.click(screen.getByRole("textbox", { name: "Check-in" }));
		const checkIn = await screen.findByTestId("datepicker-Check-in");
		const checkOut = await screen.findByTestId("datepicker-Check-out");

		await user.type(city, "Bariloche");
		fireEvent.change(checkIn, { target: { value: "2026-07-10" } });
		fireEvent.change(checkOut, { target: { value: "2026-07-15" } });

		expect(screen.getByRole("combobox", { name: "Ciudad" })).toHaveValue(
			"Bariloche",
		);
		expect(screen.getByRole("textbox", { name: "Check-in" })).toHaveValue(
			"2026-07-10",
		);
		expect(screen.getByRole("textbox", { name: "Check-out" })).toHaveValue(
			"2026-07-15",
		);
	});

	it("defers loading react-datepicker until date field interaction and then applies Spanish locale", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderHome();

		await screen.findByText("Cabaña del Lago");
		expect(screen.queryByTestId("datepicker-Check-in")).not.toBeInTheDocument();

		await user.click(screen.getByRole("textbox", { name: "Check-in" }));

		expect(await screen.findByTestId("datepicker-Check-in")).toHaveAttribute(
			"data-locale",
			"es",
		);
		expect(screen.getByTestId("datepicker-Check-out")).toHaveAttribute(
			"data-locale",
			"es",
		);
		expect(screen.getByTestId("datepicker-Check-in")).toHaveAttribute(
			"data-popper-class",
			"home-datepicker-popper",
		);
	});

	it("requests two visible months in both date pickers once activated", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderHome();

		await screen.findByText("Cabaña del Lago");
		await user.click(screen.getByRole("textbox", { name: "Check-in" }));

		for (const field of ["Check-in", "Check-out"]) {
			expect(await screen.findByTestId(`datepicker-${field}`)).toHaveAttribute(
				"data-months-shown",
				"2",
			);
		}
	});

	it("searches on Home with the city and selected date query params when submitted", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderHome();

		await screen.findByText("Cabaña del Lago");

		await user.type(
			screen.getByRole("combobox", { name: "Ciudad" }),
			"Bariloche",
		);
		await user.click(screen.getByRole("textbox", { name: "Check-in" }));
		fireEvent.change(await screen.findByTestId("datepicker-Check-in"), {
			target: { value: "2026-07-10" },
		});
		fireEvent.change(screen.getByTestId("datepicker-Check-out"), {
			target: { value: "2026-07-15" },
		});
		await user.click(screen.getByRole("button", { name: "Buscar" }));

		await waitFor(() =>
			expect(get).toHaveBeenCalledWith(
				"/lodgings/search?city=Bariloche&checkIn=2026-07-10&checkOut=2026-07-15",
			),
		);
	});

	it("shows a validation error when checkOut is not after checkIn", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderHome();

		await screen.findByText("Cabaña del Lago");

		await user.click(screen.getByRole("textbox", { name: "Check-in" }));
		fireEvent.change(await screen.findByTestId("datepicker-Check-in"), {
			target: { value: "2026-07-10" },
		});
		fireEvent.change(screen.getByTestId("datepicker-Check-out"), {
			target: { value: "2026-07-05" },
		});

		await user.click(screen.getByRole("button", { name: "Buscar" }));

		const errorEl = screen.getByText(
			"La fecha de check-out debe ser posterior al check-in",
		);
		expect(errorEl).toBeInTheDocument();
		expect(errorEl).toHaveAttribute("id", "home-search-error");
		const checkOutInput = screen.getByTestId("datepicker-Check-out");
		expect(checkOutInput).toHaveAttribute("aria-invalid", "true");
		expect(checkOutInput).toHaveAttribute(
			"aria-describedby",
			"home-search-error",
		);
		expect(checkOutInput).toHaveFocus();
	});

	it("wraps the search form in a <search> landmark and exposes search input attributes", async () => {
		mockGetDefaults();
		const { container } = renderHome();

		await screen.findByText("Cabaña del Lago");

		const searchLandmark = container.querySelector("search");
		expect(searchLandmark).toBeInTheDocument();
		expect(searchLandmark).toHaveAttribute("aria-label", "Buscar hospedaje");
		const cityInput = within(searchLandmark).getByRole("combobox", {
			name: "Ciudad",
		});
		expect(cityInput).toHaveAttribute("type", "search");
		expect(cityInput).toHaveAttribute("name", "city");
		expect(cityInput).toHaveAttribute("enterkeyhint", "search");
		expect(cityInput).toHaveAttribute("spellcheck", "false");
	});

	it("shows a validation error when only one date is selected", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		const { unmount } = renderHome();

		await screen.findByText("Cabaña del Lago");

		// Caso 1: Solo check-in
		await user.click(screen.getByRole("textbox", { name: "Check-in" }));
		fireEvent.change(await screen.findByTestId("datepicker-Check-in"), {
			target: { value: "2026-07-10" },
		});
		await user.click(screen.getByRole("button", { name: "Buscar" }));

		expect(
			screen.getByText("Las fechas de entrada y salida deben enviarse juntas"),
		).toBeInTheDocument();
		expect(get).not.toHaveBeenCalledWith(expect.stringContaining("/search"));

		unmount();

		// Caso 2: Solo check-out
		renderHome();
		await screen.findByText("Cabaña del Lago");

		await user.click(screen.getByRole("textbox", { name: "Check-out" }));
		fireEvent.change(await screen.findByTestId("datepicker-Check-out"), {
			target: { value: "2026-07-15" },
		});
		await user.click(screen.getByRole("button", { name: "Buscar" }));

		expect(
			screen.getByText("Las fechas de entrada y salida deben enviarse juntas"),
		).toBeInTheDocument();
		expect(get).not.toHaveBeenCalledWith(expect.stringContaining("/search"));
	});

	it("serializes dates using local year-month-day without UTC shift", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderHome();

		await screen.findByText("Cabaña del Lago");

		const testDateIn = new Date(2026, 6, 10, 0, 0, 0); // July 10, 2026 local
		const testDateOut = new Date(2026, 6, 15, 0, 0, 0); // July 15, 2026 local

		await user.click(screen.getByRole("textbox", { name: "Check-in" }));
		fireEvent.change(await screen.findByTestId("datepicker-Check-in"), {
			target: { value: testDateIn },
		});
		fireEvent.change(screen.getByTestId("datepicker-Check-out"), {
			target: { value: testDateOut },
		});

		await user.click(screen.getByRole("button", { name: "Buscar" }));

		await waitFor(() =>
			expect(get).toHaveBeenCalledWith(
				expect.stringContaining("checkIn=2026-07-10&checkOut=2026-07-15"),
			),
		);
	});
});

describe("Home - pagination", () => {
	it("paginates search results while preserving filters and resets the page when a filter changes", async () => {
		const firstPageLodging = {
			...lodgingFixture,
			id: 31,
			name: "Alojamiento página 1",
		};
		const secondPageLodging = {
			...lodgingFixture,
			id: 32,
			name: "Alojamiento página 2",
		};
		const requestedSearches = [];
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/search")) {
				const url = new URL(endpoint, "http://localhost");
				requestedSearches.push(url);
				const requestedPage = Number(url.searchParams.get("page") || 0);
				return Promise.resolve({
					lodgings: [
						requestedPage === 1 ? secondPageLodging : firstPageLodging,
					],
					currentPage: requestedPage,
					totalItems: 10,
					totalPages: 2,
					catalogItems: 38,
				});
			}
			if (endpoint.startsWith("/lodgings/recommendations"))
				return Promise.resolve(recommendationsPage());
			if (endpoint === "/categories") return Promise.resolve([categoryFixture]);
			return Promise.resolve([]);
		});
		const user = userEvent.setup();
		renderHome({
			route: "/?city=Bariloche&checkIn=2026-12-17&checkOut=2026-12-20",
		});

		expect(await screen.findByText("Alojamiento página 1")).toBeInTheDocument();
		expect(
			screen.getByText("10 resultados de 38 alojamientos"),
		).toBeInTheDocument();
		const pagination = () =>
			screen.getByRole("navigation", {
				name: "Paginación de resultados de búsqueda",
			});
		expect(within(pagination()).getByText(/Página/)).toHaveTextContent(
			"Página 1 de 2",
		);

		await user.click(
			within(pagination()).getByRole("button", { name: "Siguiente" }),
		);
		expect(await screen.findByText("Alojamiento página 2")).toBeInTheDocument();
		expect(screen.queryByText("Alojamiento página 1")).not.toBeInTheDocument();
		expect(within(pagination()).getByText(/Página/)).toHaveTextContent(
			"Página 2 de 2",
		);
		const pageOneSearch = requestedSearches[requestedSearches.length - 1];
		expect(pageOneSearch.searchParams.get("city")).toBe("Bariloche");
		expect(pageOneSearch.searchParams.get("checkIn")).toBe("2026-12-17");
		expect(pageOneSearch.searchParams.get("checkOut")).toBe("2026-12-20");
		expect(pageOneSearch.searchParams.get("page")).toBe("1");

		await user.click(
			within(pagination()).getByRole("button", { name: "Anterior" }),
		);
		expect(await screen.findByText("Alojamiento página 1")).toBeInTheDocument();
		const pageZeroSearch = requestedSearches[requestedSearches.length - 1];
		expect(pageZeroSearch.searchParams.get("page")).toBeNull();

		await user.click(
			within(pagination()).getByRole("button", { name: "Siguiente" }),
		);
		expect(await screen.findByText("Alojamiento página 2")).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: /Cabaña/ }));
		expect(await screen.findByText("Alojamiento página 1")).toBeInTheDocument();
		const filteredSearch = requestedSearches[requestedSearches.length - 1];
		expect(filteredSearch.searchParams.get("city")).toBe("Bariloche");
		expect(filteredSearch.searchParams.get("checkIn")).toBe("2026-12-17");
		expect(filteredSearch.searchParams.get("checkOut")).toBe("2026-12-20");
		expect(filteredSearch.searchParams.get("categories")).toBe("1");
		expect(filteredSearch.searchParams.get("page")).toBeNull();
	});

	it("wires the first and last page controls to the recommendation hook", async () => {
		mockGetDefaults({
			recommendations: recommendationsPage({ totalPages: 3 }),
		});
		const user = userEvent.setup();
		renderHome();

		await screen.findByText("Cabaña del Lago");
		await user.click(screen.getByRole("button", { name: "Última" }));
		await waitFor(() =>
			expect(get).toHaveBeenCalledWith(expect.stringContaining("page=2")),
		);

		await user.click(screen.getByRole("button", { name: "Inicio" }));
		await waitFor(() =>
			expect(get).toHaveBeenCalledWith(expect.stringContaining("page=0")),
		);
	});

	it("enables Siguiente on page 0 and disables it after reaching the last page", async () => {
		mockGetDefaults({
			recommendations: recommendationsPage({ totalPages: 2 }),
		});
		const user = userEvent.setup();
		renderHome();

		await screen.findByText("Cabaña del Lago");

		const nextBtn = screen.getByRole("button", { name: "Siguiente" });
		expect(nextBtn).not.toBeDisabled();

		await user.click(nextBtn);

		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Siguiente" })).toBeDisabled(),
		);
	});
});

describe("Home - favorites", () => {
	it("shares loaded favorites and toggles between search results and recommendations", async () => {
		mockGetDefaults({ favorites: [lodgingFixture] });
		const user = userEvent.setup();
		renderHome({ route: "/?city=Bariloche" });

		await screen.findByRole("heading", { name: "Resultados de búsqueda" });
		const searchCard = screen.getByTestId("product-card");
		await waitFor(() =>
			expect(searchCard).toHaveAttribute("data-favorite", "true"),
		);
		await user.click(
			within(searchCard).getByRole("button", { name: "Toggle favorite" }),
		);
		expect(searchCard).toHaveAttribute("data-favorite", "false");
		await user.click(screen.getByRole("link", { name: "Ver todos" }));
		const recommendationCard = await screen.findByTestId("product-card");
		expect(recommendationCard).toHaveAttribute("data-favorite", "false");
		await user.click(
			within(recommendationCard).getByRole("button", {
				name: "Toggle favorite",
			}),
		);
		expect(recommendationCard).toHaveAttribute("data-favorite", "true");
		await user.click(screen.getByRole("link", { name: "Bariloche" }));
		expect(await screen.findByTestId("product-card")).toHaveAttribute(
			"data-favorite",
			"true",
		);
	});

	it("fetches favorites when the user is logged in", async () => {
		mockGetDefaults();
		renderHome();

		await screen.findByText("Cabaña del Lago");

		expect(get).toHaveBeenCalledWith("/favorites");
	});

	it("does not fetch favorites when the user is logged out", async () => {
		mockGetDefaults();
		renderHome({ authValue: null });

		await screen.findByText("Cabaña del Lago");

		expect(get).not.toHaveBeenCalledWith("/favorites");
	});

	it("wires loaded favorite state and card toggle callbacks", async () => {
		mockGetDefaults({ favorites: [lodgingFixture] });
		const user = userEvent.setup();
		renderHome();

		const card = await screen.findByTestId("product-card");
		await waitFor(() => expect(card).toHaveAttribute("data-favorite", "true"));

		await user.click(screen.getByRole("button", { name: "Toggle favorite" }));

		expect(card).toHaveAttribute("data-favorite", "false");
		await user.click(screen.getByRole("button", { name: "Toggle favorite" }));
		expect(card).toHaveAttribute("data-favorite", "true");
	});
});

describe("Home - visitor accessibility contract", () => {
	it("announces an invalid date range as an accessible error", async () => {
		mockGetDefaults();
		const user = userEvent.setup();
		renderHome();

		await screen.findByText("Cabaña del Lago");
		await user.click(screen.getByRole("textbox", { name: "Check-in" }));
		fireEvent.change(await screen.findByTestId("datepicker-Check-in"), {
			target: { value: "2026-07-10" },
		});
		fireEvent.change(screen.getByTestId("datepicker-Check-out"), {
			target: { value: "2026-07-05" },
		});

		await user.click(screen.getByRole("button", { name: "Buscar" }));

		expect(screen.getByRole("alert")).toHaveTextContent(
			"La fecha de check-out debe ser posterior al check-in",
		);
	});

	it("defines a tokenized, narrow-viewport search surface with visible focus", () => {
		const css = readFileSync("src/pages/Home/Home.css", "utf8");

		expect(css).toMatch(/--home-search-surface:/);
		expect(css).toMatch(/\.search-card input:focus-visible/);
		expect(css).toMatch(/@media \(max-width: 360px\)/);
		expect(css).toMatch(/\.search-card input[\s\S]*?min-height: 48px/);
	});

	it("aligns the search results heading with H2 tokens and left-aligns category chips", () => {
		const css = readFileSync("src/pages/Home/Home.css", "utf8");

		expect(css).toMatch(
			/\.search-results \.section-header h2\s*\{[^}]*font-size:\s*var\(--type-h2-size\)[^}]*font-weight:\s*var\(--type-h2-weight\)[^}]*line-height:\s*var\(--type-h2-line-height\)[^}]*color:\s*var\(--secondary\)/,
		);
		expect(css).toMatch(
			/\.category-list\s*\{[^}]*justify-content:\s*flex-start/,
		);
	});

	it("renders an informative search description paragraph under the title (US 22)", () => {
		mockGetDefaults();
		renderHome();

		expect(
			screen.getByText(
				"Elegí tu destino y fechas para encontrar las mejores opciones.",
			),
		).toBeInTheDocument();
	});

	it("assigns imagePriority high to the first card, eager to the first row, and lazy to the rest in recommendations", async () => {
		const sixLodgings = Array.from({ length: 6 }, (_, i) => ({
			...lodgingFixture,
			id: i + 1,
			name: `Hospedaje ${i + 1}`,
		}));
		mockGetDefaults({
			recommendations: recommendationsPage({ lodgings: sixLodgings }),
		});
		renderHome();

		await screen.findByText("Hospedaje 1");
		const cards = screen.getAllByTestId("product-card");
		expect(
			cards.map((card) => card.getAttribute("data-image-priority")),
		).toEqual(["high", "eager", "eager", "eager", "lazy", "lazy"]);
	});

	it("assigns imagePriority high to the first card, eager to the first row, and lazy to the rest in search results", async () => {
		const sixLodgings = Array.from({ length: 6 }, (_, i) => ({
			...lodgingFixture,
			id: i + 1,
			name: `Resultado ${i + 1}`,
		}));
		mockGetDefaults({
			recommendations: recommendationsPage({ lodgings: [] }),
			categoryLodgings: sixLodgings,
		});
		renderHome({ route: "/?city=Bariloche" });

		await screen.findByText("Resultado 1");
		const searchSection = screen
			.getByRole("heading", { name: "Resultados de búsqueda" })
			.closest("section");
		const cards = within(searchSection).getAllByTestId("product-card");
		expect(
			cards.map((card) => card.getAttribute("data-image-priority")),
		).toEqual(["high", "eager", "eager", "eager", "lazy", "lazy"]);
	});

	it("renders the Bariloche hero postcard with responsive srcSet, sizes, and high fetchPriority", () => {
		mockGetDefaults();
		renderHome();

		const hero = screen.getByRole("img", {
			name: "Cabaña junto al lago en Bariloche al atardecer",
		});
		expect(hero).toHaveAttribute("fetchpriority", "high");
		expect(hero.getAttribute("srcset")).toContain("640w");
		expect(hero.getAttribute("srcset")).toContain("1280w");
		expect(hero).toHaveAttribute("sizes", "(max-width: 900px) 100vw, 55vw");
	});

	it("navigates directly to Cabaña del Lago detail when clicking the hero postcard", async () => {
		get.mockImplementation(async (url) => {
			if (url.startsWith("/categories")) return [];
			if (url.startsWith("/lodgings/recommendations")) {
				return {
					lodgings: [
						{
							id: 1,
							name: "Hotel Central",
							city: "Buenos Aires",
							country: "Argentina",
						},
					],
					totalItems: 1,
					totalPages: 1,
					currentPage: 0,
				};
			}
			if (url === "/lodgings/search?city=Bariloche&size=50") {
				return {
					lodgings: [
						{ id: 2, name: "Cabaña Los Arrayanes", city: "Bariloche" },
						{ id: 5, name: "Cabaña del Lago", city: "Bariloche" },
					],
					totalItems: 2,
					totalPages: 1,
					currentPage: 0,
				};
			}
			return [];
		});
		const user = userEvent.setup();
		customRender(
			<Routes>
				<Route path="/" element={<Home />} />
				<Route
					path="/lodgings/:id"
					element={<div>Detalle alojamiento 5</div>}
				/>
			</Routes>,
		);

		await screen.findByText("Hotel Central");
		const postcardLink = screen.getByRole("link", {
			name: "Cabaña del Lago · Bariloche Ver alojamiento",
		});

		await user.hover(postcardLink);
		expect(get).not.toHaveBeenCalledWith(
			"/lodgings/search?city=Bariloche&size=50",
		);

		await user.click(postcardLink);

		expect(await screen.findByText("Detalle alojamiento 5")).toBeVisible();
		expect(get).toHaveBeenCalledWith("/lodgings/search?city=Bariloche&size=50");
	});

	it("falls back to Bariloche search results when the featured postcard lodging is unavailable", async () => {
		get.mockImplementation(async (url) => {
			if (url.startsWith("/categories")) return [];
			if (url.startsWith("/lodgings/recommendations")) {
				return {
					lodgings: [
						{
							id: 1,
							name: "Hotel Central",
							city: "Buenos Aires",
							country: "Argentina",
						},
					],
					totalItems: 1,
					totalPages: 1,
					currentPage: 0,
				};
			}
			if (url === "/lodgings/search?city=Bariloche&size=50") {
				return { lodgings: [], totalItems: 0, totalPages: 0, currentPage: 0 };
			}
			if (url.startsWith("/lodgings/search")) {
				return { lodgings: [], totalItems: 0, totalPages: 0, currentPage: 0 };
			}
			return [];
		});
		const user = userEvent.setup();
		renderHome();

		await screen.findByText("Hotel Central");
		const postcardLink = screen.getByRole("link", {
			name: "Cabaña del Lago · Bariloche Ver alojamiento",
		});

		await user.hover(postcardLink);
		expect(get).not.toHaveBeenCalledWith(
			"/lodgings/search?city=Bariloche&size=50",
		);

		await user.click(postcardLink);

		await waitFor(() => {
			expect(get).toHaveBeenCalledWith("/lodgings/search?city=Bariloche");
		});
	});

	it("uses format/example placeholders rather than repeating visible search labels", () => {
		mockGetDefaults();
		renderHome();

		expect(screen.getByRole("combobox", { name: "Ciudad" })).toHaveAttribute(
			"placeholder",
			"Ej. Bariloche",
		);
		expect(screen.getByRole("textbox", { name: "Check-in" })).toHaveAttribute(
			"placeholder",
			"dd/mm/aaaa",
		);
		expect(screen.getByRole("textbox", { name: "Check-out" })).toHaveAttribute(
			"placeholder",
			"dd/mm/aaaa",
		);
	});
});
