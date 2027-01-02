import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { readCss, rule } from "./test/cssContractUtils";

describe("Touch targets accessibility contract (WCAG >= 44x44px)", () => {
	it("defines .btn-cancel once in App.css with 44x44px touch target and no duplicates in ConfirmDialog.css or Admin.css", () => {
		const appCss = readCss("src/App.css");
		const confirmCss = readCss("src/components/ConfirmDialog.css");
		const adminCss = readCss("src/pages/Admin/Admin.css");

		const cancelBtn = rule(appCss, ".btn-cancel");
		expect(cancelBtn).toBeDefined();
		expect(cancelBtn).toMatch(/min-height:\s*44px/);
		expect(cancelBtn).toMatch(/min-width:\s*44px/);
		expect(rule(appCss, ".btn-cancel:focus-visible")).toBeDefined();
		expect(rule(appCss, ".btn-cancel:disabled")).toBeDefined();

		expect(rule(confirmCss, ".btn-cancel")).toBeUndefined();
		expect(rule(adminCss, ".btn-cancel")).toBeUndefined();
		expect(rule(adminCss, ".confirm-dialog")).toBeUndefined();
		expect(rule(adminCss, ".confirm-message")).toBeUndefined();
	});

	it("ConfirmDialog has its own dedicated stylesheet with touch-accessible confirm action", () => {
		const cssPath = "src/components/ConfirmDialog.css";
		expect(existsSync(resolve(process.cwd(), cssPath))).toBe(true);

		const css = readCss(cssPath);
		const confirmBtn = rule(css, ".btn-confirm");

		expect(confirmBtn).toBeDefined();
		expect(confirmBtn).toMatch(/min-height:\s*44px/);
		expect(confirmBtn).toMatch(/min-width:\s*44px/);
		expect(confirmBtn).toMatch(/background:\s*var\(--action-primary-bg\)/);
		expect(confirmBtn).toMatch(/color:\s*var\(--action-primary-fg\)/);
	});

	it("UserProfileModal close button meets the 44x44px touch target", () => {
		const css = readCss("src/components/UserProfileModal/UserProfileModal.css");
		const closeBtn = rule(css, ".profile-modal-close");

		expect(closeBtn).toBeDefined();
		expect(closeBtn).toMatch(/(width:\s*44px|min-width:\s*44px)/);
		expect(closeBtn).toMatch(/(height:\s*44px|min-height:\s*44px)/);
	});

	it("Home pagination buttons satisfy the 44x44px touch target", () => {
		const css = readCss("src/pages/Home/Home.css");
		const pageBtn = rule(css, ".home-pagination button");

		expect(pageBtn).toBeDefined();
		expect(pageBtn).toMatch(/min-height:\s*44px/);
		expect(pageBtn).toMatch(/min-width:\s*44px/);
	});

	it("Admin pagination buttons satisfy the 44x44px touch target", () => {
		const css = readCss("src/pages/Admin/Admin.css");
		const pageBtn = rule(css, ".pagination button");

		expect(pageBtn).toBeDefined();
		expect(pageBtn).toMatch(/min-height:\s*44px/);
		expect(pageBtn).toMatch(/min-width:\s*44px/);
	});

	it("Home desktop calendar days and refresh button satisfy 44x44px touch targets", () => {
		const css = readCss("src/pages/Home/Home.css");
		const dayRule = rule(
			css,
			".home .react-datepicker__day-name,\n.home .react-datepicker__day",
		);
		const refreshRule = rule(css, ".btn-refresh-recommendations");

		expect(dayRule).toMatch(/width:\s*44px/);
		expect(dayRule).toMatch(/min-width:\s*44px/);
		expect(dayRule).toMatch(/height:\s*44px/);
		expect(dayRule).toMatch(/margin:\s*0/);
		expect(dayRule).toMatch(/line-height:\s*44px/);
		expect(refreshRule).toMatch(/min-height:\s*44px/);
		expect(refreshRule).toMatch(/min-width:\s*44px/);
	});

	it("ProductDetail back arrow satisfies the 44x44px touch target", () => {
		const css = readCss("src/pages/ProductDetail/ProductDetail.css");
		const backArrow = rule(css, ".back-arrow");

		expect(backArrow).toMatch(/min-height:\s*44px/);
		expect(backArrow).toMatch(/min-width:\s*44px/);
		expect(backArrow).not.toMatch(/(?:^|[;\s])height:\s*40px/);
	});

	it("Footer social links and Header profile controls satisfy 44x44px touch targets on desktop and tablet", () => {
		const layoutCss = readCss("src/layout.css");
		const footerRight = rule(layoutCss, ".footer-right");
		const footerLink = rule(layoutCss, ".footer-right a");
		const profileBtn = rule(
			layoutCss,
			".site-header .nav-links .header-profile-btn",
		);
		const avatar = rule(layoutCss, ".avatar");

		expect(footerRight).toMatch(/gap:\s*4px/);
		expect(footerLink).toMatch(/box-sizing:\s*border-box/);
		expect(footerLink).toMatch(/min-width:\s*44px/);
		expect(footerLink).toMatch(/min-height:\s*44px/);
		expect(footerLink).toMatch(/align-items:\s*center/);
		expect(footerLink).toMatch(/justify-content:\s*center/);

		expect(profileBtn).toMatch(/display:\s*inline-flex/);
		expect(profileBtn).toMatch(/align-items:\s*center/);
		expect(profileBtn).toMatch(/justify-content:\s*center/);
		expect(profileBtn).toMatch(/min-width:\s*44px/);
		expect(profileBtn).toMatch(/min-height:\s*44px/);

		expect(avatar).toMatch(/width:\s*36px/);
		expect(avatar).toMatch(/height:\s*36px/);
	});
});
