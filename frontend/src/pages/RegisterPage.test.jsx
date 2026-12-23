import { Routes, Route, useLocation } from "react-router-dom";
import {
	customRender,
	screen,
	userEvent,
	makeAuthValue,
} from "../test/test-utils";
import RegisterPage from "./RegisterPage";

function HomeSentinel() {
	return <div data-testid="home-sentinel">home page</div>;
}

function LoginSentinel() {
	const location = useLocation();
	return (
		<div data-testid="login-sentinel">
			login page, from: {location.state?.from?.pathname ?? "none"}
		</div>
	);
}

function FavoritesSentinel() {
	const location = useLocation();
	return (
		<div data-testid="favorites-sentinel">
			favorites, checkIn: {location.state?.checkIn ?? "none"}, registered:{" "}
			{String(location.state?.registered ?? false)}
		</div>
	);
}

function renderRegisterPage({ authValue, initialEntries } = {}) {
	return customRender(
		<Routes>
			<Route path="/register" element={<RegisterPage />} />
			<Route path="/login" element={<LoginSentinel />} />
			<Route path="/favorites" element={<FavoritesSentinel />} />
			<Route path="/" element={<HomeSentinel />} />
		</Routes>,
		{ authValue, route: "/register", initialEntries },
	);
}

const labelByField = {
	firstName: "Nombre",
	lastName: "Apellido",
	email: "Email",
	password: "Contraseña",
	confirmPassword: "Confirmar contraseña",
};

function getInput(name) {
	return screen.getByLabelText(labelByField[name]);
}

function getPwCheckItem(text) {
	return screen.getByText(text, { exact: false });
}

const validForm = {
	firstName: "Test",
	lastName: "User",
	email: "test@example.com",
	password: "Secret1",
	confirmPassword: "Secret1",
};

async function fillForm(user, overrides = {}) {
	const form = { ...validForm, ...overrides };
	if (form.firstName) await user.type(getInput("firstName"), form.firstName);
	if (form.lastName) await user.type(getInput("lastName"), form.lastName);
	if (form.email) await user.type(getInput("email"), form.email);
	if (form.password) await user.type(getInput("password"), form.password);
	if (form.confirmPassword) {
		await user.type(getInput("confirmPassword"), form.confirmPassword);
	}
}

describe("RegisterPage - render", () => {
	it("renders all form fields and the submit button", () => {
		renderRegisterPage();

		expect(getInput("firstName")).toBeInTheDocument();
		expect(getInput("lastName")).toBeInTheDocument();
		expect(getInput("email")).toBeInTheDocument();
		expect(getInput("password")).toBeInTheDocument();
		expect(getInput("confirmPassword")).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Crear cuenta" }),
		).toBeInTheDocument();
	});

	it("exposes autofill, mobile keyboard hints, required, and explicit aria-invalid=false before interaction", () => {
		renderRegisterPage();

		const firstName = getInput("firstName");
		const lastName = getInput("lastName");
		const email = getInput("email");
		const password = getInput("password");
		const confirmPassword = getInput("confirmPassword");

		expect(firstName).toHaveAttribute("type", "text");
		expect(firstName).toHaveAttribute("autocomplete", "given-name");
		expect(firstName).toHaveAttribute("enterkeyhint", "next");
		expect(firstName).toBeRequired();
		expect(firstName).toHaveAttribute("aria-invalid", "false");

		expect(lastName).toHaveAttribute("type", "text");
		expect(lastName).toHaveAttribute("autocomplete", "family-name");
		expect(lastName).toHaveAttribute("enterkeyhint", "next");
		expect(lastName).toBeRequired();
		expect(lastName).toHaveAttribute("aria-invalid", "false");

		expect(email).toHaveAttribute("autocomplete", "username");
		expect(email).toHaveAttribute("spellcheck", "false");
		expect(email).toHaveAttribute("enterkeyhint", "next");
		expect(email).toBeRequired();
		expect(email).toHaveAttribute("aria-invalid", "false");

		expect(password).toHaveAttribute("autocomplete", "new-password");
		expect(password).toHaveAttribute("enterkeyhint", "next");
		expect(password).toBeRequired();
		expect(password).toHaveAttribute("aria-invalid", "false");

		expect(confirmPassword).toHaveAttribute("autocomplete", "new-password");
		expect(confirmPassword).toHaveAttribute("enterkeyhint", "done");
		expect(confirmPassword).toBeRequired();
		expect(confirmPassword).toHaveAttribute("aria-invalid", "false");
	});
});

describe("RegisterPage - password complexity checklist", () => {
	it("toggles minLength/hasUpper/hasNumber as the password value changes", async () => {
		const user = userEvent.setup();
		renderRegisterPage();

		const passwordInput = getInput("password");
		await user.type(passwordInput, "a");

		expect(getPwCheckItem("Al menos 6 caracteres")).toHaveClass(
			"pw-check-fail",
		);
		expect(getPwCheckItem("Una letra mayúscula")).toHaveClass("pw-check-fail");
		expect(getPwCheckItem("Un número")).toHaveClass("pw-check-fail");

		await user.type(passwordInput, "bcdeF9");

		expect(getPwCheckItem("Al menos 6 caracteres")).toHaveClass("pw-check-ok");
		expect(getPwCheckItem("Una letra mayúscula")).toHaveClass("pw-check-ok");
		expect(getPwCheckItem("Un número")).toHaveClass("pw-check-ok");
	});
});

describe("RegisterPage - empty submit", () => {
	it("shows field errors and does not call register", async () => {
		const user = userEvent.setup();
		const authValue = makeAuthValue();
		renderRegisterPage({ authValue });

		await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

		expect(screen.getByText("El nombre es obligatorio")).toBeInTheDocument();
		expect(screen.getByText("El apellido es obligatorio")).toBeInTheDocument();
		expect(screen.getByText("El email es obligatorio")).toBeInTheDocument();
		expect(
			screen.getByText("La contraseña es obligatoria"),
		).toBeInTheDocument();
		expect(screen.getByText("Confirmá tu contraseña")).toBeInTheDocument();
		expect(authValue.register).not.toHaveBeenCalled();
	});

	it("associates accessible aria attributes with all field errors", async () => {
		const user = userEvent.setup();
		renderRegisterPage();

		await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

		const fields = [
			"firstName",
			"lastName",
			"email",
			"password",
			"confirmPassword",
		];
		for (const field of fields) {
			const input = getInput(field);
			expect(input).toHaveAttribute("aria-invalid", "true");
			expect(input).toHaveAttribute(
				"aria-describedby",
				`register-${field}-error`,
			);
			const errorEl = document.getElementById(`register-${field}-error`);
			expect(errorEl).toBeInTheDocument();
			expect(errorEl).toHaveAttribute("role", "alert");
		}
	});

	it("moves focus to the first invalid field in DOM order on submit error", async () => {
		const user = userEvent.setup();
		renderRegisterPage();

		await user.click(screen.getByRole("button", { name: "Crear cuenta" }));
		expect(getInput("firstName")).toHaveFocus();

		await user.type(getInput("firstName"), "Test");
		await user.type(getInput("lastName"), "User");
		await user.click(screen.getByRole("button", { name: "Crear cuenta" }));
		expect(getInput("email")).toHaveFocus();
	});
});

describe("RegisterPage - password length limit", () => {
	it("rejects more than 20 characters in Spanish and accepts 20", async () => {
		const user = userEvent.setup();
		const authValue = makeAuthValue();
		renderRegisterPage({ authValue });

		const tooLong = "A12345678901234567890";
		await fillForm(user, { password: tooLong, confirmPassword: tooLong });
		await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

		expect(
			screen.getByText("Debe tener como máximo 20 caracteres"),
		).toBeInTheDocument();
		expect(authValue.register).not.toHaveBeenCalled();

		await user.clear(getInput("password"));
		await user.clear(getInput("confirmPassword"));
		const atLimit = "A1234567890123456789";
		await user.type(getInput("password"), atLimit);
		await user.type(getInput("confirmPassword"), atLimit);
		await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

		expect(authValue.register).toHaveBeenCalledWith(
			"Test",
			"User",
			"test@example.com",
			atLimit,
		);
	});
});

describe("RegisterPage - mismatched confirm password", () => {
	it("blocks submit with a mismatch error", async () => {
		const user = userEvent.setup();
		const authValue = makeAuthValue();
		renderRegisterPage({ authValue });

		await fillForm(user, { confirmPassword: "Different1" });
		await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

		expect(
			screen.getByText("Las contraseñas no coinciden"),
		).toBeInTheDocument();
		expect(authValue.register).not.toHaveBeenCalled();
	});
});

function duplicateEmailError(message) {
	const error = new Error(message);
	error.code = "duplicate_email";
	return error;
}

describe("RegisterPage - duplicate email error", () => {
	it("attaches the error to the email field, not the generic banner", async () => {
		const user = userEvent.setup();
		const authValue = makeAuthValue({
			register: vi
				.fn()
				.mockRejectedValue(duplicateEmailError("Ese email ya está registrado")),
		});
		renderRegisterPage({ authValue });

		await fillForm(user);
		await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Ese email ya está registrado",
		);
		expect(getInput("email")).toHaveAccessibleDescription(
			"Ese email ya está registrado",
		);
		expect(getInput("email")).toHaveClass("input-error");
	});
});

describe("RegisterPage - generic registration failure", () => {
	it("renders the error in the generic banner when message does not match the email-duplicate pattern", async () => {
		const user = userEvent.setup();
		const authValue = makeAuthValue({
			register: vi.fn().mockRejectedValue(new Error("Error de servidor")),
		});
		renderRegisterPage({ authValue });

		await fillForm(user);
		await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

		expect(await screen.findByText("Error de servidor")).toBeInTheDocument();
		expect(getInput("email")).not.toHaveClass("input-error");
	});
});

describe("RegisterPage - reciprocal login link preserves redirect origin", () => {
	it("preserves location.state.from on the 'Iniciá sesión' link, so switching to login can redirect back", async () => {
		const user = userEvent.setup();
		renderRegisterPage({
			initialEntries: [
				{
					pathname: "/register",
					state: { from: { pathname: "/favorites" } },
				},
			],
		});

		const loginLink = screen.getByRole("link", { name: "Iniciá sesión" });
		await user.click(loginLink);

		// RegisterPage is often reached via a redirect-with-from (e.g. from
		// RequireAuth). If the user switches to login from there, the original
		// `from` must be forwarded so LoginPage can still redirect back to it
		// instead of falling back to "/".
		expect(await screen.findByTestId("login-sentinel")).toHaveTextContent(
			"from: /favorites",
		);
	});
});

describe("RegisterPage - successful registration", () => {
	it("calls register with form data and navigates to /", async () => {
		const user = userEvent.setup();
		const authValue = makeAuthValue({
			register: vi.fn().mockResolvedValue(undefined),
		});
		renderRegisterPage({ authValue });

		await fillForm(user);
		await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

		expect(authValue.register).toHaveBeenCalledWith(
			"Test",
			"User",
			"test@example.com",
			"Secret1",
		);
		expect(await screen.findByTestId("home-sentinel")).toBeInTheDocument();
	});

	it("navigates to location.state.from when present, preserving the user flow", async () => {
		const user = userEvent.setup();
		const authValue = makeAuthValue({
			register: vi.fn().mockResolvedValue(undefined),
		});
		renderRegisterPage({
			authValue,
			initialEntries: [
				{
					pathname: "/register",
					state: { from: { pathname: "/favorites" } },
				},
			],
		});

		await fillForm(user);
		await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

		expect(authValue.register).toHaveBeenCalled();
		expect(await screen.findByTestId("favorites-sentinel")).toBeInTheDocument();
	});

	it("keeps the reservation dates carried inside location.state.from", async () => {
		const user = userEvent.setup();
		const authValue = makeAuthValue({
			register: vi.fn().mockResolvedValue(undefined),
		});
		renderRegisterPage({
			authValue,
			initialEntries: [
				{
					pathname: "/register",
					state: {
						from: {
							pathname: "/favorites",
							search: "?page=1",
							state: { checkIn: "2026-10-15", checkOut: "2026-10-18" },
						},
					},
				},
			],
		});

		await fillForm(user);
		await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

		const destination = await screen.findByTestId("favorites-sentinel");
		expect(destination).toHaveTextContent("checkIn: 2026-10-15");
		expect(destination).toHaveTextContent("registered: true");
	});
});

describe("RegisterPage — password visibility", () => {
	it("toggles both password fields independently", async () => {
		const user = userEvent.setup();
		renderRegisterPage({ authValue: null });

		const password = screen.getByLabelText("Contraseña");
		const confirm = screen.getByLabelText("Confirmar contraseña");
		expect(password).toHaveAttribute("type", "password");
		expect(confirm).toHaveAttribute("type", "password");

		await user.click(
			screen.getByRole("button", { name: "Mostrar contraseña" }),
		);
		expect(password).toHaveAttribute("type", "text");
		expect(confirm).toHaveAttribute("type", "password");

		await user.click(
			screen.getByRole("button", {
				name: "Mostrar confirmación de contraseña",
			}),
		);
		expect(confirm).toHaveAttribute("type", "text");

		await user.click(
			screen.getByRole("button", { name: "Ocultar contraseña" }),
		);
		expect(password).toHaveAttribute("type", "password");
		expect(confirm).toHaveAttribute("type", "text");
	});
});

describe("RegisterPage - name and surname rules", () => {
	it("rejects '1' in both fields, focuses the first, and does not register", async () => {
		const user = userEvent.setup();
		const authValue = makeAuthValue();
		renderRegisterPage({ authValue });

		await fillForm(user, { firstName: "1", lastName: "1" });
		await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

		expect(
			screen.getByText(
				"El nombre solo puede contener letras, espacios, guiones y apóstrofes",
			),
		).toBeInTheDocument();
		expect(
			screen.getByText(
				"El apellido solo puede contener letras, espacios, guiones y apóstrofes",
			),
		).toBeInTheDocument();
		expect(getInput("firstName")).toHaveAttribute("aria-invalid", "true");
		expect(getInput("lastName")).toHaveAttribute("aria-invalid", "true");
		expect(getInput("firstName")).toHaveFocus();
		expect(authValue.register).not.toHaveBeenCalled();
	});

	it.each(["\u0301", "---", "'", "Ana 2", "...", "- -"])(
		"rejects digits or punctuation-only value %j",
		async (value) => {
			const user = userEvent.setup();
			const authValue = makeAuthValue();
			renderRegisterPage({ authValue });

			await fillForm(user, { firstName: value });
			await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

			expect(getInput("firstName")).toHaveAttribute("aria-invalid", "true");
			expect(authValue.register).not.toHaveBeenCalled();
		},
	);

	it("keeps the required message for blank values", async () => {
		const user = userEvent.setup();
		renderRegisterPage();

		await fillForm(user, { firstName: "   " });
		await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

		expect(screen.getByText("El nombre es obligatorio")).toBeInTheDocument();
	});

	it.each([
		["María José", "Núñez-O'Connor"],
		["Zoë", "D’Angelo"],
		["Jean-Luc", "de la Cruz"],
	])("accepts %s %s", async (firstName, lastName) => {
		const user = userEvent.setup();
		const authValue = makeAuthValue();
		renderRegisterPage({ authValue });

		await fillForm(user, { firstName, lastName });
		await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

		expect(authValue.register).toHaveBeenCalledWith(
			firstName,
			lastName,
			"test@example.com",
			"Secret1",
		);
	});
});
