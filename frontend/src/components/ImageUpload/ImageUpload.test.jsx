import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ImageUpload from "./ImageUpload";
import { uploadImage } from "../../services/uploadService";

vi.mock("../../services/uploadService", async (importOriginal) => {
	const actual = await importOriginal();
	return { ...actual, uploadImage: vi.fn(actual.uploadImage) };
});

function makeFile(name = "photo.png") {
	return new File(["fake-image-content"], name, { type: "image/png" });
}

beforeEach(() => {
	document.cookie =
		"XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
});

afterEach(() => {
	vi.unstubAllGlobals();
	document.cookie =
		"XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
});

describe("ImageUpload - successful upload", () => {
	it("delegates the selected file to uploadImage", async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValue(
				Response.json({ url: "https://example.com/uploaded.png" }),
			);
		vi.stubGlobal("fetch", fetchMock);

		render(<ImageUpload urls={[]} onUrlsChange={vi.fn()} />);

		const file = makeFile();
		await userEvent.upload(document.getElementById("imageUpload"), file);

		await waitFor(() => {
			expect(uploadImage).toHaveBeenCalledWith(file);
		});
	});

	it("calls onUrlsChange with the new image url when the upload succeeds", async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValue(
				Response.json({ url: "https://example.com/uploaded.png" }),
			);
		vi.stubGlobal("fetch", fetchMock);

		const onUrlsChange = vi.fn();
		render(<ImageUpload urls={[]} onUrlsChange={onUrlsChange} />);

		const input = document.getElementById("imageUpload");
		await userEvent.upload(input, makeFile());

		await waitFor(() => {
			expect(onUrlsChange).toHaveBeenCalledWith([
				"https://example.com/uploaded.png",
			]);
		});
	});

	it("sends credentials: 'include' and the X-XSRF-TOKEN header, without an Authorization header", async () => {
		document.cookie = "XSRF-TOKEN=csrf-abc; path=/";
		const fetchMock = vi
			.fn()
			.mockResolvedValue(
				Response.json({ url: "https://example.com/uploaded.png" }),
			);
		vi.stubGlobal("fetch", fetchMock);

		const onUrlsChange = vi.fn();
		render(<ImageUpload urls={[]} onUrlsChange={onUrlsChange} />);

		const input = document.getElementById("imageUpload");
		await userEvent.upload(input, makeFile());

		await waitFor(() => {
			expect(fetchMock).toHaveBeenCalled();
		});

		const [, config] = fetchMock.mock.calls[0];
		expect(config.credentials).toBe("include");
		expect(config.headers).toMatchObject({ "X-XSRF-TOKEN": "csrf-abc" });
		expect(config.headers).not.toHaveProperty("Authorization");
		expect(config.headers).not.toHaveProperty("Content-Type");
		expect(config.signal).toBeInstanceOf(AbortSignal);
	});
});

describe("ImageUpload - failed upload", () => {
	it("shows the backend error message for a 400 response and does not update urls", async () => {
		const errorMessage = "Only JPEG, PNG, WebP and GIF images are allowed.";
		const fetchMock = vi
			.fn()
			.mockResolvedValue(
				Response.json({ error: errorMessage }, { status: 400 }),
			);
		vi.stubGlobal("fetch", fetchMock);

		const onUrlsChange = vi.fn();
		render(<ImageUpload urls={[]} onUrlsChange={onUrlsChange} />);

		await userEvent.upload(document.getElementById("imageUpload"), makeFile());

		expect(await screen.findByText(errorMessage)).toBeInTheDocument();
		expect(onUrlsChange).not.toHaveBeenCalled();
	});

	it("shows the backend error message for a 413 response and does not update urls", async () => {
		const errorMessage = "The uploaded file is too large.";
		const fetchMock = vi
			.fn()
			.mockResolvedValue(
				Response.json({ error: errorMessage }, { status: 413 }),
			);
		vi.stubGlobal("fetch", fetchMock);

		const onUrlsChange = vi.fn();
		render(<ImageUpload urls={[]} onUrlsChange={onUrlsChange} />);

		await userEvent.upload(document.getElementById("imageUpload"), makeFile());

		expect(await screen.findByText(errorMessage)).toBeInTheDocument();
		expect(onUrlsChange).not.toHaveBeenCalled();
	});

	it("keeps the generic message for a 5xx and does not call onUrlsChange", async () => {
		const responseBody = vi
			.fn()
			.mockResolvedValue(JSON.stringify({ error: "Internal server error." }));
		const fetchMock = vi.fn().mockResolvedValue({
			ok: false,
			status: 500,
			text: responseBody,
		});
		vi.stubGlobal("fetch", fetchMock);

		const onUrlsChange = vi.fn();
		render(<ImageUpload urls={[]} onUrlsChange={onUrlsChange} />);

		const input = document.getElementById("imageUpload");
		await userEvent.upload(input, makeFile());

		expect(await screen.findByText(/no se pudo subir/i)).toBeInTheDocument();
		expect(
			screen.queryByText("Internal server error."),
		).not.toBeInTheDocument();
		expect(responseBody).toHaveBeenCalled();
		expect(onUrlsChange).not.toHaveBeenCalled();
	});

	it.each([
		["a malformed body", "{invalid JSON"],
		["an absent error field", "{}"],
		["an empty error field", JSON.stringify({ error: "   " })],
	])(
		"shows the generic error for a 400 response with %s",
		async (_description, responseBody) => {
			const fetchMock = vi
				.fn()
				.mockResolvedValue(new Response(responseBody, { status: 400 }));
			vi.stubGlobal("fetch", fetchMock);

			const onUrlsChange = vi.fn();
			render(<ImageUpload urls={[]} onUrlsChange={onUrlsChange} />);

			await userEvent.upload(
				document.getElementById("imageUpload"),
				makeFile(),
			);

			expect(await screen.findByText(/no se pudo subir/i)).toBeInTheDocument();
			expect(onUrlsChange).not.toHaveBeenCalled();
		},
	);

	it("shows the generic Spanish error message when fetch itself rejects (network error), not the raw exception text", async () => {
		const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));
		vi.stubGlobal("fetch", fetchMock);

		const onUrlsChange = vi.fn();
		render(<ImageUpload urls={[]} onUrlsChange={onUrlsChange} />);

		const input = document.getElementById("imageUpload");
		await userEvent.upload(input, makeFile());

		expect(await screen.findByText(/no se pudo subir/i)).toBeInTheDocument();
		expect(screen.queryByText("network down")).not.toBeInTheDocument();
		expect(onUrlsChange).not.toHaveBeenCalled();
	});
});

describe("ImageUpload - remove image controls", () => {
	it("exposes numbered accessible labels on remove buttons and hides the decorative glyph", async () => {
		const onUrlsChange = vi.fn();
		const user = userEvent.setup();
		render(
			<ImageUpload
				urls={[
					"https://example.com/first.png",
					"https://example.com/second.png",
				]}
				onUrlsChange={onUrlsChange}
			/>,
		);

		const removeFirst = screen.getByRole("button", {
			name: "Eliminar imagen 1",
		});
		const removeSecond = screen.getByRole("button", {
			name: "Eliminar imagen 2",
		});
		expect(removeFirst.querySelector('[aria-hidden="true"]')).toHaveTextContent(
			"×",
		);
		expect(
			removeSecond.querySelector('[aria-hidden="true"]'),
		).toHaveTextContent("×");

		await user.click(removeFirst);
		expect(onUrlsChange).toHaveBeenCalledWith([
			"https://example.com/second.png",
		]);
	});
});
