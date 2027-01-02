import { customRender, screen } from "../../test/test-utils";
import NotFound from "./NotFound";

describe("NotFound", () => {
	it("shows a Spanish not-found message, semantic h1 heading, and primary CTA link back home", () => {
		customRender(<NotFound />);

		expect(
			screen.getByRole("heading", { name: "Página no encontrada", level: 1 }),
		).toBeInTheDocument();
		expect(
			screen.getByText("La página que buscás no existe."),
		).toBeInTheDocument();
		const homeLink = screen.getByRole("link", { name: "Volver al inicio" });
		expect(homeLink).toHaveAttribute("href", "/");
		expect(homeLink).toHaveClass("status-page-cta");
	});
});
