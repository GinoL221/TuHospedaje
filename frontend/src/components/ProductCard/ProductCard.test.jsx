import {
	customRender,
	screen,
	userEvent,
	makeAuthValue,
	fireEvent,
} from "../../test/test-utils";
import { readFileSync } from "node:fs";
import fallbackImage from "../../assets/images/lodging-fallback.svg";
import ProductCard from "./ProductCard";
import { addFavorite, removeFavorite } from "../../services/favoriteService";

vi.mock("../../services/favoriteService", () => ({
	addFavorite: vi.fn(),
	removeFavorite: vi.fn(),
}));

const lodgingFixture = {
	id: 1,
	name: "Cabaña del Lago",
	city: "Bariloche",
	country: "Argentina",
	description: "Una cabaña con vista al lago.",
	imageUrls: ["https://example.com/img.jpg"],
	averageRating: 0,
};

function renderProductCard(props = {}, { authValue } = {}) {
	return customRender(<ProductCard lodging={lodgingFixture} {...props} />, {
		authValue,
	});
}

describe("ProductCard - demo covers", () => {
	const master =
		"/canonical-lodging-images/lodging-001-hotel-buenos-aires-centro/masters/lodging-001-scene-01-fachada-acceso-urbano-v001.jpg";

	it("uses the matching WebP cover for a demo card", () => {
		renderProductCard({ lodging: { ...lodgingFixture, imageUrls: [master] } });
		expect(screen.getByRole("img").getAttribute("src")).toMatch(
			/lodging-001-scene-01-fachada-acceso-urbano-v001\.webp$/,
		);
	});

	it.each([
		`https://example.org${master}`,
		master.replace("v001", "v999"),
		"/uploads/photo.jpg",
		"/mock-images/hotel/1.jpg",
	])("preserves images without a matching cover: %s", (src) => {
		renderProductCard({ lodging: { ...lodgingFixture, imageUrls: [src] } });
		expect(screen.getByRole("img")).toHaveAttribute("src", src);
	});
});

describe("ProductCard - rendering lodging data", () => {
	it("shows the nightly rate in Argentine pesos", () => {
		renderProductCard({
			lodging: { ...lodgingFixture, pricePerNight: 145000.5 },
		});
		expect(screen.getByText("ARS $145.000,50 / noche")).toBeInTheDocument();
	});

	it("does not advertise a missing rate as free", () => {
		renderProductCard();
		expect(screen.getByText("Precio no disponible")).toBeInTheDocument();
	});

	it.each([
		["zero rating count", { ...lodgingFixture, ratingCount: 0 }],
		[
			"absent rating count and average",
			{ ...lodgingFixture, ratingCount: undefined, averageRating: undefined },
		],
	])(
		"shows Sin reseñas for an opted-in unrated lodging with %s",
		(_description, lodging) => {
			renderProductCard({ lodging, showUnratedMessage: true });

			expect(screen.getByText("Sin reseñas")).toBeInTheDocument();
			expect(screen.queryByText("0.0 (0 opiniones)")).not.toBeInTheDocument();
		},
	);

	it.each([
		[
			"positive count with zero average",
			{ ...lodgingFixture, averageRating: 0, ratingCount: 3 },
			"0.0 (3 opiniones)",
		],
		[
			"positive average with zero count",
			{ ...lodgingFixture, averageRating: 4, ratingCount: 0 },
			"4.0 (0 opiniones)",
		],
	])("does not claim no reviews for %s", (_description, lodging, summary) => {
		renderProductCard({ lodging, showUnratedMessage: true });

		expect(screen.queryByText("Sin reseñas")).not.toBeInTheDocument();
		expect(screen.getByText(summary)).toBeInTheDocument();
		expect(
			document.querySelector(".card-rating-overlay"),
		).not.toBeInTheDocument();
	});

	it("keeps the numeric summary for positive ratings without duplicate star overlay", () => {
		renderProductCard({
			showUnratedMessage: true,
			lodging: { ...lodgingFixture, averageRating: 4.5, ratingCount: 12 },
		});

		expect(screen.getByText("4.5 (12 opiniones)")).toBeInTheDocument();
		expect(
			document.querySelector(".card-rating-overlay"),
		).not.toBeInTheDocument();
	});

	it("renders h3 by default and h2 when headingLevel is h2", () => {
		const { rerender } = renderProductCard();

		expect(
			screen.getByRole("heading", { name: "Cabaña del Lago", level: 3 }),
		).toBeInTheDocument();

		rerender(<ProductCard lodging={lodgingFixture} headingLevel="h2" />);

		expect(
			screen.getByRole("heading", { name: "Cabaña del Lago", level: 2 }),
		).toBeInTheDocument();
	});

	it("uses the singular for one rating", () => {
		renderProductCard({
			lodging: { ...lodgingFixture, averageRating: 5, ratingCount: 1 },
		});

		expect(screen.getByText("5.0 (1 opinión)")).toBeInTheDocument();
	});

	it("keeps the existing numeric summary without the opt-in", () => {
		renderProductCard({ lodging: { ...lodgingFixture, ratingCount: 0 } });

		expect(screen.getByText("0.0 (0 opiniones)")).toBeInTheDocument();
	});

	it("renders the lodging name, location, description and image", () => {
		renderProductCard();

		expect(screen.getByText("Cabaña del Lago")).toBeInTheDocument();
		expect(screen.getByText("Bariloche, Argentina")).toBeInTheDocument();
		expect(
			screen.getByText("Una cabaña con vista al lago."),
		).toBeInTheDocument();
		expect(
			screen.getByRole("img", { name: "Cabaña del Lago" }),
		).toHaveAttribute("src", "https://example.com/img.jpg");
	});

	it("links to the lodging detail page", () => {
		renderProductCard();

		expect(screen.getByRole("link")).toHaveAttribute("href", "/lodgings/1");
	});
});

describe("ProductCard - image loading priority", () => {
	it("defaults to lazy loading without fetchpriority and preserves dimensions", () => {
		renderProductCard();

		const img = screen.getByRole("img", { name: "Cabaña del Lago" });
		expect(img).toHaveAttribute("loading", "lazy");
		expect(img).not.toHaveAttribute("fetchpriority");
		expect(img).toHaveAttribute("width", "400");
		expect(img).toHaveAttribute("height", "300");
	});

	it("sets fetchpriority high and omits loading when imagePriority is high", () => {
		renderProductCard({ imagePriority: "high" });

		const img = screen.getByRole("img", { name: "Cabaña del Lago" });
		expect(img).not.toHaveAttribute("loading");
		expect(img).toHaveAttribute("fetchpriority", "high");
		expect(img).toHaveAttribute("width", "400");
		expect(img).toHaveAttribute("height", "300");
	});

	it("omits both loading and fetchpriority when imagePriority is eager", () => {
		renderProductCard({ imagePriority: "eager" });

		const img = screen.getByRole("img", { name: "Cabaña del Lago" });
		expect(img).not.toHaveAttribute("loading");
		expect(img).not.toHaveAttribute("fetchpriority");
		expect(img).toHaveAttribute("width", "400");
		expect(img).toHaveAttribute("height", "300");
	});
});

describe("ProductCard - broken image fallback", () => {
	it("falls back to the placeholder image when the lodging image fails to load", () => {
		renderProductCard();

		const img = screen.getByRole("img", { name: "Cabaña del Lago" });
		fireEvent.error(img);

		const fallback = img.getAttribute("src");
		expect(fallback).toBe(fallbackImage);
		const observer = new MutationObserver(() => {});
		observer.observe(img, { attributes: true, attributeFilter: ["src"] });
		fireEvent.error(img);
		expect(observer.takeRecords()).toHaveLength(0);
		expect(img).toHaveAttribute("src", fallback);
		observer.disconnect();
	});

	it("recovers when the lodging photo URL changes and handles a missing photo locally", () => {
		const { rerender } = renderProductCard();
		fireEvent.error(screen.getByRole("img", { name: "Cabaña del Lago" }));
		rerender(
			<ProductCard lodging={{ ...lodgingFixture, imageUrls: ["/new.jpg"] }} />,
		);
		expect(
			screen.getByRole("img", { name: "Cabaña del Lago" }),
		).toHaveAttribute("src", "/new.jpg");
		rerender(<ProductCard lodging={{ ...lodgingFixture, imageUrls: [] }} />);
		expect(
			screen.getByRole("img", { name: "Cabaña del Lago" }),
		).toHaveAttribute("src", fallbackImage);
	});
});

describe("ProductCard - favorite button visibility", () => {
	it("hides the favorite button for anonymous users even when showFavoriteButton is true", () => {
		renderProductCard({ showFavoriteButton: true }, { authValue: null });

		expect(screen.queryByRole("button")).not.toBeInTheDocument();
	});

	it("shows the favorite button for logged-in users", () => {
		renderProductCard({}, { authValue: makeAuthValue() });

		expect(
			screen.getByRole("button", { name: "Agregar a favoritos" }),
		).toBeInTheDocument();
	});
});

describe("ProductCard - favorite toggle success", () => {
	it("optimistically marks the card as favorite and persists via POST on success", async () => {
		addFavorite.mockResolvedValue(undefined);
		const onFavoriteToggle = vi.fn();
		const user = userEvent.setup();
		renderProductCard(
			{ defaultFavorite: false, onFavoriteToggle },
			{ authValue: makeAuthValue() },
		);

		await user.click(
			screen.getByRole("button", { name: "Agregar a favoritos" }),
		);

		expect(addFavorite).toHaveBeenCalledWith(1);
		expect(onFavoriteToggle).toHaveBeenCalledWith(1, true);
		expect(
			await screen.findByRole("button", { name: "Quitar de favoritos" }),
		).toBeInTheDocument();
	});

	it("calls DELETE when un-favoriting an already-favorite card", async () => {
		removeFavorite.mockResolvedValue(undefined);
		const onFavoriteToggle = vi.fn();
		const user = userEvent.setup();
		renderProductCard(
			{ defaultFavorite: true, onFavoriteToggle },
			{ authValue: makeAuthValue() },
		);

		await user.click(
			screen.getByRole("button", { name: "Quitar de favoritos" }),
		);

		expect(removeFavorite).toHaveBeenCalledWith(1);
		expect(onFavoriteToggle).toHaveBeenCalledWith(1, false);
	});
});

describe("ProductCard - favorite toggle rollback on failure", () => {
	it("reverts a failed add, re-notifies the parent, and shows item-scoped feedback", async () => {
		addFavorite.mockRejectedValue(new Error("network error"));
		const onFavoriteToggle = vi.fn();
		const user = userEvent.setup();
		const consoleErrorSpy = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});

		renderProductCard(
			{ defaultFavorite: false, onFavoriteToggle },
			{ authValue: makeAuthValue() },
		);

		await user.click(
			screen.getByRole("button", { name: "Agregar a favoritos" }),
		);

		const button = await screen.findByRole("button", {
			name: "Agregar a favoritos",
		});
		expect(button).not.toBeDisabled();
		expect(onFavoriteToggle).toHaveBeenNthCalledWith(1, 1, true);
		expect(onFavoriteToggle).toHaveBeenNthCalledWith(2, 1, false);
		expect(screen.getByRole("alert")).toHaveTextContent(
			"No se pudo actualizar favoritos. Intentá nuevamente.",
		);

		consoleErrorSpy.mockRestore();
	});

	it("reverts a failed remove, re-notifies the parent, and shows item-scoped feedback", async () => {
		removeFavorite.mockRejectedValue(new Error("network error"));
		const onFavoriteToggle = vi.fn();
		const user = userEvent.setup();
		const consoleErrorSpy = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});

		renderProductCard(
			{ defaultFavorite: true, onFavoriteToggle },
			{ authValue: makeAuthValue() },
		);

		await user.click(
			screen.getByRole("button", { name: "Quitar de favoritos" }),
		);

		const button = await screen.findByRole("button", {
			name: "Quitar de favoritos",
		});
		expect(button).not.toBeDisabled();
		expect(onFavoriteToggle).toHaveBeenNthCalledWith(1, 1, false);
		expect(onFavoriteToggle).toHaveBeenNthCalledWith(2, 1, true);
		expect(screen.getByRole("alert")).toHaveTextContent(
			"No se pudo actualizar favoritos. Intentá nuevamente.",
		);

		consoleErrorSpy.mockRestore();
	});

	it("clears failure feedback when retrying and keeps it cleared after success", async () => {
		let resolveRetry;
		addFavorite
			.mockRejectedValueOnce(new Error("network error"))
			.mockReturnValueOnce(
				new Promise((resolve) => {
					resolveRetry = resolve;
				}),
			);
		const user = userEvent.setup();
		const consoleErrorSpy = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});

		renderProductCard({}, { authValue: makeAuthValue() });

		await user.click(
			screen.getByRole("button", { name: "Agregar a favoritos" }),
		);
		await screen.findByRole("alert");

		await user.click(
			screen.getByRole("button", { name: "Agregar a favoritos" }),
		);

		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		expect(addFavorite).toHaveBeenCalledTimes(2);

		resolveRetry(undefined);
		await screen.findByRole("button", { name: "Quitar de favoritos" });

		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		consoleErrorSpy.mockRestore();
	});
});

describe("ProductCard - favorite toggle race condition guard", () => {
	it("ignores a second click while the first request is still in flight", async () => {
		let resolvePost;
		addFavorite.mockReturnValue(
			new Promise((resolve) => {
				resolvePost = resolve;
			}),
		);
		const onFavoriteToggle = vi.fn();
		const user = userEvent.setup();
		renderProductCard(
			{ defaultFavorite: false, onFavoriteToggle },
			{ authValue: makeAuthValue() },
		);

		const button = screen.getByRole("button", { name: "Agregar a favoritos" });
		await user.click(button);
		await user.click(button);

		expect(addFavorite).toHaveBeenCalledTimes(1);
		expect(button).toBeDisabled();

		resolvePost(undefined);
		await screen.findByRole("button", { name: "Quitar de favoritos" });

		expect(
			screen.getByRole("button", { name: "Quitar de favoritos" }),
		).not.toBeDisabled();
	});
});

describe("ProductCard - useAuth integration", () => {
	it("reads the current user from useAuth via AuthContext to decide button visibility", () => {
		const authValue = makeAuthValue({ user: null });
		renderProductCard({}, { authValue });

		expect(screen.queryByRole("button")).not.toBeInTheDocument();
	});
});

describe("ProductCard - visitor accessibility contract", () => {
	it("reports an idle favorite action as not busy", () => {
		renderProductCard({}, { authValue: makeAuthValue() });

		expect(
			screen.getByRole("button", { name: "Agregar a favoritos" }),
		).toHaveAttribute("aria-busy", "false");
	});

	it("announces pending favorite persistence without blocking card navigation", async () => {
		addFavorite.mockReturnValue(new Promise(() => {}));
		const user = userEvent.setup();
		renderProductCard({}, { authValue: makeAuthValue() });

		await user.click(
			screen.getByRole("button", { name: "Agregar a favoritos" }),
		);

		expect(
			screen.getByRole("button", { name: "Quitar de favoritos" }),
		).toHaveAttribute("aria-busy", "true");
		expect(screen.getByRole("link")).toHaveAttribute("href", "/lodgings/1");
	});

	it("defines tokenized focus, touch-target, and narrow-viewport card rules", () => {
		const css = readFileSync(
			"src/components/ProductCard/ProductCard.css",
			"utf8",
		);

		expect(css).toMatch(/--product-card-surface:/);
		expect(css).toMatch(/\.hotel-card-link:focus-visible/);
		expect(css).toMatch(/\.fav-btn[\s\S]*?min-width: 44px/);
		expect(css).not.toMatch(/container-type:\s*inline-size;/);
		expect(css).not.toMatch(/@container\s+product-card/);
		expect(css).toMatch(/@media\s*\(max-width:\s*360px\)/);
	});

	it("pins the narrow card title minimum and favorite hit target", () => {
		const css = readFileSync(
			"src/components/ProductCard/ProductCard.css",
			"utf8",
		);
		const narrowRules =
			css.match(/@media\s*\(max-width:\s*360px\)\s*\{([\s\S]*)\}\s*$/)?.[1] ??
			"";

		expect(narrowRules).toMatch(
			/\.hotel-card-body h3[\s\S]*?font-size:\s*max\(16px,\s*var\(--type-body-size\)\)/,
		);
		expect(narrowRules).toMatch(
			/\.fav-btn[\s\S]*?width:\s*44px;[\s\S]*?height:\s*44px;/,
		);
	});
});
