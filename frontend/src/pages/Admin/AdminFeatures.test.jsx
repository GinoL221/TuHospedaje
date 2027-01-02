import {
	customRender,
	fireEvent,
	screen,
	userEvent,
	waitFor,
} from "../../test/test-utils";
import AdminFeatures from "./AdminFeatures";
import { get, post, put, del } from "../../services/api";

vi.mock("../../services/api");

const featureFixture = (overrides = {}) => ({
	id: 1,
	name: "WiFi",
	icon: "fa-solid fa-wifi",
	...overrides,
});

function renderAdminFeatures(options) {
	return customRender(<AdminFeatures />, options);
}

describe("AdminFeatures - listing", () => {
	it("renders the empty state when there are no features", async () => {
		get.mockResolvedValue([]);
		renderAdminFeatures();

		expect(
			await screen.findByText(
				"No hay características cargadas todavía. ¡Creá la primera!",
			),
		).toBeInTheDocument();
	});

	it("shows an alert instead of the empty state when the initial load fails, then retries successfully", async () => {
		const consoleErrorSpy = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});
		get.mockRejectedValueOnce(new Error("Network error"));
		const user = userEvent.setup();
		renderAdminFeatures();

		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("No pudimos cargar las características.");
		expect(alert).toHaveClass("admin-load-error");
		const retryBtn = screen.getByRole("button", { name: "Reintentar" });
		expect(retryBtn).toBeInTheDocument();
		expect(retryBtn).toHaveAttribute("type", "button");
		expect(
			screen.queryByText(
				"No hay características cargadas todavía. ¡Creá la primera!",
			),
		).not.toBeInTheDocument();

		get.mockResolvedValueOnce([featureFixture()]);
		await user.click(screen.getByRole("button", { name: "Reintentar" }));

		expect(await screen.findByText("WiFi")).toBeInTheDocument();
		expect(get).toHaveBeenCalledTimes(2);
		consoleErrorSpy.mockRestore();
	});

	it("renders a row per feature with name and icon code", async () => {
		get.mockResolvedValue([
			featureFixture({ id: 1, name: "WiFi" }),
			featureFixture({
				id: 2,
				name: "Pileta",
				icon: "fa-solid fa-water-ladder",
			}),
		]);
		renderAdminFeatures();

		expect(await screen.findByText("WiFi")).toBeInTheDocument();
		expect(screen.getByText("Pileta")).toBeInTheDocument();
		expect(screen.getByText("fa-solid fa-water-ladder")).toBeInTheDocument();
	});

	it("wraps the features table in a keyboard-scrollable named region", async () => {
		get.mockResolvedValue([featureFixture()]);
		renderAdminFeatures();

		await screen.findByText("WiFi");
		const region = screen.getByRole("region", {
			name: "Tabla de características",
		});
		expect(region).toHaveAttribute("tabindex", "0");
		expect(region.querySelector("table")).toBeInTheDocument();
	});

	it("fetches from GET /features on mount", async () => {
		get.mockResolvedValue([featureFixture()]);
		renderAdminFeatures();

		await screen.findByText("WiFi");
		expect(get).toHaveBeenCalledWith("/features");
	});
});

describe("AdminFeatures - create", () => {
	it("opens the modal in create mode when clicking the add button", async () => {
		get.mockResolvedValue([]);
		const user = userEvent.setup();
		renderAdminFeatures();

		await screen.findByText(
			"No hay características cargadas todavía. ¡Creá la primera!",
		);
		await user.click(screen.getByTestId("admin-add-btn"));

		expect(screen.getByTestId("admin-modal")).toBeInTheDocument();
		expect(
			screen.getByRole("heading", { name: "Nueva característica" }),
		).toBeInTheDocument();
		expect(screen.getByTestId("field-name")).toHaveValue("");
	});

	it("shows inline required-field errors for name AND icon, and makes no request when submitting empty", async () => {
		get.mockResolvedValue([]);
		const user = userEvent.setup();
		renderAdminFeatures();

		await screen.findByText(
			"No hay características cargadas todavía. ¡Creá la primera!",
		);
		await user.click(screen.getByTestId("admin-add-btn"));
		await user.click(screen.getByTestId("admin-save-btn"));

		// AdminFeatures.validate() requires BOTH name and icon, unlike
		// AdminCategories (only name required) and AdminPolicies (name + icon,
		// same as here) — each module's required-field set was re-verified
		// individually from its own validate() function, not assumed shared.
		expect(await screen.findByTestId("error-name")).toHaveTextContent(
			"El nombre es obligatorio",
		);
		expect(screen.getByTestId("error-icon")).toHaveTextContent(
			"El ícono es obligatorio",
		);
		expect(post).not.toHaveBeenCalled();
	});

	it("submits the form and refreshes the list on success", async () => {
		get.mockResolvedValue([]);
		post.mockResolvedValue(featureFixture());
		const user = userEvent.setup();
		renderAdminFeatures();

		await screen.findByText(
			"No hay características cargadas todavía. ¡Creá la primera!",
		);
		await user.click(screen.getByTestId("admin-add-btn"));

		await user.type(screen.getByTestId("field-name"), "WiFi");
		// icon is a required field here (unlike AdminCategories) — select a real
		// entry through the IconPicker widget instead of leaving it empty.
		await user.click(screen.getByTestId("icon-picker-trigger"));
		await user.click(screen.getByTestId("icon-picker-item-wifi"));

		get.mockResolvedValue([featureFixture()]);

		await user.click(screen.getByTestId("admin-save-btn"));

		expect(post).toHaveBeenCalledWith("/features", {
			name: "WiFi",
			icon: "wifi",
		});

		await waitFor(() => {
			expect(screen.queryByTestId("admin-modal")).not.toBeInTheDocument();
		});
		expect(await screen.findByText("WiFi")).toBeInTheDocument();
	});
});

describe("AdminFeatures - edit", () => {
	it("opens the modal pre-filled with the selected feature's data", async () => {
		get.mockResolvedValue([featureFixture({ id: 1, name: "WiFi" })]);
		const user = userEvent.setup();
		renderAdminFeatures();

		await screen.findByText("WiFi");
		await user.click(screen.getByTestId("row-edit-btn"));

		expect(
			screen.getByRole("heading", { name: "Editar característica" }),
		).toBeInTheDocument();
		expect(screen.getByTestId("field-name")).toHaveValue("WiFi");
	});

	it("shows an inline form error (not an alert) when the update request rejects", async () => {
		get.mockResolvedValue([featureFixture({ id: 1, name: "WiFi" })]);
		put.mockRejectedValue(new Error("No se pudo actualizar"));
		const user = userEvent.setup();
		renderAdminFeatures();

		await screen.findByText("WiFi");
		await user.click(screen.getByTestId("row-edit-btn"));
		await user.click(screen.getByTestId("admin-save-btn"));

		expect(
			await screen.findByText("No se pudo actualizar"),
		).toBeInTheDocument();
		expect(screen.getByTestId("admin-modal")).toBeInTheDocument();
	});

	it("asks for confirm-cancel when there are unsaved changes and keeps the modal open on dismiss", async () => {
		get.mockResolvedValue([featureFixture({ id: 1, name: "WiFi" })]);
		const user = userEvent.setup();
		renderAdminFeatures();

		await screen.findByText("WiFi");
		await user.click(screen.getByTestId("row-edit-btn"));

		await user.clear(screen.getByTestId("field-name"));
		await user.type(screen.getByTestId("field-name"), "WiFi 5G");
		await user.click(screen.getByTestId("admin-cancel-btn"));

		expect(screen.getByTestId("confirm-cancel")).toBeInTheDocument();

		await user.click(screen.getByTestId("confirm-cancel-no"));

		expect(screen.queryByTestId("confirm-cancel")).not.toBeInTheDocument();
		expect(screen.getByTestId("admin-modal")).toBeInTheDocument();
	});
});

describe("AdminFeatures - delete", () => {
	it("shows the in-app confirm dialog and calls DELETE /features/:id on accept, then refreshes the list", async () => {
		get.mockResolvedValue([featureFixture({ id: 1, name: "WiFi" })]);
		del.mockResolvedValue({});
		const user = userEvent.setup();
		renderAdminFeatures();

		await screen.findByText("WiFi");
		await user.click(screen.getByTestId("row-delete-btn"));

		// Uses the in-app ConfirmDialog (testId confirm-delete), kept independent
		// from the confirm-cancel dialog (unsaved-edit guard) that already exists
		// in this same screen via useConfirmCancel.
		expect(screen.getByTestId("confirm-delete")).toHaveTextContent(
			'¿Eliminar característica "WiFi"?',
		);
		expect(del).not.toHaveBeenCalled();

		get.mockResolvedValue([]);
		await user.click(screen.getByTestId("confirm-delete-yes"));

		expect(del).toHaveBeenCalledWith("/features/1");
		await waitFor(() => {
			expect(screen.queryByTestId("confirm-delete")).not.toBeInTheDocument();
		});
		expect(
			await screen.findByText(
				"No hay características cargadas todavía. ¡Creá la primera!",
			),
		).toBeInTheDocument();
	});

	it("makes no DELETE request when the confirmation is dismissed", async () => {
		get.mockResolvedValue([featureFixture({ id: 1, name: "WiFi" })]);
		const user = userEvent.setup();
		renderAdminFeatures();

		await screen.findByText("WiFi");
		await user.click(screen.getByTestId("row-delete-btn"));
		await user.click(screen.getByTestId("confirm-delete-no"));

		expect(screen.queryByTestId("confirm-delete")).not.toBeInTheDocument();
		expect(del).not.toHaveBeenCalled();
		expect(screen.getByText("WiFi")).toBeInTheDocument();
	});

	it("surfaces the request error inline via role=alert (not window.alert) and clears on next attempt when DELETE rejects", async () => {
		get.mockResolvedValue([featureFixture({ id: 1, name: "WiFi" })]);
		del.mockRejectedValueOnce(new Error("No se pudo eliminar"));
		const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
		const user = userEvent.setup();
		renderAdminFeatures();

		await screen.findByText("WiFi");
		await user.click(screen.getByTestId("row-delete-btn"));
		await user.click(screen.getByTestId("confirm-delete-yes"));

		const errorAlert = await screen.findByRole("alert");
		expect(errorAlert).toHaveTextContent("No se pudo eliminar");
		expect(errorAlert).toHaveClass("form-error");
		expect(alertSpy).not.toHaveBeenCalled();
		expect(screen.getByText("WiFi")).toBeInTheDocument();
		expect(screen.queryByTestId("confirm-delete")).not.toBeInTheDocument();

		del.mockResolvedValueOnce({});
		get.mockResolvedValueOnce([]);
		await user.click(screen.getByTestId("row-delete-btn"));
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		await user.click(screen.getByTestId("confirm-delete-yes"));

		expect(
			await screen.findByText(
				"No hay características cargadas todavía. ¡Creá la primera!",
			),
		).toBeInTheDocument();
		alertSpy.mockRestore();
	});

	it("shows a Spanish fallback inline error when DELETE rejects with an empty message", async () => {
		get.mockResolvedValue([featureFixture({ id: 1, name: "WiFi" })]);
		del.mockRejectedValueOnce(new Error(""));
		const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
		const user = userEvent.setup();
		renderAdminFeatures();

		await screen.findByText("WiFi");
		await user.click(screen.getByTestId("row-delete-btn"));
		await user.click(screen.getByTestId("confirm-delete-yes"));

		const errorAlert = await screen.findByRole("alert");
		expect(errorAlert).toHaveClass("form-error");
		expect(errorAlert).toHaveTextContent(
			"No se pudo eliminar la característica.",
		);
		expect(alertSpy).not.toHaveBeenCalled();
		alertSpy.mockRestore();
	});

	it("keeps the dialog message scoped to the most recently clicked row when reopened for a different feature", async () => {
		get.mockResolvedValue([
			featureFixture({ id: 1, name: "WiFi" }),
			featureFixture({
				id: 2,
				name: "Pileta",
				icon: "fa-solid fa-water-ladder",
			}),
		]);
		const user = userEvent.setup();
		renderAdminFeatures();

		await screen.findByText("WiFi");

		await user.click(
			screen
				.getByTestId("row-1")
				.querySelector("[data-testid='row-delete-btn']"),
		);
		expect(screen.getByTestId("confirm-delete")).toHaveTextContent(
			'¿Eliminar característica "WiFi"?',
		);
		await user.click(screen.getByTestId("confirm-delete-no"));

		await user.click(
			screen
				.getByTestId("row-2")
				.querySelector("[data-testid='row-delete-btn']"),
		);
		expect(screen.getByTestId("confirm-delete")).toHaveTextContent(
			'¿Eliminar característica "Pileta"?',
		);
		expect(del).not.toHaveBeenCalled();
	});
});

describe("AdminFeatures - form semantics and direct ref focus", () => {
	it("exposes explicit name, htmlFor/id, enterKeyHint, aria-invalid/aria-describedby, and focuses invalid fields without setTimeout", async () => {
		get.mockResolvedValue([]);
		const user = userEvent.setup();
		renderAdminFeatures();

		await screen.findByText(
			"No hay características cargadas todavía. ¡Creá la primera!",
		);
		await user.click(screen.getByTestId("admin-add-btn"));

		const nameField = screen.getByLabelText("Nombre");
		expect(nameField).toHaveAttribute("name", "name");
		expect(nameField).toHaveAttribute("enterkeyhint", "next");
		expect(nameField).toHaveAttribute("aria-invalid", "false");

		const timeoutSpy = vi.spyOn(globalThis, "setTimeout");
		fireEvent.click(screen.getByTestId("admin-save-btn"));

		expect(timeoutSpy).not.toHaveBeenCalledWith(expect.any(Function), 100);
		expect(nameField).toHaveFocus();

		const nameError = screen.getByTestId("error-name");
		expect(nameError).toHaveAttribute("role", "alert");
		expect(nameField).toHaveAttribute("aria-invalid", "true");
		expect(nameField).toHaveAttribute("aria-describedby", nameError.id);

		const iconError = screen.getByTestId("error-icon");
		expect(iconError).toHaveAttribute("role", "alert");

		await user.type(nameField, "WiFi");
		fireEvent.click(screen.getByTestId("admin-save-btn"));
		expect(screen.getByTestId("icon-picker-trigger")).toHaveFocus();

		timeoutSpy.mockRestore();
	});

	it("exposes an accessible native dialog with its heading name and closes on Escape", async () => {
		get.mockResolvedValue([]);
		const user = userEvent.setup();
		renderAdminFeatures();

		await screen.findByText(
			"No hay características cargadas todavía. ¡Creá la primera!",
		);
		await user.click(screen.getByTestId("admin-add-btn"));

		const dialog = screen.getByRole("dialog", {
			name: "Nueva característica",
		});
		expect(dialog.tagName).toBe("DIALOG");
		expect(dialog).toHaveAttribute("open");
		expect(dialog).not.toHaveAttribute("role");
		expect(dialog).not.toHaveAttribute("aria-modal");

		await user.keyboard("{Escape}");

		expect(screen.queryByTestId("admin-modal")).not.toBeInTheDocument();
	});
});
