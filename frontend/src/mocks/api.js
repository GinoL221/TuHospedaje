import {
	CATALOG,
	CATEGORIES,
	FEATURES,
	POLICIES,
	REVIEWS,
	imageUrls,
} from "./fixtures.js";

export const MOCK_PORT = 15173;
export const MOCK_ORIGIN = `http://127.0.0.1:${MOCK_PORT}`;
export const MOCK_API_URL = `${MOCK_ORIGIN}/api`;

const DAY = 86_400_000;
const OCCUPIED_START_DAYS = 10;
const OCCUPIED_STAGGER_DAYS = 3;
const OCCUPIED_NIGHTS = 4;
const DEFAULT_SEARCH_SIZE = 9;
const MAX_SEARCH_SIZE = 100;
const MAX_JAVA_INTEGER = 2_147_483_647;
const iso = (d) =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const ok = (body) => ({ status: 200, body });
const fail = (status, error) => ({ status, body: { error } });
const unsupported = () => fail(501, "Operación no soportada en modo mock.");

// Cada alojamiento queda ocupado 10 días después de `now`, durante 4 noches.
function occupied(now, lodging) {
	const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	const from = new Date(start);
	from.setDate(
		from.getDate() + OCCUPIED_START_DAYS + (lodging.id % OCCUPIED_STAGGER_DAYS),
	);
	const to = new Date(from);
	to.setDate(to.getDate() + OCCUPIED_NIGHTS);
	return [{ checkIn: iso(from), checkOut: iso(to) }];
}

// Campos públicos del contrato (sin `dir` ni `categoryId`, que son internos).
const publicFields = (l, images) => ({
	id: l.id,
	name: l.name,
	city: l.city,
	country: l.country,
	description: l.description,
	pricePerNight: l.pricePerNight,
	averageRating: l.averageRating,
	ratingCount: l.ratingCount,
	imageUrls: images,
});
const summary = (l) => publicFields(l, imageUrls(l).slice(0, 1));
const page = (list, n, size) => ({
	lodgings: list.slice(n * size, (n + 1) * size),
	currentPage: n,
	totalItems: list.length,
	totalPages: Math.ceil(list.length / size),
});

export function mockApi(method, pathname, params, now = new Date()) {
	const path = pathname.replace(/^\/api/, "");
	if (method === "GET" && path === "/demo") return ok({ enabled: false });
	if (path === "/auth/me" || path === "/auth/refresh")
		return fail(401, "Visitante sin sesión (modo mock).");
	if (method !== "GET") return unsupported();

	if (path === "/categories") return ok(CATEGORIES);

	if (path === "/lodgings/cities") {
		const q = (params.get("q") ?? "").toLowerCase();
		return ok(
			[...new Set(CATALOG.map((l) => l.city))].filter((c) =>
				c.toLowerCase().includes(q),
			),
		);
	}

	if (path === "/lodgings/search") {
		const parseInteger = (value, fallback) => {
			if (value === null || value === "") return fallback;
			const trimmed = value.trim();
			if (!/^[+-]?\d+$/.test(trimmed)) return NaN;
			const number = Number(trimmed);
			return number >= -MAX_JAVA_INTEGER - 1 && number <= MAX_JAVA_INTEGER
				? number
				: NaN;
		};
		const requestedPage = parseInteger(params.get("page"), 0);
		const size = parseInteger(params.get("size"), DEFAULT_SEARCH_SIZE);
		if (
			!Number.isInteger(requestedPage) ||
			requestedPage < 0 ||
			!Number.isInteger(size) ||
			size < 1 ||
			size > MAX_SEARCH_SIZE
		)
			return fail(400, "Parámetros de paginación inválidos.");
		const city = params.get("city")?.toLowerCase();
		const cats = params.getAll("categories").map(Number);
		const [inn, out] = [params.get("checkIn"), params.get("checkOut")];
		const list = CATALOG.filter(
			(l) =>
				(!city || l.city.toLowerCase() === city) &&
				(!cats.length || cats.includes(l.categoryId)) &&
				(!inn ||
					!out ||
					!occupied(now, l).some((r) => inn < r.checkOut && out > r.checkIn)),
		);
		const result = page(list.map(summary), requestedPage, size);
		return ok({ ...result, catalogItems: CATALOG.length });
	}

	if (path === "/lodgings/recommendations") {
		const size = Math.min(Math.max(Number(params.get("size")) || 8, 1), 10);
		const requested = Number(params.get("page")) || 0;
		const totalPages = Math.ceil(CATALOG.length / size);
		const n = Math.min(Math.max(requested, 0), totalPages - 1);
		return ok({
			...page(CATALOG.map(summary), n, size),
			revision: "mock-1",
			reset: n !== requested,
		});
	}

	const m = path.match(
		/^\/(lodgings|ratings\/lodging)\/(\d+)(\/availability)?$/,
	);
	const lodging = m && CATALOG.find((l) => l.id === Number(m[2]));
	if (!lodging)
		return m
			? fail(404, "Alojamiento no encontrado (modo mock).")
			: unsupported();
	if (m[1] === "ratings/lodging") {
		const ratings = REVIEWS.slice(0, lodging.ratingCount).map((r, i) => ({
			id: lodging.id * 10 + i,
			...r,
			createdAt: new Date(now.getTime() - (i + 1) * 7 * DAY).toISOString(),
		}));
		return ok({
			average: lodging.averageRating,
			count: ratings.length,
			ratings,
		});
	}
	if (m[3]) return ok({ occupiedRanges: occupied(now, lodging) });
	return ok({
		...publicFields(lodging, imageUrls(lodging)),
		features: FEATURES,
		policies: POLICIES,
	});
}
