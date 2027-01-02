import { contrast, readCss, rule } from "./test/cssContractUtils";

describe("admin shell contract", () => {
	it("keeps the admin top bar on the product's light surface, not a brand-orange panel", () => {
		const css = readCss("src/pages/Admin/Admin.css");
		const topbar = rule(css, ".admin-topbar");

		expect(topbar).toBeDefined();
		expect(topbar).toMatch(/background:\s*var\(--surface-raised\)/);
		expect(topbar).toMatch(/border-bottom:\s*1px solid var\(--border-subtle\)/);
		expect(topbar).not.toMatch(/background:\s*var\(--primary\)/);
	});

	it("keeps the top bar text and buttons on petrol, which clears AA on the light surface", () => {
		const css = readCss("src/pages/Admin/Admin.css");

		expect(rule(css, ".admin-topbar-title")).toMatch(
			/color:\s*var\(--secondary\)/,
		);
		expect(rule(css, ".admin-topbar-name")).toMatch(
			/color:\s*var\(--secondary\)/,
		);
		expect(rule(css, ".admin-btn-logout")).toMatch(
			/color:\s*var\(--secondary\)/,
		);
		expect(contrast("#264653", "#ffffff")).toBeGreaterThanOrEqual(4.5);
		// The pair this replaced: white on brand orange.
		expect(contrast("#ffffff", "#FF6B35")).toBeLessThan(3);
	});

	it("allows horizontal scrolling in admin content area on narrow windows", () => {
		const css = readCss("src/pages/Admin/Admin.css");
		const contentRule = rule(css, ".admin-content");

		expect(contentRule).toBeDefined();
		expect(contentRule).toMatch(/overflow-x:\s*auto/);
		expect(contentRule).not.toMatch(/overflow-x:\s*hidden/);
	});

	it("preserves table column readability and collapses sidebar on narrow viewports", () => {
		const css = readCss("src/pages/Admin/Admin.css");
		const tableRule = rule(css, "table");

		expect(tableRule).toMatch(/min-width:\s*580px/);
		expect(css).toMatch(/@media\s*\(max-width:\s*900px\)/);
	});

	it("defines Admin semantic tokens in App.css without introducing --text-muted", () => {
		const appCss = readCss("src/App.css");

		expect(appCss).toMatch(/--content-muted:\s*#595959;/);
		expect(appCss).toMatch(/--accent-on-dark:\s*#7fd8cc;/);
		expect(appCss).toMatch(/--surface-on-dark-text:\s*#ffffff;/);
		expect(appCss).not.toMatch(/--text-muted\s*:/);
	});

	it("replaces hardcoded Admin.css colors with semantic tokens and color-mix", () => {
		const css = readCss("src/pages/Admin/Admin.css");

		expect(css).not.toMatch(/#7fd8cc/i);
		expect(css).not.toMatch(/#595959/i);
		expect(css).not.toMatch(/#d32f2f/i);
		expect(css).not.toMatch(/#1a4f6e/i);
		expect(css).not.toMatch(/#fff\b/i);
		expect(css).not.toContain("rgba(38, 70, 83, 0.03)");

		expect(rule(css, ".admin-sidebar-brand-sub")).toMatch(
			/color:\s*var\(--accent-on-dark\)/,
		);
		expect(rule(css, ".stat-label")).toMatch(/color:\s*var\(--content-muted\)/);
		expect(rule(css, ".required-dot::before")).toMatch(
			/color:\s*var\(--feedback-danger-text\)/,
		);
		expect(rule(css, ".required-note")).toMatch(
			/color:\s*var\(--feedback-danger-text\)/,
		);
		expect(rule(css, "tbody tr:hover")).toMatch(
			/background:\s*color-mix\(in srgb,\s*var\(--secondary\)\s*3%,\s*transparent\)/,
		);
		expect(rule(css, "th.sortable:hover")).toMatch(
			/background:\s*color-mix\(in srgb,\s*var\(--secondary\)\s*85%,\s*black\)/,
		);
	});

	it("styles scrollable admin table wrappers with focus-visible and sticky thead", () => {
		const css = readCss("src/pages/Admin/Admin.css");
		const wrapperRule = rule(css, ".admin-table-wrapper");
		const wrapperFocusRule = rule(css, ".admin-table-wrapper:focus-visible");
		const theadRule = rule(css, "table thead");

		expect(wrapperRule).toBeDefined();
		expect(wrapperRule).toMatch(/overflow:\s*auto/);
		expect(wrapperFocusRule).toBeDefined();
		expect(wrapperFocusRule).toMatch(/outline:/);
		expect(theadRule).toBeDefined();
		expect(theadRule).toMatch(/position:\s*sticky/);
		expect(theadRule).toMatch(/inset-block-start:\s*0/);
		expect(theadRule).toMatch(/z-index:\s*1/);
	});

	it("reserves bottom clearance in admin-content so the fixed FAB never covers the last table row", () => {
		const css = readCss("src/pages/Admin/Admin.css");
		const contentRule = rule(css, ".admin-content");
		const mobileBlock = css.match(
			/@media\s*\(max-width:\s*900px\)\s*\{([\s\S]*)\}\s*$/,
		)?.[1];

		expect(contentRule).toBeDefined();
		expect(contentRule).toMatch(/padding:\s*28px 32px 96px/);
		expect(mobileBlock).toBeDefined();
		expect(mobileBlock).toMatch(
			/\.admin-content\s*\{[^}]*padding:\s*20px 16px 96px/,
		);
	});

	it("uses high-contrast primary action tokens on .role-admin and checked feature checkboxes", () => {
		const css = readCss("src/pages/Admin/Admin.css");
		const roleAdminRule = rule(css, ".role-admin");
		const checkedFeatureRule = rule(
			css,
			".feature-checkbox:has(input:checked)",
		);

		expect(roleAdminRule).toBeDefined();
		expect(roleAdminRule).toMatch(/background:\s*var\(--action-primary-bg\)/);
		expect(roleAdminRule).toMatch(/color:\s*var\(--action-primary-fg\)/);
		expect(roleAdminRule).not.toMatch(/background:\s*var\(--primary\)/);

		expect(checkedFeatureRule).toBeDefined();
		expect(checkedFeatureRule).toMatch(
			/background:\s*var\(--action-primary-bg\)/,
		);
		expect(checkedFeatureRule).toMatch(
			/border-color:\s*var\(--action-primary-bg\)/,
		);
		expect(checkedFeatureRule).toMatch(/color:\s*var\(--action-primary-fg\)/);
		expect(checkedFeatureRule).not.toMatch(/background:\s*var\(--primary\)/);

		expect(contrast("#f4f4f9", "#264653")).toBeGreaterThanOrEqual(4.5);
	});

	it("styles .admin-load-error with danger feedback tokens and a 44px high-contrast retry button", () => {
		const css = readCss("src/pages/Admin/Admin.css");
		const loadErrorRule = rule(css, ".admin-load-error");
		const retryBtnRule = rule(css, ".admin-load-error button");
		const retryBtnFocusRule = rule(
			css,
			".admin-load-error button:focus-visible",
		);

		expect(loadErrorRule).toBeDefined();
		expect(loadErrorRule).toMatch(/background:\s*var\(--feedback-danger-bg\)/);
		expect(loadErrorRule).toMatch(
			/border:\s*1px solid var\(--feedback-danger-border\)/,
		);
		expect(loadErrorRule).toMatch(/color:\s*var\(--feedback-danger-text\)/);

		expect(retryBtnRule).toBeDefined();
		expect(retryBtnRule).toMatch(/min-height:\s*44px/);
		expect(retryBtnRule).toMatch(/min-width:\s*44px/);
		expect(retryBtnRule).toMatch(/background:\s*var\(--action-primary-bg\)/);
		expect(retryBtnRule).toMatch(/color:\s*var\(--action-primary-fg\)/);

		expect(retryBtnFocusRule).toBeDefined();
		expect(retryBtnFocusRule).toMatch(/outline:/);
	});

	it("sizes .image-remove to a 44x44px hit box with content-box circle and visible focus outline", () => {
		const css = readCss("src/pages/Admin/Admin.css");
		const removeRule = rule(css, ".image-remove");
		const removeFocusRule = rule(css, ".image-remove:focus-visible");

		expect(removeRule).toBeDefined();
		expect(removeRule).toMatch(/box-sizing:\s*border-box/);
		expect(removeRule).toMatch(/width:\s*44px/);
		expect(removeRule).toMatch(/height:\s*44px/);
		expect(removeRule).toMatch(/top:\s*0/);
		expect(removeRule).toMatch(/right:\s*0/);
		expect(removeRule).toMatch(/padding:\s*10px/);
		expect(removeRule).toMatch(/background-clip:\s*content-box/);

		expect(removeFocusRule).toBeDefined();
		expect(removeFocusRule).toMatch(
			/outline:\s*3px solid var\(--action-primary-focus\)/,
		);
	});
});
