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
const iso = (d) =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const ok = (body) => ({ status: 200, body });
const fail = (status, error) => ({ status, body: { error } });
const unsupported = () => fail(501, "Operación no soportada en modo mock.");

// Cada alojamiento queda ocupado 10 días después de `now`, durante 4 noches.
function occupied(now, lodging) {
	const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	const from = new Date(start.getTime() + (10 + (lodging.id % 3)) * DAY);
	return [
		{ checkIn: iso(from), checkOut: iso(new Date(from.getTime() + 4 * DAY)) },
	];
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
		const result = page(list.map(summary), Number(params.get("page") ?? 0), 8);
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
	if (!lodging) return unsupported_or_missing(m);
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

function unsupported_or_missing(m) {
	return m
		? fail(404, "Alojamiento no encontrado (modo mock).")
		: unsupported();
}
