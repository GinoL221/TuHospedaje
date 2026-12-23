export function loginMessage(expired) {
	return expired
		? "Tu sesión expiró. Volvé a iniciar sesión para continuar."
		: "Necesitás iniciar sesión para continuar. Si no tenés cuenta, podés registrarte.";
}
