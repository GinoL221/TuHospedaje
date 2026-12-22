import { http, HttpResponse } from "msw";
import { MOCK_API_URL, MOCK_ORIGIN, mockApi } from "./api.js";

// Único host externo permitido: íconos estáticos del footer (solo GET).
const ALLOWED_IMAGE_HOST = "img.icons8.com";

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
// los assets del mismo origen y el GET al host de imágenes permitido.
const failClosed = http.all("*", ({ request }) => {
	const { origin, hostname } = new URL(request.url);
	if (origin === MOCK_ORIGIN) return undefined;
	if (request.method === "GET" && hostname === ALLOWED_IMAGE_HOST) {
		return undefined;
	}
	return HttpResponse.error();
});

export const handlers = [apiHandler, failClosed];
