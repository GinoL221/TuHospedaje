import { useRef } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { readCss, rule } from "../../test/cssContractUtils";
import SearchDatePicker from "./SearchDatePicker";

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

function ControlledSearchDatePicker({ id = "home-check-in" }) {
	const containerRef = useRef(null);
	return (
		<SearchDatePicker
			id={id}
			name="checkIn"
			selected={null}
			onChange={() => {}}
			ariaLabel="Check-in"
			placeholderText="dd/mm/aaaa"
			containerRef={containerRef}
			instruction="Elegí la entrada"
		/>
	);
}

describe("SearchDatePicker Escape focus restoration", () => {
	it("restores focus to the input after two animation frames when pressing Escape from the input without reopening", async () => {
		const frames = [];
		const rafSpy = vi
			.spyOn(window, "requestAnimationFrame")
			.mockImplementation((callback) => {
				frames.push(callback);
				return frames.length;
			});
		const cafSpy = vi
			.spyOn(window, "cancelAnimationFrame")
			.mockImplementation(() => {});

		try {
			const user = userEvent.setup();
			render(<ControlledSearchDatePicker />);

			const input = screen.getByRole("textbox", { name: "Check-in" });
			await user.click(input);
			expect(document.querySelector(".home-datepicker-popper")).not.toBeNull();

			await user.keyboard("{Escape}");

			// Simulate react-datepicker's deferBlur dropping focus to body before the second rAF.
			document.activeElement?.blur?.();
			expect(document.activeElement).toBe(document.body);
			expect(document.querySelector(".home-datepicker-popper")).toBeNull();

			// First frame must not restore focus yet; second frame restores it.
			expect(frames.length).toBeGreaterThanOrEqual(1);
			const batch1 = frames.splice(0, frames.length);
			await act(async () => {
				batch1.forEach((cb) => cb(16));
			});
			expect(document.activeElement).toBe(document.body);
			expect(frames.length).toBeGreaterThanOrEqual(1);

			const batch2 = frames.splice(0, frames.length);
			await act(async () => {
				batch2.forEach((cb) => cb(32));
			});
			expect(input).toHaveFocus();
			expect(document.querySelector(".home-datepicker-popper")).toBeNull();
		} finally {
			rafSpy.mockRestore();
			cafSpy.mockRestore();
		}
	});

	it("focuses input synchronously on day Escape and CalendarStep close, and never steals focus after an outside click or Check-in -> Check-out switch", async () => {
		const queue = new Map();
		let nextId = 1;
		const rafSpy = vi
			.spyOn(window, "requestAnimationFrame")
			.mockImplementation((cb) => {
				const id = nextId++;
				queue.set(id, cb);
				return id;
			});
		const cafSpy = vi
			.spyOn(window, "cancelAnimationFrame")
			.mockImplementation((id) => {
				queue.delete(id);
			});
		const flushFrames = async () => {
			for (const ts of [16, 32]) {
				const batch = [...queue.values()];
				queue.clear();
				await act(async () => {
					batch.forEach((cb) => cb(ts));
				});
			}
		};

		function DualPickersHarness() {
			const inRef = useRef(null);
			const outRef = useRef(null);
			return (
				<div>
					<a href="#outside">Outside Link</a>
					<SearchDatePicker
						id="search-In"
						name="checkIn"
						selected={null}
						onChange={() => {}}
						ariaLabel="Check-in"
						placeholderText="dd/mm/aaaa"
						containerRef={inRef}
						instruction="Elegí la entrada"
					/>
					<SearchDatePicker
						id="search-Out"
						name="checkOut"
						selected={null}
						onChange={() => {}}
						ariaLabel="Check-out"
						placeholderText="dd/mm/aaaa"
						containerRef={outRef}
						instruction="Elegí la salida"
					/>
				</div>
			);
		}

		try {
			const user = userEvent.setup();
			render(<DualPickersHarness />);
			const checkIn = screen.getByRole("textbox", { name: "Check-in" });
			const checkOut = screen.getByRole("textbox", { name: "Check-out" });
			const outside = screen.getByRole("link", { name: "Outside Link" });

			// 1. CalendarStep close button focuses Check-in synchronously
			await user.click(checkIn);
			await user.click(
				screen.getByRole("button", { name: "Cerrar calendario" }),
			);
			expect(checkIn).toHaveFocus();
			await flushFrames();

			// 2. Escape from a day focuses Check-in synchronously so Tab reaches Check-out
			await user.click(checkIn);
			const day = document.querySelector(
				'.react-datepicker__day:not(.react-datepicker__day--disabled)[tabindex="0"]',
			);
			await act(async () => {
				day.focus();
			});
			await user.keyboard("{Escape}");
			expect(checkIn).toHaveFocus();
			await user.tab();
			expect(checkOut).toHaveFocus();
			await flushFrames();
			expect(checkOut).toHaveFocus();

			// 3. Outside click immediately after input Escape is not stolen by pending rAFs
			await user.click(checkIn);
			await user.keyboard("{Escape}");
			await user.click(outside);
			expect(outside).toHaveFocus();
			await flushFrames();
			expect(outside).toHaveFocus();

			// 4. Switching Check-in -> Check-out immediately after input Escape preserves Check-out focus and open popper
			await user.click(checkIn);
			await user.keyboard("{Escape}");
			await user.click(checkOut);
			expect(checkOut).toHaveFocus();
			await flushFrames();
			expect(checkOut).toHaveFocus();
			expect(document.querySelector(".home-datepicker-popper")).not.toBeNull();
		} finally {
			rafSpy.mockRestore();
			cafSpy.mockRestore();
		}
	});

	it("restores focus after two animation frames when pressing Escape from the input and cancels pending frames on unmount", async () => {
		const scheduled = new Map();
		let nextId = 1;
		const rafSpy = vi
			.spyOn(window, "requestAnimationFrame")
			.mockImplementation((callback) => {
				const id = nextId++;
				scheduled.set(id, callback);
				return id;
			});
		const cafSpy = vi
			.spyOn(window, "cancelAnimationFrame")
			.mockImplementation((id) => {
				scheduled.delete(id);
			});

		try {
			const user = userEvent.setup();
			const { unmount } = render(<ControlledSearchDatePicker />);

			const input = screen.getByRole("textbox", { name: "Check-in" });
			await user.click(input);
			expect(document.querySelector(".home-datepicker-popper")).not.toBeNull();

			await user.keyboard("{Escape}");
			expect(document.querySelector(".home-datepicker-popper")).toBeNull();
			expect(scheduled.size).toBeGreaterThan(0);

			const focusSpy = vi.spyOn(input, "focus");
			unmount();
			expect(cafSpy).toHaveBeenCalled();

			// Flushing any unrelated library rAF callbacks must not restore focus.
			await act(async () => {
				for (const cb of [...scheduled.values()]) {
					cb(16);
				}
			});
			expect(focusSpy).not.toHaveBeenCalled();
		} finally {
			rafSpy.mockRestore();
			cafSpy.mockRestore();
		}
	});
});
