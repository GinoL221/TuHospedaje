import { customRender, screen } from "../../test/test-utils";
import Unauthorized from "./Unauthorized";

describe("Unauthorized", () => {
	it("shows a Spanish permission message, semantic h1 heading, and primary CTA link back home", () => {
		customRender(<Unauthorized />);

		expect(
			screen.getByRole("heading", { name: "Acceso no autorizado", level: 1 }),
		).toBeInTheDocument();
		expect(
			screen.getByText("No tenés permisos para acceder a esta página."),
		).toBeInTheDocument();
		const homeLink = screen.getByRole("link", { name: "Volver al inicio" });
		expect(homeLink).toHaveAttribute("href", "/");
		expect(homeLink).toHaveClass("status-page-cta");
	});
});
