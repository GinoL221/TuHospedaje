import { readFileSync } from "node:fs";
import fallbackImage from "../../assets/images/lodging-fallback.svg";
import { act, render } from "@testing-library/react";
import { screen, userEvent, fireEvent } from "../../test/test-utils";
import { afterEach, vi } from "vitest";
import LodgingGallery from "./LodgingGallery";

const MOBILE_MEDIA_QUERY = "(max-width: 768px)";
const DESKTOP_MEDIA_QUERY = "(min-width: 901px)";

afterEach(() => {
	vi.unstubAllGlobals();
});

const images = Array.from(
	{ length: 7 },
	(_, index) => `https://example.com/image-${index + 1}.jpg`,
);

describe("LodgingGallery", () => {
	it("keeps broken main and thumbnail images on a local fallback until their URLs change", () => {
		const { rerender } = render(
			<LodgingGallery images={images.slice(0, 2)} name="Casa" />,
		);
		const main = screen.getByRole("img", { name: "Casa - 1" });
		const thumb = screen.getByRole("img", { name: "Casa - 2" });
		fireEvent.error(main);
		fireEvent.error(thumb);
		const fallback = main.getAttribute("src");
		expect(fallback).toBe(fallbackImage);
		expect(thumb).toHaveAttribute("src", fallback);
		const observer = new MutationObserver(() => {});
		observer.observe(main, { attributes: true, attributeFilter: ["src"] });
		observer.observe(thumb, { attributes: true, attributeFilter: ["src"] });
		fireEvent.error(main);
		fireEvent.error(thumb);
		rerender(<LodgingGallery images={images.slice(0, 2)} name="Casa" />);
		expect(observer.takeRecords()).toHaveLength(0);
		observer.disconnect();
		rerender(
			<LodgingGallery
				images={["/new-main.jpg", "/new-thumb.jpg"]}
				name="Casa"
			/>,
		);
		expect(screen.getByRole("img", { name: "Casa - 1" })).toHaveAttribute(
			"src",
			"/new-main.jpg",
		);
		expect(screen.getByRole("img", { name: "Casa - 2" })).toHaveAttribute(
			"src",
			"/new-thumb.jpg",
		);
	});
	it("shows a five-image preview and opens all images from Ver más", async () => {
		render(<LodgingGallery images={images} name="Cabaña del Lago" />);
		const user = userEvent.setup();

		expect(
			screen.getAllByRole("img", { name: /Cabaña del Lago - \d/ }),
		).toHaveLength(5);
		await user.click(screen.getByRole("button", { name: "Ver más" }));

		expect(
			screen.getByRole("dialog", { name: "Galería de imágenes" }),
		).toBeInTheDocument();
		expect(screen.getByText("1 / 7")).toBeInTheDocument();
	});

	it("shows an empty state when no images are provided", () => {
		render(<LodgingGallery images={[]} name="Cabaña del Lago" />);

		expect(
			screen.getByText("Este alojamiento todavía no tiene fotos.", {
				exact: true,
			}),
		).toBeInTheDocument();
		expect(screen.queryAllByRole("img")).toHaveLength(0);
		expect(screen.queryAllByRole("button")).toHaveLength(0);
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		expect(
			screen.queryByText("Ver más", { exact: true }),
		).not.toBeInTheDocument();
	});

	it.each([1, 2, 3, 4, 5, 7])(
		"shows a valid preview for %i images",
		(imageCount) => {
			render(
				<LodgingGallery
					images={images.slice(0, imageCount)}
					name="Cabaña del Lago"
				/>,
			);

			expect(
				screen.getAllByRole("img", { name: /Cabaña del Lago - \d/ }),
			).toHaveLength(Math.min(imageCount, 5));
			if (imageCount === 1) {
				expect(
					screen.queryByRole("button", { name: "Ver más" }),
				).not.toBeInTheDocument();
			} else {
				expect(
					screen.getByRole("button", { name: "Ver más" }),
				).toBeInTheDocument();
			}
		},
	);

	it.each([1, 2, 4, 5, 7])(
		"opens the full %i-image list from the main image",
		async (imageCount) => {
			render(
				<LodgingGallery
					images={images.slice(0, imageCount)}
					name="Cabaña del Lago"
				/>,
			);
			await userEvent
				.setup()
				.click(screen.getByRole("button", { name: "Abrir galería" }));

			expect(
				screen.getByRole("dialog", { name: "Galería de imágenes" }),
			).toBeInTheDocument();
			expect(screen.getByText(`1 / ${imageCount}`)).toBeInTheDocument();
		},
	);

	it("keeps bounded desktop navigation on the main image and Ver más in the action row", async () => {
		const { container } = render(
			<LodgingGallery images={images} name="Cabaña del Lago" />,
		);
		const user = userEvent.setup();
		const actions = container.querySelector(".gallery-desktop-actions");
		const previous = screen.getByRole("button", { name: "Imagen anterior" });
		const next = screen.getByRole("button", { name: "Imagen siguiente" });
		const more = screen.getByRole("button", { name: "Ver más" });

		expect(actions).not.toBeNull();
		expect(container.querySelector(".gallery-main")).toContainElement(previous);
		expect(container.querySelector(".gallery-main")).toContainElement(next);
		expect(actions).toContainElement(more);
		expect(previous).toBeDisabled();
		expect(next).toBeEnabled();
		await user.click(next);
		expect(
			screen
				.getByRole("button", { name: "Abrir galería" })
				.querySelector("img"),
		).toHaveAccessibleName("Cabaña del Lago - 2");
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

		await user.click(previous);
		expect(previous).toBeDisabled();
		for (let index = 0; index < 4; index += 1) await user.click(next);
		expect(
			screen
				.getByRole("button", { name: "Abrir galería" })
				.querySelector("img"),
		).toHaveAccessibleName("Cabaña del Lago - 5");
		expect(next).toBeDisabled();
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

		await user.click(more);
		expect(
			screen.getByRole("dialog", { name: "Galería de imágenes" }),
		).toBeInTheDocument();
		expect(screen.getByText("1 / 7")).toBeInTheDocument();
	});

	it("keeps tablet keyboard order and focus aligned across breakpoint changes", async () => {
		let viewportWidth = 768.5;
		const listeners = new Map();
		const matchesMedia = (query) => {
			if (query === MOBILE_MEDIA_QUERY) return viewportWidth <= 768;
			if (query === DESKTOP_MEDIA_QUERY) return viewportWidth >= 901;
			return false;
		};
		vi.stubGlobal("matchMedia", (query) => ({
			get matches() {
				return matchesMedia(query);
			},
			addEventListener: (_event, listener) => {
				const queryListeners = listeners.get(query) ?? new Set();
				queryListeners.add(listener);
				listeners.set(query, queryListeners);
			},
			removeEventListener: (_event, listener) =>
				listeners.get(query)?.delete(listener),
		}));
		const { container } = render(
			<LodgingGallery images={images} name="Cabaña del Lago" />,
		);
		const user = userEvent.setup();
		const next = screen.getByRole("button", { name: "Imagen siguiente" });
		const more = screen.getByRole("button", { name: "Ver más" });

		await user.click(next);

		const previous = screen.getByRole("button", { name: "Imagen anterior" });
		const thumbnailButtons = Array.from(
			container.querySelectorAll(".gallery-thumb"),
		);
		const tabletOrder = [previous, ...thumbnailButtons, next, more];
		expect(
			Array.from(
				container.querySelectorAll(
					".gallery-desktop-arrow, .gallery-thumb, .gallery-more",
				),
			),
		).toEqual(tabletOrder);
		expect(next).toHaveFocus();

		const setViewportWidth = (width) => {
			viewportWidth = width;
			act(() => {
				listeners.forEach((queryListeners, query) => {
					const event = { matches: matchesMedia(query) };
					queryListeners.forEach((listener) => listener(event));
				});
			});
		};

		setViewportWidth(900.5);
		expect(
			Array.from(
				container.querySelectorAll(
					".gallery-desktop-arrow, .gallery-thumb, .gallery-more",
				),
			),
		).toEqual(tabletOrder);
		expect(next).toHaveFocus();
		setViewportWidth(901);
		const desktopNext = screen.getByRole("button", {
			name: "Imagen siguiente",
		});
		expect(desktopNext).toHaveFocus();
		const desktopMain = container.querySelector(".gallery-main");
		expect(desktopMain).toContainElement(
			screen.getByRole("button", { name: "Imagen anterior" }),
		);
		expect(desktopMain).toContainElement(desktopNext);

		setViewportWidth(900.5);
		expect(
			screen.getByRole("button", { name: "Imagen siguiente" }),
		).toHaveFocus();
	});

	it("prioritizes the main LCP image and lazy-loads secondary thumbnails with explicit dimensions", () => {
		const { container } = render(
			<LodgingGallery images={images} name="Cabaña del Lago" />,
		);

		const mainImg = container.querySelector(".gallery-main-trigger img");
		expect(mainImg).toHaveAttribute("fetchpriority", "high");
		expect(mainImg).not.toHaveAttribute("loading");
		expect(mainImg).toHaveAttribute("width", "800");
		expect(mainImg).toHaveAttribute("height", "600");

		const thumbImgs = container.querySelectorAll(".gallery-thumb img");
		expect(thumbImgs).toHaveLength(4);
		thumbImgs.forEach((thumbImg) => {
			expect(thumbImg).toHaveAttribute("loading", "lazy");
			expect(thumbImg).toHaveAttribute("fetchpriority", "low");
			expect(thumbImg).toHaveAttribute("width", "400");
			expect(thumbImg).toHaveAttribute("height", "300");
		});
	});

	it("wraps the gallery in a size container and uses @container queries instead of viewport breakpoints", () => {
		const { container } = render(
			<LodgingGallery images={images} name="Cabaña del Lago" />,
		);
		const galleryContainer = container.querySelector(".gallery-container");
		expect(galleryContainer).not.toBeNull();
		expect(galleryContainer).toContainElement(
			container.querySelector(".gallery-wrapper"),
		);

		const css = readFileSync(
			"src/components/LodgingGallery/LodgingGallery.css",
			"utf8",
		);
		expect(css).toMatch(
			/\.gallery-container\s*\{[^}]*container-type:\s*inline-size;/s,
		);
		expect(css).toMatch(/@container\s+[\w-]*\s*\(min-width:\s*901px\)/);
		expect(css).toMatch(/@container\s+[\w-]*\s*\(max-width:\s*768px\)/);
		expect(css).not.toMatch(/@media\s*\(min-width:\s*901px\)/);
		expect(css).not.toMatch(/@media\s*\(max-width:\s*768px\)/);
	});

	it("aligns mobile thumbnails from the start edge without centering spacers", () => {
		const css = readFileSync(
			"src/components/LodgingGallery/LodgingGallery.css",
			"utf8",
		);
		const mobileBlock =
			css
				.split("@container lodging-gallery (max-width: 768px) {")[1]
				?.split("@media")[0] ?? "";

		expect(mobileBlock).not.toMatch(/calc\(50%\s*-\s*40px\)/);
		expect(mobileBlock).not.toMatch(/\.gallery-thumbs::before/);
		expect(mobileBlock).not.toMatch(/\.gallery-thumbs::after/);
		expect(mobileBlock).toMatch(
			/\.gallery-thumb\s*\{[^}]*scroll-snap-align:\s*start;/s,
		);
	});

	it("syncs tablet and mobile controls from ResizeObserver container width while preserving focus across transitions", async () => {
		vi.stubGlobal("matchMedia", (query) => ({
			matches: query === DESKTOP_MEDIA_QUERY,
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
		}));

		let resizeCallback = null;
		let observedTarget = null;
		class ResizeObserverMock {
			constructor(callback) {
				resizeCallback = callback;
			}
			observe(target) {
				observedTarget = target;
			}
			disconnect = vi.fn();
		}
		vi.stubGlobal("ResizeObserver", ResizeObserverMock);

		const { container } = render(
			<LodgingGallery images={images} name="Cabaña del Lago" />,
		);
		const galleryContainer = container.querySelector(".gallery-container");
		expect(observedTarget).toBe(galleryContainer);

		const triggerContainerWidth = (width) => {
			act(() => {
				resizeCallback([{ target: galleryContainer, contentRect: { width } }]);
			});
		};

		// Desktop container width (>= 901px): controls stay in .gallery-main
		triggerContainerWidth(1000);
		const user = userEvent.setup();
		const desktopNext = screen.getByRole("button", {
			name: "Imagen siguiente",
		});
		expect(container.querySelector(".gallery-main")).toContainElement(
			desktopNext,
		);
		await user.click(desktopNext);
		expect(desktopNext).toHaveFocus();

		// Tablet container width (769px..900px): controls move into .gallery-thumbs-col and keep focus
		triggerContainerWidth(820);
		const tabletNext = screen.getByRole("button", {
			name: "Imagen siguiente",
		});
		const tabletPrev = screen.getByRole("button", {
			name: "Imagen anterior",
		});
		const thumbsCol = container.querySelector(".gallery-thumbs-col");
		expect(thumbsCol).toContainElement(tabletPrev);
		expect(thumbsCol).toContainElement(tabletNext);
		expect(container.querySelector(".gallery-main")).not.toContainElement(
			tabletNext,
		);
		expect(tabletNext).toHaveFocus();

		// Back to desktop container width (1000px): controls move back to .gallery-main and keep focus
		triggerContainerWidth(1000);
		const restoredDesktopNext = screen.getByRole("button", {
			name: "Imagen siguiente",
		});
		expect(container.querySelector(".gallery-main")).toContainElement(
			restoredDesktopNext,
		);
		expect(restoredDesktopNext).toHaveFocus();

		// Back to tablet then mobile container width (<= 768px): controls exit tablet mode
		triggerContainerWidth(820);
		expect(thumbsCol).toContainElement(
			screen.getByRole("button", { name: "Imagen siguiente" }),
		);

		triggerContainerWidth(480);
		expect(thumbsCol).not.toContainElement(
			screen.getByRole("button", { name: "Imagen siguiente" }),
		);
		expect(thumbsCol).not.toContainElement(
			screen.getByRole("button", { name: "Imagen anterior" }),
		);
	});
});
