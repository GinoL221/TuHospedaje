import { contrast, readCss, readSource, rule } from "./test/cssContractUtils";

describe("approved visual integration contracts", () => {
	it("keeps the Home search action colored, readable, and visibly distinct by state", () => {
		const css = readCss("src/pages/Home/Home.css");

		expect(rule(css, ".btn-search")).toMatch(
			/background-color:\s*var\(--action-primary-bg\)/,
		);
		expect(rule(css, ".btn-search")).toMatch(/color:\s*#ffffff/);
		expect(rule(css, ".btn-search:hover")).toMatch(
			/background-color:\s*var\(--action-primary-hover-bg\)/,
		);
		expect(rule(css, ".btn-search:focus-visible")).toMatch(
			/outline:\s*3px solid var\(--secondary\)/,
		);
	});

	it("scopes the refreshed calendar states and practical targets to Home", () => {
		const css = readCss("src/pages/Home/Home.css");
		const formSource = readSource("src/pages/Home/SearchForm.jsx");
		const pickerSource = readSource("src/pages/Home/SearchDatePicker.jsx");

		expect(formSource.match(/<LazySearchDatePicker\b/g)).toHaveLength(2);
		expect(pickerSource).toMatch(/registerLocale\("es", es\)/);
		expect(pickerSource).toMatch(/locale="es"/);
		expect(pickerSource).toMatch(/popperClassName="home-datepicker-popper"/);
		expect(rule(css, ".home .react-datepicker__navigation")).toMatch(
			/width:\s*44px/,
		);
		expect(css).toMatch(
			/\.home \.react-datepicker__day-name,\s*\.home \.react-datepicker__day\s*\{[^}]*width:\s*44px[^}]*height:\s*44px/s,
		);
		expect(css).toMatch(/\.home \.react-datepicker__day:focus-visible/);
		expect(css).toMatch(/\.home \.react-datepicker__day--keyboard-selected/);
		expect(css).toMatch(/\.home \.react-datepicker__day--disabled/);
	});

	it("optically aligns the Home calendar chevrons symmetrically", () => {
		const css = readCss("src/pages/Home/Home.css");
		const icon = rule(css, ".home .react-datepicker__navigation-icon");
		const chevron = rule(
			css,
			".home .react-datepicker__navigation-icon::before",
		);
		const next = rule(
			css,
			".home .react-datepicker__navigation-icon--next::before",
		);
		const previous = rule(
			css,
			".home .react-datepicker__navigation-icon--previous::before",
		);

		expect(icon).toMatch(/position:\s*absolute/);
		expect(icon).toMatch(/inset:\s*0/);
		// Rotated border glyphs carry more visual weight above their box center.
		expect(chevron).toMatch(/top:\s*calc\(50% \+ 4px\)/);
		expect(chevron).toMatch(/left:\s*50%/);
		expect(next).toMatch(
			/transform:\s*translate\(-50%,\s*-50%\) rotate\(45deg\)/,
		);
		expect(previous).toMatch(
			/transform:\s*translate\(-50%,\s*-50%\) rotate\(225deg\)/,
		);
	});

	it("renders Home weekday labels as petroleum text on the light weekday surface", () => {
		const css = readCss("src/pages/Home/Home.css");
		const weekdayRow = rule(css, ".home .react-datepicker__day-names");
		const weekday = rule(css, ".home .react-datepicker__day-name");
		const month = rule(css, ".home .react-datepicker__current-month");

		expect(weekdayRow).toMatch(/background-color:\s*var\(--bg\)/);
		expect(weekdayRow).toMatch(/border-top:\s*1px solid var\(--accent\)/);
		expect(weekday).toMatch(/color:\s*var\(--secondary\)/);
		expect(month).toMatch(/color:\s*var\(--bg\)/);
		expect(contrast("#264653", "#F4F4F9")).toBeGreaterThanOrEqual(4.5);
		expect(contrast("#F4F4F9", "#264653")).toBeGreaterThanOrEqual(4.5);
	});

	it("uses the approved month title and city suggestion visual contracts", () => {
		const css = readCss("src/pages/Home/Home.css");
		const source = readSource("src/pages/Home/SearchForm.jsx");
		const month = rule(css, ".home .react-datepicker__current-month");
		const suggestions = rule(css, ".city-suggestions");
		const option = rule(css, ".city-suggestions li");

		expect(month).toMatch(/font-size:\s*1\.125rem/);
		expect(month).toMatch(/font-weight:\s*700/);
		expect(month).toMatch(/text-transform:\s*capitalize/);
		expect(month).toMatch(/min-height:\s*44px/);
		expect(suggestions).toMatch(/border:\s*2px solid var\(--accent\)/);
		expect(suggestions).toMatch(/max-height:\s*220px/);
		expect(suggestions).toMatch(/overflow-y:\s*auto/);
		expect(option).toMatch(/min-height:\s*44px/);
		expect(css).toMatch(/\.city-suggestions li\.is-active/);
		expect(source).toMatch(/role="combobox"/);
		expect(source).toMatch(/role="listbox"/);
		expect(source).toMatch(/role="option"/);
		expect(contrast("#2A9D8F", "#F4F4F9")).toBeGreaterThanOrEqual(3);
		expect(contrast("#F4F4F9", "#264653")).toBeGreaterThanOrEqual(4.5);
	});

	it("reserves the fixed Header and stable breathing room on both auth pages", () => {
		const css = readCss("src/assets/css/auth.css");
		const container = rule(css, ".login-container");

		expect(container).toMatch(/align-items:\s*flex-start/);
		expect(container).toMatch(
			/padding:\s*calc\(var\(--site-header-height\) \+ 48px\) 20px 96px/,
		);
		expect(container).not.toMatch(/align-items:\s*center/);
	});
});
