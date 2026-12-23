import logo from "../../assets/images/TuHospedaje_Isologotipo.png";
import facebookIcon from "../../assets/images/facebook.svg";
import instagramIcon from "../../assets/images/instagram.svg";
import WhatsAppButton from "../WhatsAppButton/WhatsAppButton";

export default function Footer() {
	return (
		<footer className="site-footer">
			<div className="page-container">
				<section className="footer-left">
					<span className="footer-brand">
						<img
							src={logo}
							alt="TuHospedaje"
							className="footer-logo"
							width="451"
							height="253"
							loading="lazy"
						/>
					</span>
					<p>© 2026 TuHospedaje. Todos los derechos reservados.</p>
				</section>
				<nav className="footer-right" aria-label="Redes sociales">
					<a href="https://facebook.com" target="_blank" rel="noreferrer">
						<img
							src={facebookIcon}
							alt="Facebook"
							width="24"
							height="24"
							loading="lazy"
						/>
					</a>
					<a href="https://instagram.com" target="_blank" rel="noreferrer">
						<img
							src={instagramIcon}
							alt="Instagram"
							width="24"
							height="24"
							loading="lazy"
						/>
					</a>
				</nav>
				<WhatsAppButton />
			</div>
		</footer>
	);
}
