// Only a 4xx proves that the server refused a write. After a lost, late,
// unreadable or 5xx answer the change may already be saved.
export function isUncertainResult(error) {
	if (error.staleResponse) return true;
	if (error.status === undefined) return Boolean(error.cause);
	return error.status < 400 || error.status >= 500;
}

// The sign-in reported an error, but the session may belong to that account.
export function mayHaveSignedIn(error) {
	return Boolean(error.sessionChanged) || isUncertainResult(error);
}
