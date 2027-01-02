import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { readCss, rule } from "../../test/cssContractUtils";

vi.mock("../../services/api", () => ({
	get: vi.fn(() => Promise.resolve(["Bariloche"])),
}));

async function importGatedSearchForm() {
	vi.resetModules();
	let resolveChunk;
	vi.doMock("./SearchDatePicker", async () => {
		const actual = await vi.importActual("./SearchDatePicker");
		await new Promise((resolve) => {
			resolveChunk = resolve;
		});
		return actual;
	});
	const { default: SearchForm } = await import("./SearchForm");
	return { SearchForm, getResolver: () => resolveChunk };
}

describe("SearchForm lazy datepicker focus and layout contracts", () => {
	afterEach(() => {
		vi.doUnmock("./SearchDatePicker");
	});

	it("focuses the missing date fallback input when submitted with a single URL date before datepicker loads", async () => {
		const { SearchForm, getResolver } = await importGatedSearchForm();
		const user = userEvent.setup();
		render(
			<MemoryRouter>
				<SearchForm
					initialCity=""
					categories={[]}
					stay={{ checkIn: "2027-02-10" }}
					showPostcard={true}
				/>
			</MemoryRouter>,
		);

		await user.click(screen.getByRole("button", { name: "Buscar" }));

		const checkOut = screen.getByRole("textbox", { name: "Check-out" });
		expect(checkOut).toHaveAttribute("aria-invalid", "true");
		expect(checkOut).toHaveAttribute("aria-describedby", "home-search-error");
		expect(checkOut).toHaveFocus();

		await waitFor(() => expect(getResolver()).toBeTypeOf("function"), {
			timeout: 5000,
		});
		await act(async () => {
			getResolver()();
		});
		await waitFor(
			() => {
				expect(
					screen.getByRole("textbox", { name: "Check-out" }),
				).not.toHaveAttribute("readonly");
			},
			{ timeout: 5000 },
		);
		expect(screen.getByRole("textbox", { name: "Check-out" })).toHaveFocus();
	});

	it("does not steal focus or open the calendar if focus leaves the date field before the lazy chunk resolves", async () => {
		const { SearchForm, getResolver } = await importGatedSearchForm();
		const user = userEvent.setup();
		render(
			<MemoryRouter>
				<SearchForm
					initialCity=""
					categories={[]}
					stay={{}}
					showPostcard={true}
				/>
			</MemoryRouter>,
		);

		const city = screen.getByRole("combobox", { name: "Ciudad" });
		const checkIn = screen.getByRole("textbox", { name: "Check-in" });

		await act(async () => {
			checkIn.focus();
		});
		await waitFor(() => expect(getResolver()).toBeTypeOf("function"), {
			timeout: 5000,
		});
		await user.click(city);
		expect(city).toHaveFocus();

		await act(async () => {
			getResolver()();
		});

		await waitFor(
			() => {
				expect(
					screen.getByRole("textbox", { name: "Check-in" }),
				).not.toHaveAttribute("readonly");
			},
			{ timeout: 5000 },
		);

		expect(city).toHaveFocus();
		expect(document.querySelector(".home-datepicker-popper")).toBeNull();
	});

	it("pins display: block on Home datepicker wrappers so lazy CSS injection does not shift form height", () => {
		const css = readCss("src/pages/Home/Home.css");
		const wrapperRule = rule(
			css,
			".search-card .react-datepicker-wrapper,\n.search-card .react-datepicker__input-container",
		);
		expect(wrapperRule).toMatch(/display:\s*block/);
	});
});
