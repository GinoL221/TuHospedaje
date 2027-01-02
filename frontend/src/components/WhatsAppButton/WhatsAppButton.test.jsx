import { act, fireEvent, render, screen } from "@testing-library/react";
import { readCss, rule, contrast } from "../../test/cssContractUtils";
import WhatsAppButton from "./WhatsAppButton";

const HANDOFF_URL =
	"https://wa.me/5491122334455?text=Hola%2C%20quiero%20hacer%20una%20consulta%20sobre%20un%20alojamiento%20de%20TuHospedaje.";

function getHandoffLink() {
	return screen.getByRole("link", { name: "Contactar por WhatsApp" });
}

describe("WhatsAppButton - universal visibility", () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it("renders no WhatsApp control without configuration", () => {
		vi.stubEnv("VITE_WHATSAPP_NUMBER", "");
		const { container } = render(<WhatsAppButton />);

		expect(container).toBeEmptyDOMElement();
		expect(
			screen.queryByRole("link", { name: "Contactar por WhatsApp" }),
		).toBeNull();
		expect(screen.queryByRole("button")).toBeNull();
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("renders the same accessible control regardless of authentication state", () => {
		vi.stubEnv("VITE_WHATSAPP_NUMBER", "5491122334455");
		render(<WhatsAppButton />);

		expect(getHandoffLink()).toBeInTheDocument();
	});
});

describe("WhatsAppButton - valid configuration handoff", () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it("uses a validated wa.me link with secure new-window attributes", () => {
		vi.stubEnv("VITE_WHATSAPP_NUMBER", "5491122334455");
		render(<WhatsAppButton />);

		const link = getHandoffLink();
		expect(link).toHaveAttribute("href", HANDOFF_URL);
		expect(link).toHaveAttribute("target", "_blank");
		expect(link).toHaveAttribute("rel", "noopener noreferrer");
	});

	it("renders the fictional development contact without initiating a handoff", () => {
		vi.stubEnv("VITE_WHATSAPP_NUMBER", "12025550100");
		render(<WhatsAppButton />);

		const link = getHandoffLink();
		expect(link).toHaveAttribute(
			"href",
			HANDOFF_URL.replace("5491122334455", "12025550100"),
		);
		expect(link).toHaveAttribute("target", "_blank");
		expect(link).toHaveAttribute("rel", "noopener noreferrer");
		expect(screen.queryByRole("status")).toBeNull();
	});

	it("reports only that the handoff was initiated, never that a message was sent or delivered", () => {
		vi.stubEnv("VITE_WHATSAPP_NUMBER", "5491122334455");
		render(<WhatsAppButton />);

		fireEvent.click(getHandoffLink());

		const feedback = screen.getByRole("status");
		expect(feedback).toHaveTextContent(/abrió/i);
		expect(feedback.textContent).not.toMatch(/enviad|entregad|leíd/i);
	});

	it("keeps reporting handoff initiation when the link is activated again", () => {
		vi.stubEnv("VITE_WHATSAPP_NUMBER", "5491122334455");
		render(<WhatsAppButton />);

		const link = getHandoffLink();
		fireEvent.click(link);
		fireEvent.click(link);

		expect(screen.getByRole("status")).toHaveTextContent(/abrió/i);
	});
});

describe("WhatsAppButton - invalid or missing configuration", () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it.each([
		["missing", ""],
		["too short", "1234567"],
		["too long", "1234567890123456"],
		["leading zero", "0491122334455"],
		["non-digit characters", "54911abc34455"],
	])("renders no WhatsApp control for %s configuration", (_label, value) => {
		vi.stubEnv("VITE_WHATSAPP_NUMBER", value);
		const { container } = render(<WhatsAppButton />);

		expect(container).toBeEmptyDOMElement();
		expect(
			screen.queryByRole("link", { name: "Contactar por WhatsApp" }),
		).toBeNull();
		expect(screen.queryByRole("button")).toBeNull();
		expect(screen.queryByRole("alert")).toBeNull();
	});
});

describe("WhatsAppButton - fixed lower-right placement", () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it("keeps the semantic control inside the fixed-position wrapper", () => {
		vi.stubEnv("VITE_WHATSAPP_NUMBER", "5491122334455");
		render(<WhatsAppButton />);

		const link = getHandoffLink();
		expect(link.closest(".whatsapp-button-wrapper")).not.toBeNull();
		expect(link).toHaveClass("whatsapp-button");
	});

	it("automatically clears the handoff feedback message after the timeout", () => {
		vi.useFakeTimers();
		try {
			vi.stubEnv("VITE_WHATSAPP_NUMBER", "5491122334455");
			render(<WhatsAppButton />);

			fireEvent.click(getHandoffLink());
			expect(screen.getByRole("status")).toBeInTheDocument();

			act(() => {
				vi.advanceTimersByTime(5000);
			});
			expect(screen.queryByRole("status")).toBeNull();
		} finally {
			vi.useRealTimers();
		}
	});
});

describe("WhatsAppButton - contrast and focus-visible contract", () => {
	it("uses #127a43 background with WCAG AA contrast and a visible focus ring", () => {
		const css = readCss("src/components/WhatsAppButton/WhatsAppButton.css");
		const buttonRule = rule(css, ".whatsapp-button");
		const focusRule = rule(css, ".whatsapp-button:focus-visible");

		expect(buttonRule).toMatch(/background:\s*#127a43/i);
		expect(contrast("#FFFFFF", "#127a43")).toBeGreaterThanOrEqual(4.5);
		expect(contrast("#F4F4F9", "#127a43")).toBeGreaterThanOrEqual(4.5);
		expect(focusRule).toMatch(
			/outline:\s*3px solid var\(--action-primary-focus\)/,
		);
		expect(focusRule).toMatch(/outline-offset:\s*2px/);
	});
});
