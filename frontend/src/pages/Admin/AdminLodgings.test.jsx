import {
	customRender,
	screen,
	userEvent,
	waitFor,
} from "../../test/test-utils";
import AdminLodgings from "./AdminLodgings";
import { get, post, put, del, postMultipart } from "../../services/api";

vi.mock("../../services/api");

const lodgingFixture = (overrides = {}) => ({
	id: 1,
	name: "Cabaña del Lago",
	description: "Una cabaña con vista al lago.",
	address: "Ruta 40 km 5",
	city: "Bariloche",
	country: "Argentina",
	phoneNumber: "1122334455",
	email: "contacto@cabana.com",
	pricePerNight: 30000,
	maxGuests: 4,
	categoryId: 1,
	features: [],
	policies: [],
	imageUrls: ["https://example.com/foto1.jpg"],
	...overrides,
});

// AdminLodgings fires 4 independent GET effects on mount: /lodgings/admin
// (the server-paginated table data), plus /categories, /features, /policies
// (modal dropdown/checkbox data). Branch by endpoint so each test only
// overrides what it cares about — same pattern as Home.test.jsx.
function pageResponse(items, overrides = {}) {
	return {
		items,
		currentPage: 0,
		totalItems: items.length,
		totalPages: items.length > 0 ? 1 : 0,
		...overrides,
	};
}

function deferred() {
	let resolve;
	let reject;
	const promise = new Promise((promiseResolve, promiseReject) => {
		resolve = promiseResolve;
		reject = promiseReject;
	});
	return { promise, resolve, reject };
}

function mockGetDefaults({
	lodgings = [lodgingFixture()],
	categories = [],
	features = [],
	policies = [],
	page = {},
} = {}) {
	get.mockImplementation((endpoint) => {
		if (endpoint.startsWith("/lodgings/admin"))
			return Promise.resolve(pageResponse(lodgings, page));
		if (endpoint === "/categories") return Promise.resolve(categories);
		if (endpoint === "/features") return Promise.resolve(features);
		if (endpoint === "/policies") return Promise.resolve(policies);
		return Promise.resolve(null);
	});
}

function renderAdminLodgings(options) {
	return customRender(<AdminLodgings />, options);
}

describe("AdminLodgings - listing", () => {
	it("labels the product list with its required columns", async () => {
		mockGetDefaults();
		renderAdminLodgings();

		await screen.findByText("Cabaña del Lago");
		expect(
			screen.getByRole("heading", { name: "Lista de productos" }),
		).toBeInTheDocument();
		expect(screen.getAllByRole("columnheader")).toHaveLength(3);
		expect(
			screen.getByRole("columnheader", { name: /Id/ }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("columnheader", { name: /Nombre/ }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("columnheader", { name: "Acciones" }),
		).toBeInTheDocument();
	});

	it("wraps the lodgings table in a keyboard-scrollable named region", async () => {
		mockGetDefaults();
		renderAdminLodgings();

		await screen.findByText("Cabaña del Lago");
		const region = screen.getByRole("region", {
			name: "Tabla de alojamientos",
		});
		expect(region).toHaveAttribute("tabindex", "0");
		expect(region.querySelector("table")).toBeInTheDocument();
	});

	it("wraps the lodgings search bar in a <search> landmark with mobile search attributes", async () => {
		mockGetDefaults();
		const { container } = renderAdminLodgings();

		await screen.findByText("Cabaña del Lago");
		const searchLandmark = container.querySelector("search");
		expect(searchLandmark).toBeInTheDocument();
		expect(searchLandmark).toHaveAttribute(
			"aria-label",
			"Filtrar alojamientos",
		);

		const searchInput = screen.getByLabelText("Buscar alojamientos");
		expect(searchLandmark).toContainElement(searchInput);
		expect(searchInput).toHaveAttribute("type", "search");
		expect(searchInput).toHaveAttribute("name", "search");
		expect(searchInput).toHaveAttribute("enterkeyhint", "search");
		expect(searchInput).toHaveAttribute("spellcheck", "false");
	});

	it("renders the empty state when there are no lodgings", async () => {
		mockGetDefaults({ lodgings: [] });
		renderAdminLodgings();

		expect(
			await screen.findByText(
				"No hay alojamientos cargados todavía. ¡Agregá el primero!",
			),
		).toBeInTheDocument();
	});

	it("shows a retryable error instead of the empty state when the lodging request fails", async () => {
		mockGetDefaults();
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/admin")) {
				return Promise.reject(
					new Error("No se pudieron cargar los alojamientos"),
				);
			}
			return Promise.resolve([]);
		});
		renderAdminLodgings();

		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("No pudimos cargar los alojamientos.");
		expect(alert).toHaveClass("admin-load-error");
		const retryBtn = screen.getByRole("button", { name: "Reintentar" });
		expect(retryBtn).toBeInTheDocument();
		expect(retryBtn).toHaveAttribute("type", "button");
		expect(
			screen.queryByText(
				"No hay alojamientos cargados todavía. ¡Agregá el primero!",
			),
		).not.toBeInTheDocument();
	});

	it("keeps the latest successful search results when an earlier request rejects", async () => {
		const initialRequest = deferred();
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/admin")) {
				const params = new URLSearchParams(endpoint.split("?")[1]);
				return params.get("q")
					? Promise.resolve(
							pageResponse([lodgingFixture({ name: "Lago Azul" })]),
						)
					: initialRequest.promise;
			}
			return Promise.resolve([]);
		});
		const user = userEvent.setup();
		renderAdminLodgings();

		await user.type(screen.getByLabelText("Buscar alojamientos"), "lago");

		expect(await screen.findByText("Lago Azul")).toBeInTheDocument();
		initialRequest.reject(new Error("Initial request failed"));
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(screen.getByText("Lago Azul")).toBeInTheDocument();
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
	});

	it("retries the failed lodging request with the current listing parameters", async () => {
		let lodgingRequests = 0;
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/admin")) {
				lodgingRequests += 1;
				return lodgingRequests === 1
					? Promise.reject(new Error("No se pudieron cargar los alojamientos"))
					: Promise.resolve(pageResponse([lodgingFixture()]));
			}
			return Promise.resolve([]);
		});
		const user = userEvent.setup();
		renderAdminLodgings();

		await screen.findByRole("alert");
		await user.click(screen.getByRole("button", { name: "Reintentar" }));

		expect(await screen.findByText("Cabaña del Lago")).toBeInTheDocument();
		expect(
			get.mock.calls
				.filter(([endpoint]) => endpoint.startsWith("/lodgings/admin"))
				.map(([endpoint]) => endpoint),
		).toEqual([
			"/lodgings/admin?page=0&size=10&sort=id&direction=asc",
			"/lodgings/admin?page=0&size=10&sort=id&direction=asc",
		]);
	});

	it("renders a row per lodging with its name", async () => {
		mockGetDefaults({
			lodgings: [
				lodgingFixture({ id: 1, name: "Cabaña del Lago" }),
				lodgingFixture({
					id: 2,
					name: "Hotel Centro",
					description: "En el centro de la ciudad.",
				}),
			],
		});
		renderAdminLodgings();

		expect(await screen.findByText("Cabaña del Lago")).toBeInTheDocument();
		expect(screen.getByText("Hotel Centro")).toBeInTheDocument();
	});

	it("fetches a server-paginated lodging page on mount", async () => {
		mockGetDefaults();
		renderAdminLodgings();

		await screen.findByText("Cabaña del Lago");
		expect(get).toHaveBeenCalledWith(
			"/lodgings/admin?page=0&size=10&sort=id&direction=asc",
		);
	});

	it("fetches the next server page when pagination changes", async () => {
		mockGetDefaults({ page: { totalPages: 2 } });
		const user = userEvent.setup();
		renderAdminLodgings();

		await screen.findByText("Cabaña del Lago");
		await user.click(screen.getByRole("button", { name: "Siguiente" }));

		await waitFor(() => {
			expect(get).toHaveBeenCalledWith(
				"/lodgings/admin?page=1&size=10&sort=id&direction=asc",
			);
		});
	});

	it("refetches the last valid page when the current server page becomes empty", async () => {
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/admin")) {
				const params = new URLSearchParams(endpoint.split("?")[1]);
				if (params.get("page") === "1") {
					return Promise.resolve(
						pageResponse([], { currentPage: 1, totalItems: 10, totalPages: 1 }),
					);
				}
				return Promise.resolve(
					pageResponse([lodgingFixture()], { totalPages: 2 }),
				);
			}
			if (endpoint === "/categories") return Promise.resolve([]);
			if (endpoint === "/features") return Promise.resolve([]);
			if (endpoint === "/policies") return Promise.resolve([]);
			return Promise.resolve(null);
		});
		const user = userEvent.setup();
		renderAdminLodgings();

		await screen.findByText("Cabaña del Lago");
		await user.click(screen.getByRole("button", { name: "Siguiente" }));

		await waitFor(() => {
			expect(get).toHaveBeenCalledWith(
				"/lodgings/admin?page=1&size=10&sort=id&direction=asc",
			);
		});
		await waitFor(() => {
			expect(
				get.mock.calls.filter(
					([endpoint]) =>
						endpoint === "/lodgings/admin?page=0&size=10&sort=id&direction=asc",
				),
			).toHaveLength(2);
		});
	});

	it("fetches and renders sorted server data when a sortable header is clicked", async () => {
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/admin")) {
				const params = new URLSearchParams(endpoint.split("?")[1]);
				if (params.get("sort") === "name") {
					return Promise.resolve(
						pageResponse([
							lodgingFixture({
								id: 2,
								name: "Apart Hotel Sur",
								description: "Resultado ordenado por nombre.",
							}),
						]),
					);
				}
				return Promise.resolve(pageResponse([lodgingFixture()]));
			}
			if (endpoint === "/categories") return Promise.resolve([]);
			if (endpoint === "/features") return Promise.resolve([]);
			if (endpoint === "/policies") return Promise.resolve([]);
			return Promise.resolve(null);
		});
		const user = userEvent.setup();
		renderAdminLodgings();

		await screen.findByText("Cabaña del Lago");
		await user.click(screen.getByRole("columnheader", { name: /Nombre/ }));

		await waitFor(() => {
			expect(get).toHaveBeenCalledWith(
				"/lodgings/admin?page=0&size=10&sort=name&direction=asc",
			);
		});
		expect(await screen.findByText("Apart Hotel Sur")).toBeInTheDocument();
		expect(screen.queryByText("Cabaña del Lago")).not.toBeInTheDocument();
	});

	it("fetches and renders a searched server page and resets to the first page", async () => {
		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/admin")) {
				const params = new URLSearchParams(endpoint.split("?")[1]);
				if (params.get("q")) {
					return Promise.resolve(
						pageResponse([
							lodgingFixture({
								id: 3,
								name: "Lago Azul",
								description: "Resultado filtrado por búsqueda.",
							}),
						]),
					);
				}
				if (params.get("page") === "1") {
					return Promise.resolve(
						pageResponse(
							[
								lodgingFixture({
									id: 2,
									name: "Hotel Centro",
									description: "Segunda página sin filtrar.",
								}),
							],
							{ currentPage: 1, totalItems: 20, totalPages: 2 },
						),
					);
				}
				return Promise.resolve(
					pageResponse([lodgingFixture()], { totalItems: 20, totalPages: 2 }),
				);
			}
			if (endpoint === "/categories") return Promise.resolve([]);
			if (endpoint === "/features") return Promise.resolve([]);
			if (endpoint === "/policies") return Promise.resolve([]);
			return Promise.resolve(null);
		});
		const user = userEvent.setup();
		renderAdminLodgings();

		await screen.findByText("Cabaña del Lago");
		await user.click(screen.getByRole("button", { name: "Siguiente" }));
		await screen.findByText("Hotel Centro");
		await user.type(screen.getByLabelText("Buscar alojamientos"), "lago");

		await waitFor(() => {
			expect(get).toHaveBeenCalledWith(
				"/lodgings/admin?page=0&size=10&sort=id&direction=asc&q=lago",
			);
		});
		expect(await screen.findByText("Lago Azul")).toBeInTheDocument();
		expect(screen.queryByText("Hotel Centro")).not.toBeInTheDocument();
	});
});

describe("AdminLodgings - create", () => {
	it("opens the modal in create mode when clicking the add button", async () => {
		mockGetDefaults({ lodgings: [] });
		const user = userEvent.setup();
		renderAdminLodgings();

		await screen.findByText(
			"No hay alojamientos cargados todavía. ¡Agregá el primero!",
		);
		await user.click(screen.getByTestId("admin-add-btn"));

		expect(screen.getByTestId("admin-modal")).toBeInTheDocument();
		expect(
			screen.getByRole("heading", { name: "Nuevo alojamiento" }),
		).toBeInTheDocument();
		expect(screen.getByTestId("field-name")).toHaveValue("");
	});

	it("shows inline required-field errors and makes no request when submitting empty", async () => {
		mockGetDefaults({ lodgings: [] });
		const user = userEvent.setup();
		renderAdminLodgings();

		await screen.findByText(
			"No hay alojamientos cargados todavía. ¡Agregá el primero!",
		);
		await user.click(screen.getByTestId("admin-add-btn"));
		await user.click(screen.getByTestId("admin-save-btn"));

		expect(await screen.findByTestId("error-name")).toHaveTextContent(
			"El nombre es obligatorio",
		);
		expect(screen.getByTestId("error-email")).toHaveTextContent(
			"El email es obligatorio",
		);
		expect(post).not.toHaveBeenCalled();
	});

	it("submits the form and refreshes the list on success", async () => {
		mockGetDefaults({ lodgings: [] });
		post.mockResolvedValue(lodgingFixture());
		const user = userEvent.setup();
		renderAdminLodgings();

		await screen.findByText(
			"No hay alojamientos cargados todavía. ¡Agregá el primero!",
		);
		await user.click(screen.getByTestId("admin-add-btn"));

		await user.type(screen.getByTestId("field-name"), "Cabaña del Lago");
		await user.type(screen.getByTestId("field-email"), "contacto@cabana.com");
		await user.type(
			screen.getByTestId("field-description"),
			"Una cabaña con vista al lago.",
		);
		await user.type(screen.getByTestId("field-address"), "Ruta 40 km 5");
		await user.type(screen.getByTestId("field-city"), "Bariloche");
		await user.type(screen.getByTestId("field-country"), "Argentina");
		await user.type(screen.getByTestId("field-phoneNumber"), "1122334455");
		await user.type(screen.getByTestId("field-pricePerNight"), "30000");
		await user.type(screen.getByTestId("field-maxGuests"), "4");

		// Upload image to fulfill required image validation
		postMultipart.mockResolvedValueOnce({
			url: "https://example.com/foto1.jpg",
		});
		const file = new File(["fake-image"], "photo.png", { type: "image/png" });
		await user.upload(screen.getByLabelText(/URLs de imágenes/i), file);
		await screen.findByAltText("Imagen 1");

		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/admin"))
				return Promise.resolve(pageResponse([lodgingFixture()]));
			return Promise.resolve([]);
		});

		await user.click(screen.getByTestId("admin-save-btn"));

		expect(post).toHaveBeenCalledWith(
			"/lodgings",
			expect.objectContaining({
				name: "Cabaña del Lago",
				email: "contacto@cabana.com",
			}),
		);

		await waitFor(() => {
			expect(screen.queryByTestId("admin-modal")).not.toBeInTheDocument();
		});
		expect(await screen.findByText("Cabaña del Lago")).toBeInTheDocument();
	});
});

describe("AdminLodgings - edit", () => {
	it("opens the modal pre-filled with the selected lodging's data", async () => {
		mockGetDefaults({
			lodgings: [lodgingFixture({ id: 1, name: "Cabaña del Lago" })],
		});
		const user = userEvent.setup();
		renderAdminLodgings();

		await screen.findByText("Cabaña del Lago");
		await user.click(screen.getByTestId("row-edit-btn"));

		expect(
			screen.getByRole("heading", { name: "Editar alojamiento" }),
		).toBeInTheDocument();
		expect(screen.getByTestId("field-name")).toHaveValue("Cabaña del Lago");
		expect(screen.getByTestId("field-email")).toHaveValue(
			"contacto@cabana.com",
		);
	});

	it("shows an inline form error (not an alert) when the update request rejects", async () => {
		mockGetDefaults({
			lodgings: [lodgingFixture({ id: 1, name: "Cabaña del Lago" })],
		});
		put.mockRejectedValue(new Error("No se pudo actualizar"));
		const user = userEvent.setup();
		renderAdminLodgings();

		await screen.findByText("Cabaña del Lago");
		await user.click(screen.getByTestId("row-edit-btn"));
		await user.click(screen.getByTestId("admin-save-btn"));

		// SUSPICIOUS: AdminLodgings surfaces save failures as an inline
		// `.form-error` string inside the modal, while AdminUsers (same PR) uses
		// a blocking window.alert for its own failure path — the two Admin CRUD
		// screens use different, inconsistent error UX. Asserted as-is per spec
		// Risks; not unified here (no production change in this change).
		expect(
			await screen.findByText("No se pudo actualizar"),
		).toBeInTheDocument();
		expect(screen.getByTestId("admin-modal")).toBeInTheDocument();
	});

	it("asks for confirm-cancel when there are unsaved changes and keeps the modal open on dismiss", async () => {
		mockGetDefaults({
			lodgings: [lodgingFixture({ id: 1, name: "Cabaña del Lago" })],
		});
		const user = userEvent.setup();
		renderAdminLodgings();

		await screen.findByText("Cabaña del Lago");
		await user.click(screen.getByTestId("row-edit-btn"));

		await user.clear(screen.getByTestId("field-name"));
		await user.type(screen.getByTestId("field-name"), "Cabaña Renovada");
		await user.click(screen.getByTestId("admin-cancel-btn"));

		expect(screen.getByTestId("confirm-cancel")).toBeInTheDocument();

		await user.click(screen.getByTestId("confirm-cancel-no"));

		expect(screen.queryByTestId("confirm-cancel")).not.toBeInTheDocument();
		expect(screen.getByTestId("admin-modal")).toBeInTheDocument();
	});
});

describe("AdminLodgings - delete", () => {
	it("shows the confirm dialog and calls DELETE /lodgings/:id on accept, then refreshes the list", async () => {
		mockGetDefaults({
			lodgings: [lodgingFixture({ id: 1, name: "Cabaña del Lago" })],
		});
		del.mockResolvedValue({});
		const user = userEvent.setup();
		renderAdminLodgings();

		await screen.findByText("Cabaña del Lago");
		await user.click(screen.getByTestId("row-delete-btn"));

		expect(screen.getByTestId("confirm-delete")).toHaveTextContent(
			'¿Eliminar el alojamiento "Cabaña del Lago"?',
		);

		get.mockImplementation((endpoint) => {
			if (endpoint.startsWith("/lodgings/admin"))
				return Promise.resolve(pageResponse([]));
			return Promise.resolve([]);
		});

		await user.click(screen.getByTestId("confirm-delete-yes"));

		expect(del).toHaveBeenCalledWith("/lodgings/1");
		await waitFor(() => {
			expect(screen.queryByTestId("confirm-delete")).not.toBeInTheDocument();
		});
		expect(
			await screen.findByText(
				"No hay alojamientos cargados todavía. ¡Agregá el primero!",
			),
		).toBeInTheDocument();
	});

	it("makes no DELETE request when the confirmation is dismissed", async () => {
		mockGetDefaults({
			lodgings: [lodgingFixture({ id: 1, name: "Cabaña del Lago" })],
		});
		const user = userEvent.setup();
		renderAdminLodgings();

		await screen.findByText("Cabaña del Lago");
		await user.click(screen.getByTestId("row-delete-btn"));
		await user.click(screen.getByTestId("confirm-delete-no"));

		expect(screen.queryByTestId("confirm-delete")).not.toBeInTheDocument();
		expect(del).not.toHaveBeenCalled();
		expect(screen.getByText("Cabaña del Lago")).toBeInTheDocument();
	});

	it("shows error alert when delete fails and dismisses confirmation dialog", async () => {
		mockGetDefaults({
			lodgings: [lodgingFixture({ id: 1, name: "Cabaña del Lago" })],
		});
		del.mockRejectedValue(
			new Error(
				"No se puede eliminar el alojamiento porque tiene reservas asociadas.",
			),
		);
		const user = userEvent.setup();
		renderAdminLodgings();

		await screen.findByText("Cabaña del Lago");
		await user.click(screen.getByTestId("row-delete-btn"));
		await user.click(screen.getByTestId("confirm-delete-yes"));

		expect(del).toHaveBeenCalledWith("/lodgings/1");
		await waitFor(() => {
			expect(screen.queryByTestId("confirm-delete")).not.toBeInTheDocument();
		});
		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent(
			"No se puede eliminar el alojamiento porque tiene reservas asociadas.",
		);
	});
});
