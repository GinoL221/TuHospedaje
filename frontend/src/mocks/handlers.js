import { http, HttpResponse } from "msw";
import { MOCK_API_URL, MOCK_ORIGIN, mockApi } from "./api.js";

const apiHandler = http.all(`${MOCK_API_URL}/*`, ({ request }) => {
	const url = new URL(request.url);
	const { status, body } = mockApi(
		request.method,
		url.pathname,
		url.searchParams,
	);
	return HttpResponse.json(body, { status });
});

// Va al final: cualquier otro origen es un error de red, nunca llega a la red
// real (incluida una API en localhost:8080). Devolver `undefined` deja pasar
// los assets del mismo origen.
const failClosed = http.all("*", ({ request }) => {
	const { origin } = new URL(request.url);
	if (origin === MOCK_ORIGIN) return undefined;
	return HttpResponse.error();
});

export const handlers = [apiHandler, failClosed];
