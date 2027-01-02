import { readdirSync } from "node:fs";
import { join } from "node:path";
import { readCss, rule } from "./test/cssContractUtils";

function listCssFiles(dir) {
	const results = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) results.push(...listCssFiles(full));
		else if (entry.name.endsWith(".css")) results.push(full);
	}
	return results;
}

describe("Design tokens consistency contract (Manual de Identidad v2.1)", () => {
	it("UserProfileModal uses secondary, accent and feedback tokens instead of hardcoded hex", () => {
		const css = readCss("src/components/UserProfileModal/UserProfileModal.css");
		const avatar = rule(css, ".profile-modal-avatar");
		const headerTitle = rule(css, ".profile-modal-header h2");
		const resendBtn = rule(css, ".btn-profile-resend");
		const scheduledFeedback = rule(css, ".profile-modal-feedback--scheduled");

		expect(avatar).toBeDefined();
		expect(avatar).toMatch(/border:\s*3px solid var\(--secondary\)/);
		expect(avatar).not.toContain("#264653");

		expect(headerTitle).toBeDefined();
		expect(headerTitle).toMatch(/color:\s*var\(--secondary\)/);
		expect(headerTitle).not.toContain("#264653");

		expect(resendBtn).toBeDefined();
		expect(resendBtn).toMatch(/background:\s*var\(--accent\)/);
		expect(resendBtn).not.toContain("#2a9d8f");

		expect(scheduledFeedback).toBeDefined();
		expect(scheduledFeedback).toMatch(
			/background:\s*var\(--feedback-success-bg\)/,
		);
		expect(scheduledFeedback).toMatch(
			/color:\s*var\(--feedback-success-text\)/,
		);
		expect(scheduledFeedback).toMatch(
			/border:\s*1px solid var\(--feedback-success-border\)/,
		);
	});

	it("Admin form errors adopt feedback-danger tokens instead of hardcoded #d32f2f", () => {
		const css = readCss("src/pages/Admin/Admin.css");
		const fieldError = rule(css, ".field-error");
		const inputError = rule(css, /input\.input-error,\s*textarea\.input-error/);

		expect(fieldError).toBeDefined();
		expect(fieldError).toMatch(/color:\s*var\(--feedback-danger-text\)/);
		expect(fieldError).not.toContain("#d32f2f");

		expect(inputError).toBeDefined();
		expect(inputError).toMatch(
			/border-color:\s*var\(--feedback-danger-border\)/,
		);
		expect(inputError).not.toContain("#d32f2f");
	});

	it("MyReservationsPage reservation status colors map to approved feedback tokens", () => {
		const css = readCss("src/pages/MyReservations/MyReservationsPage.css");
		const pageContainer = rule(css, ".my-reservations");

		expect(pageContainer).toBeDefined();
		expect(pageContainer).toMatch(
			/--reservation-success:\s*var\(--feedback-success-text\)/,
		);
		expect(pageContainer).toMatch(
			/--reservation-warning:\s*var\(--feedback-warning-text\)/,
		);
		expect(pageContainer).toMatch(
			/--reservation-danger:\s*var\(--feedback-danger-text\)/,
		);
	});

	it("has no undefined CSS custom properties, transition: all, or extra-heavy weights across src/**/*.css", () => {
		const cssFiles = listCssFiles("src");
		const defined = new Set(["--share-brand"]);
		for (const file of cssFiles) {
			const content = readCss(file);
			for (const match of content.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)) {
				defined.add(match[1]);
			}
		}

		const undefinedUsages = [];
		const transitionAllHits = [];
		const heavyWeightHits = [];

		for (const file of cssFiles) {
			const content = readCss(file);
			for (const match of content.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)/g)) {
				if (!defined.has(match[1])) {
					undefinedUsages.push(`${file}: ${match[1]}`);
				}
			}
			if (/transition\s*:\s*all\b/.test(content)) {
				transitionAllHits.push(file);
			}
			if (/font-weight\s*:\s*(800|900)\b/.test(content)) {
				heavyWeightHits.push(file);
			}
		}

		expect(undefinedUsages).toEqual([]);
		expect(transitionAllHits).toEqual([]);
		expect(heavyWeightHits).toEqual([]);
	});

	it("disables Admin.css shake motion under prefers-reduced-motion", () => {
		const css = readCss("src/pages/Admin/Admin.css");
		expect(css).toMatch(
			/@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*animation:\s*none/s,
		);
	});

	it("keeps DemoAccess un-nested, LodgingGallery .gallery-more on a solid surface, Admin dashboard grid orphan-free, and Home mobile search cards padded", () => {
		const demoCss = readCss("src/components/DemoAccess.css");
		const demoRule = rule(demoCss, ".demo-access");
		expect(demoRule).not.toMatch(/background:\s*var\(--surface-page\)/);
		expect(demoRule).not.toMatch(/border:\s*1px solid/);

		const galleryCss = readCss(
			"src/components/LodgingGallery/LodgingGallery.css",
		);
		expect(galleryCss).not.toMatch(/backdrop-filter:\s*blur/);

		const adminCss = readCss("src/pages/Admin/Admin.css");
		const gridRule = rule(adminCss, ".dashboard-grid");
		expect(gridRule).toMatch(/repeat\(5,\s*minmax\(0,\s*1fr\)\)/);

		const homeCss = readCss("src/pages/Home/Home.css");
		expect(homeCss).not.toMatch(
			/\.search-results\s+\.hotel-card-body\s*\{[^}]*padding:\s*var\(--space-2\)\s+0\b/s,
		);
	});
});
