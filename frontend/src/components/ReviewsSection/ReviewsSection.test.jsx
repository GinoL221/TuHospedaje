import { readFileSync } from "node:fs";
import { contrast, rule } from "../../test/cssContractUtils";
import {
	render,
	screen,
	userEvent,
	waitFor,
	within,
} from "../../test/test-utils";
import ReviewsSection from "./ReviewsSection";
import {
	createRating,
	getRatingEligibility,
	getRatingsByLodging,
} from "../../services/ratingService";

vi.mock("../../services/ratingService");

const get = vi.fn();
const post = vi.fn();

beforeEach(() => {
	get.mockReset();
	post.mockReset();
	getRatingsByLodging.mockImplementation((lodgingId) =>
		get(`/ratings/lodging/${lodgingId}`),
	);
	getRatingEligibility.mockImplementation((lodgingId) =>
		get(`/ratings/lodging/${lodgingId}/eligibility`),
	);
	createRating.mockImplementation((payload) => post("/ratings", payload));
});

const ratingsFixture = {
	average: 4.5,
	count: 2,
	ratings: [
		{
			id: 1,
			userName: "Ana",
			score: 5,
			comment: "Excelente lugar",
			createdAt: "2026-01-01",
		},
		{ id: 2, userName: "Beto", score: 4, comment: "", createdAt: "2026-02-01" },
	],
};

const loggedUser = { firstName: "Test", lastName: "User" };

function deferred() {
	let resolve;
	let reject;
	const promise = new Promise((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

// Lets a test control the eligibility response independently from the
// ratings response, and lets ratings resolve differently across successive
// calls (e.g. before/after a successful submission refresh).
function makeGetMock({
	eligibility = Promise.resolve({ eligible: true, reason: "ELIGIBLE" }),
	ratingsSequence = [ratingsFixture],
} = {}) {
	let ratingsCallIndex = 0;
	return (endpoint) => {
		if (endpoint.endsWith("/eligibility")) return eligibility;
		const entry =
			ratingsSequence[Math.min(ratingsCallIndex, ratingsSequence.length - 1)];
		ratingsCallIndex += 1;
		return Promise.resolve(entry);
	};
}

describe("ReviewsSection - reviews listing", () => {
	it("uses the singular for one review", async () => {
		get.mockResolvedValue({ ...ratingsFixture, average: 5, count: 1 });
		render(<ReviewsSection lodgingId="1" user={null} />);

		expect(await screen.findByText("(1 reseña)")).toBeInTheDocument();
		expect(
			screen.getByRole("img", { name: /de 5 estrellas; 1 reseña$/ }),
		).toBeInTheDocument();
	});

	it("renders the average score, review count and each review item", async () => {
		get.mockResolvedValue(ratingsFixture);
		render(<ReviewsSection lodgingId="1" user={null} />);

		expect(get).toHaveBeenCalledWith("/ratings/lodging/1");
		expect(await screen.findByText("4.5")).toBeInTheDocument();
		expect(screen.getByText("(2 reseñas)")).toBeInTheDocument();
		expect(
			screen.getByRole("img", {
				name: "Puntaje promedio 4.5 de 5 estrellas; 2 reseñas",
			}),
		).toBeInTheDocument();
		expect(
			screen.getByRole("list", { name: "Opiniones de huéspedes" }),
		).toBeInTheDocument();
		expect(screen.getByText("Ana")).toBeInTheDocument();
		expect(screen.getByText("Excelente lugar")).toBeInTheDocument();
		expect(screen.getByText("Beto")).toBeInTheDocument();

		const renderedScores = screen.getAllByRole("img", {
			name: /Puntaje [45] de 5 estrellas/,
		});
		expect(renderedScores).toHaveLength(2);
		for (const score of renderedScores) {
			expect(within(score).getAllByText("★")).toHaveLength(5);
			for (const glyph of within(score).getAllByText("★")) {
				expect(glyph).toHaveAttribute("aria-hidden", "true");
			}
		}
	});
	it("formats review dates using the es-AR locale", async () => {
		const expectedDate = new Date("2026-01-15T12:00:00").toLocaleDateString(
			"es-AR",
		);
		get.mockResolvedValue({
			average: 5,
			count: 1,
			ratings: [
				{
					id: 1,
					userName: "Ana",
					score: 5,
					comment: "Excelente lugar",
					createdAt: "2026-01-15T12:00:00",
				},
			],
		});
		const dateSpy = vi.spyOn(Date.prototype, "toLocaleDateString");
		try {
			render(<ReviewsSection lodgingId="1" user={null} />);

			expect(await screen.findByText(expectedDate)).toBeInTheDocument();
			expect(dateSpy).toHaveBeenCalledWith("es-AR");
		} finally {
			dateSpy.mockRestore();
		}
	});
});

describe("ReviewsSection - empty state", () => {
	it("shows Sin reseñas instead of 0.0 and empty stars when there are no ratings yet", async () => {
		get.mockResolvedValue({ average: 0, count: 0, ratings: [] });
		render(<ReviewsSection lodgingId="1" user={null} />);

		expect(
			await screen.findByText("Todavía no hay reseñas para este alojamiento."),
		).toBeInTheDocument();
		expect(screen.getByText("Sin reseñas")).toBeInTheDocument();
		expect(screen.queryByText("0.0")).not.toBeInTheDocument();
		expect(screen.queryByText("(0 reseñas)")).not.toBeInTheDocument();
		expect(
			screen.queryByRole("img", { name: /Puntaje promedio/ }),
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole("list", { name: "Opiniones de huéspedes" }),
		).not.toBeInTheDocument();
	});

	it("does not display a fake 0.0 score while ratings are loading", () => {
		get.mockReturnValue(new Promise(() => {}));
		render(<ReviewsSection lodgingId="1" user={null} />);

		expect(screen.getByText("Cargando reseñas...")).toBeInTheDocument();
		expect(screen.queryByText("0.0")).not.toBeInTheDocument();
		expect(
			screen.queryByRole("img", { name: /Puntaje promedio/ }),
		).not.toBeInTheDocument();
	});
});

describe("ReviewsSection - ratings loading and recovery", () => {
	it("shows an accessible ratings error and retries the initial request", async () => {
		const ratingsResponses = [
			Promise.reject(new Error("network")),
			Promise.resolve(ratingsFixture),
		];
		get.mockImplementation((endpoint) =>
			endpoint === "/ratings/lodging/1"
				? ratingsResponses.shift()
				: Promise.resolve(null),
		);
		const user = userEvent.setup();
		render(<ReviewsSection lodgingId="1" user={null} />);

		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("No pudimos cargar las reseñas.");
		await user.click(within(alert).getByRole("button", { name: "Reintentar" }));

		expect(await screen.findByText("4.5")).toBeInTheDocument();
		expect(ratingsResponses).toHaveLength(0);
	});
});

describe("ReviewsSection - anonymous visitor", () => {
	it("does not request eligibility and shows no submission form", async () => {
		get.mockResolvedValue(ratingsFixture);
		render(<ReviewsSection lodgingId="1" user={null} />);

		await screen.findByText("4.5");

		expect(get).not.toHaveBeenCalledWith(
			expect.stringContaining("eligibility"),
		);
		expect(screen.queryByText("Dejá tu reseña")).not.toBeInTheDocument();
	});
});

describe("ReviewsSection - eligibility loading", () => {
	it("shows an accessible loading state and no submission form while eligibility is pending", async () => {
		const eligibilityDeferred = deferred();
		get.mockImplementation(
			makeGetMock({ eligibility: eligibilityDeferred.promise }),
		);
		render(<ReviewsSection lodgingId="1" user={loggedUser} />);

		await screen.findByText("4.5");

		expect(screen.getByRole("status")).toHaveTextContent(/comprobando/i);
		expect(
			screen.queryByRole("button", { name: /estrella/ }),
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Enviar reseña" }),
		).not.toBeInTheDocument();

		eligibilityDeferred.resolve({ eligible: true, reason: "ELIGIBLE" });
		expect(
			await screen.findByRole("button", { name: "Enviar reseña" }),
		).toBeInTheDocument();
	});
});

describe("ReviewsSection - ineligible user", () => {
	it("shows the completed-stay explanation and no submission form", async () => {
		get.mockImplementation(
			makeGetMock({
				eligibility: Promise.resolve({
					eligible: false,
					reason: "COMPLETED_STAY_REQUIRED",
				}),
			}),
		);
		render(<ReviewsSection lodgingId="1" user={loggedUser} />);

		await screen.findByText("4.5");

		expect(
			await screen.findByText(/no podés dejar una reseña/i),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Enviar reseña" }),
		).not.toBeInTheDocument();
	});
});

describe("ReviewsSection - eligibility failure", () => {
	it("shows an accessible error with retry and becomes eligible after a successful retry", async () => {
		let eligibilityCalls = 0;
		get.mockImplementation((endpoint) => {
			if (endpoint.endsWith("/eligibility")) {
				eligibilityCalls += 1;
				return eligibilityCalls === 1
					? Promise.reject(new Error("network"))
					: Promise.resolve({ eligible: true, reason: "ELIGIBLE" });
			}
			return Promise.resolve(ratingsFixture);
		});
		const user = userEvent.setup();
		render(<ReviewsSection lodgingId="1" user={loggedUser} />);

		await screen.findByText("4.5");

		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent(/no pudimos comprobar/i);

		await user.click(within(alert).getByRole("button", { name: "Reintentar" }));

		expect(
			await screen.findByRole("button", { name: "Enviar reseña" }),
		).toBeInTheDocument();
		expect(eligibilityCalls).toBe(2);
	});
});

describe("ReviewsSection - eligible submission form", () => {
	it("renders five accessible, individually-named score controls and a disabled submit until a score is picked", async () => {
		get.mockImplementation(makeGetMock());
		render(<ReviewsSection lodgingId="1" user={loggedUser} />);

		await screen.findByText("4.5");

		const submit = await screen.findByRole("button", { name: "Enviar reseña" });
		expect(submit).toBeDisabled();

		for (const label of [
			"1 estrella",
			"2 estrellas",
			"3 estrellas",
			"4 estrellas",
			"5 estrellas",
		]) {
			expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
		}
		expect(screen.getByRole("group", { name: "Puntaje" })).toBeInTheDocument();
		expect(screen.getByLabelText("Comentario")).toBeInTheDocument();
	});

	it("lets keyboard users reach and activate a score", async () => {
		get.mockImplementation(makeGetMock());
		const user = userEvent.setup();
		render(<ReviewsSection lodgingId="1" user={loggedUser} />);

		await screen.findByText("4.5");
		const firstScore = await screen.findByRole("button", {
			name: "1 estrella",
		});
		firstScore.focus();
		await user.tab();

		const secondScore = screen.getByRole("button", { name: "2 estrellas" });
		expect(secondScore).toHaveFocus();
		await user.keyboard("[Space]");
		expect(secondScore).toHaveAttribute("aria-pressed", "true");
		expect(screen.getByRole("button", { name: "Enviar reseña" })).toBeEnabled();
	});

	it("shows a pending label and prevents duplicate submits while the request is in flight", async () => {
		const submission = deferred();
		get.mockImplementation(makeGetMock());
		post.mockReturnValue(submission.promise);
		const user = userEvent.setup();
		render(<ReviewsSection lodgingId="1" user={loggedUser} />);

		await screen.findByText("4.5");
		await user.click(await screen.findByRole("button", { name: "1 estrella" }));
		const submit = screen.getByRole("button", { name: "Enviar reseña" });
		await user.click(submit);

		expect(screen.getByRole("button", { name: "Enviando..." })).toBeDisabled();
		await user.click(submit);
		expect(post).toHaveBeenCalledTimes(1);

		submission.resolve(undefined);
		expect(
			await screen.findByRole("button", { name: "Enviar reseña" }),
		).toBeDisabled();
	});
});

describe("ReviewsSection - successful submission", () => {
	it("refreshes the average/count and clears the form after a successful submit", async () => {
		const refreshedFixture = {
			average: 4.7,
			count: 3,
			ratings: [
				...ratingsFixture.ratings,
				{
					id: 3,
					userName: "Test User",
					score: 5,
					comment: "Genial",
					createdAt: "2026-03-01",
				},
			],
		};
		get.mockImplementation(
			makeGetMock({ ratingsSequence: [ratingsFixture, refreshedFixture] }),
		);
		post.mockResolvedValue(undefined);
		const user = userEvent.setup();
		render(<ReviewsSection lodgingId="1" user={loggedUser} />);

		await screen.findByText("4.5");
		await user.click(await screen.findByRole("button", { name: "1 estrella" }));

		const textarea = screen.getByPlaceholderText("Contá tu experiencia...");
		await user.type(textarea, "Genial");

		await user.click(screen.getByRole("button", { name: "Enviar reseña" }));

		expect(post).toHaveBeenCalledWith("/ratings", {
			lodgingId: "1",
			score: 1,
			comment: "Genial",
		});
		expect(await screen.findByText("4.7")).toBeInTheDocument();
		expect(screen.getByText("(3 reseñas)")).toBeInTheDocument();
		expect(textarea.value).toBe("");
	});
});

describe("ReviewsSection - failed submission", () => {
	it("shows a generic accessible error when the failed request has no message", async () => {
		get.mockImplementation(makeGetMock());
		post.mockRejectedValue({});
		const user = userEvent.setup();
		render(<ReviewsSection lodgingId="1" user={loggedUser} />);

		await screen.findByText("4.5");
		await user.click(await screen.findByRole("button", { name: "1 estrella" }));
		await user.click(screen.getByRole("button", { name: "Enviar reseña" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"No pudimos enviar tu reseña.",
		);
	});

	it("shows an inline non-success message, keeps the score and comment, and never uses window.alert", async () => {
		get.mockImplementation(makeGetMock());
		post.mockRejectedValue(new Error("Ya calificaste este alojamiento"));
		const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
		const user = userEvent.setup();
		render(<ReviewsSection lodgingId="1" user={loggedUser} />);

		await screen.findByText("4.5");
		await user.click(
			await screen.findByRole("button", { name: "2 estrellas" }),
		);

		const textarea = screen.getByLabelText("Comentario");
		await user.type(textarea, "Mal");

		await user.click(screen.getByRole("button", { name: "Enviar reseña" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Ya calificaste este alojamiento",
		);
		expect(textarea.value).toBe("Mal");
		expect(textarea).toHaveAttribute("aria-invalid", "true");
		expect(textarea).toHaveAttribute(
			"aria-describedby",
			"reviews-1-submit-error",
		);
		expect(screen.getByRole("button", { name: "2 estrellas" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		expect(alertSpy).not.toHaveBeenCalled();

		const submit = screen.getByRole("button", { name: "Enviar reseña" });
		await waitFor(() => expect(submit).toBeEnabled());
		expect(submit).toHaveFocus();
		await user.tab();
		expect(
			screen.getByRole("heading", { name: "Opiniones de huéspedes" }),
		).toBeInTheDocument();
		await user.tab({ shift: true });
		expect(submit).toHaveFocus();

		await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
		alertSpy.mockRestore();
	});
});

describe("ReviewsSection - container queries contract", () => {
	it("establishes inline-size containment on .ratings-section and uses @container for narrow layout", () => {
		const css = readFileSync(
			"src/components/ReviewsSection/ReviewsSection.css",
			"utf8",
		);

		expect(css).toMatch(
			/\.ratings-section\s*\{[^}]*container-type:\s*inline-size;/s,
		);
		expect(css).toMatch(
			/@container\s+[\w-]*\s*\(max-width:\s*480px\)\s*\{[\s\S]*?\.ratings-alert,[\s\S]*?\.eligibility-alert[\s\S]*?\.review-date/,
		);
		expect(css).not.toMatch(/@media\s*\(max-width:\s*480px\)/);
	});
});

describe("ReviewsSection - star contrast contract", () => {
	it("defines --star-filled as #c2410c meeting WCAG AA contrast on page and raised surfaces", () => {
		const css = readFileSync(
			"src/components/ReviewsSection/ReviewsSection.css",
			"utf8",
		);
		const sectionRule = rule(css, ".ratings-section");
		const filledRule = rule(css, ".star-filled");
		const selectorFilledRule = rule(css, ".star-selector button.star-filled");

		expect(sectionRule).toMatch(/--star-filled:\s*#c2410c/i);
		expect(filledRule).toMatch(/color:\s*var\(--star-filled\)/);
		expect(selectorFilledRule).toMatch(/color:\s*var\(--star-filled\)/);
		expect(contrast("#c2410c", "#F4F4F9")).toBeGreaterThanOrEqual(4.5);
		expect(contrast("#c2410c", "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
	});
});
