import { useLayoutEffect, useRef, useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { parseLocalDate } from "../utils/dateRange";
import { useAuth } from "../hooks/useAuth";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import useRecoveredSignIn from "../hooks/useRecoveredSignIn";
import DemoAccess from "../components/DemoAccess";
import useDemo from "../hooks/useDemo";
import PublicSessionNotice from "../components/PublicSessionNotice";
import { mayHaveSignedIn } from "../utils/uncertainResult";

import "../App.css";
import "../assets/css/auth.css";

function StaySummary({ name, dates }) {
	const arrival = parseLocalDate(dates?.checkIn);
	const departure = parseLocalDate(dates?.checkOut);
	const format = new Intl.DateTimeFormat("es-AR", {
		day: "2-digit",
		month: "2-digit",
		year: "numeric",
	});
	return (
		<p className="login-stay">
			Al iniciar sesión, volvés a <strong>{name}</strong>
			{arrival && departure && departure > arrival && (
				<span>
					Del {format.format(arrival)} al {format.format(departure)}
				</span>
			)}
		</p>
	);
}

export default function LoginPage() {
	useDocumentTitle("Iniciar sesión");
	const { login } = useAuth();
	const demo = useDemo();
	const navigate = useNavigate();

	const [form, setForm] = useState({
		email: "",
		password: "",
	});
	const [fieldErrors, setFieldErrors] = useState({});
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(false);
	const [showPassword, setShowPassword] = useState(false);
	const emailInputRef = useRef(null);
	const passwordInputRef = useRef(null);
	const location = useLocation();
	const message = location.state?.message;
	const lodgingName =
		typeof location.state?.lodgingName === "string"
			? location.state.lodgingName.trim()
			: "";
	useLayoutEffect(() => {
		// The booking link can be several screens down the detail page.
		if (lodgingName && window.scrollY > 0) {
			window.scrollTo({ top: 0, behavior: "instant" });
		}
	}, [lodgingName]);
	const destination = location.state?.from;
	const from =
		destination && typeof destination === "object"
			? {
					pathname: destination.pathname || "/",
					search: destination.search ?? "",
					hash: destination.hash ?? "",
				}
			: destination || "/";
	const fromState = destination?.state;
	const registerState = destination ? { from: destination } : undefined;

	const handleChange = (e) => {
		setForm({ ...form, [e.target.name]: e.target.value });
		if (fieldErrors[e.target.name]) {
			setFieldErrors({ ...fieldErrors, [e.target.name]: "" });
		}
	};

	const validate = () => {
		const errors = {};
		if (!form.email.trim()) {
			errors.email = "El email es obligatorio";
		} else if (!/\S+@\S+\.\S+/.test(form.email)) {
			errors.email = "El email no es válido";
		}
		if (!form.password) {
			errors.password = "La contraseña es obligatoria";
		}
		return errors;
	};

	const goToDestination = () =>
		navigate(
			from,
			fromState ? { replace: true, state: fromState } : { replace: true },
		);
	const proceedRef = useRef(goToDestination);
	const watchSignIn = useRecoveredSignIn(() => proceedRef.current());

	const signIn = async ({ email, password }, proceed) => {
		setError("");
		watchSignIn(null);
		proceedRef.current = proceed;
		try {
			setLoading(true);
			await login(email, password);
			proceed();
		} catch (err) {
			if (mayHaveSignedIn(err)) watchSignIn(email);
			setError(err.message);
		} finally {
			setLoading(false);
		}
	};

	const handleSubmit = (e) => {
		e.preventDefault();
		setError("");
		watchSignIn(null);

		const errors = validate();
		setFieldErrors(errors);
		if (Object.keys(errors).length > 0) {
			if (errors.email) {
				emailInputRef.current?.focus();
			} else if (errors.password) {
				passwordInputRef.current?.focus();
			}
			return;
		}

		signIn({ email: form.email, password: form.password }, goToDestination);
	};

	return (
		<main className="login-container">
			<div className="login-box">
				<h2>Iniciar sesión</h2>
				{lodgingName && <StaySummary name={lodgingName} dates={fromState} />}
				{message && (
					<p
						className={lodgingName ? "login-stay-message" : "error"}
						role="status"
					>
						{message}
					</p>
				)}
				{error && (
					<p className="error" role="alert">
						{error}
					</p>
				)}
				<PublicSessionNotice message="No pudimos comprobar tu sesión." />
				{demo && (
					<DemoAccess
						demo={demo}
						disabled={loading}
						onEnter={(account, path) =>
							signIn(
								account,
								path
									? () => navigate(path, { replace: true })
									: goToDestination,
							)
						}
					/>
				)}
				<form onSubmit={handleSubmit} noValidate>
					<label htmlFor="login-email">Email</label>
					<input
						ref={emailInputRef}
						id="login-email"
						name="email"
						type="email"
						autoComplete="username"
						spellCheck={false}
						enterKeyHint="next"
						required
						value={form.email}
						onChange={handleChange}
						className={fieldErrors.email ? "input-error" : ""}
						aria-invalid={Boolean(fieldErrors.email)}
						aria-describedby={
							fieldErrors.email ? "login-email-error" : undefined
						}
					/>
					{fieldErrors.email && (
						<p id="login-email-error" className="field-error" role="alert">
							{fieldErrors.email}
						</p>
					)}

					<label htmlFor="login-password">Contraseña</label>
					<div className="input-wrap">
						<input
							ref={passwordInputRef}
							id="login-password"
							name="password"
							type={showPassword ? "text" : "password"}
							autoComplete="current-password"
							enterKeyHint="done"
							required
							value={form.password}
							onChange={handleChange}
							className={fieldErrors.password ? "input-error" : ""}
							aria-invalid={Boolean(fieldErrors.password)}
							aria-describedby={
								fieldErrors.password ? "login-password-error" : undefined
							}
						/>
						<button
							type="button"
							className="pw-toggle"
							aria-controls="login-password"
							aria-pressed={showPassword}
							aria-label={
								showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
							}
							onClick={() => setShowPassword((visible) => !visible)}
						>
							{showPassword ? (
								<EyeOff size={18} aria-hidden="true" focusable="false" />
							) : (
								<Eye size={18} aria-hidden="true" focusable="false" />
							)}
						</button>
					</div>
					{fieldErrors.password && (
						<p id="login-password-error" className="field-error" role="alert">
							{fieldErrors.password}
						</p>
					)}

					<button type="submit" disabled={loading}>
						{loading ? "Iniciando sesión..." : "Iniciar sesión"}
					</button>
				</form>
				{!demo && (
					<p>
						¿No tenés cuenta?{" "}
						<Link to="/register" state={registerState}>
							Crear cuenta
						</Link>
					</p>
				)}
			</div>
		</main>
	);
}
