import { useState, useEffect } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Share2 } from "lucide-react";
import { getLodging } from "../../services/lodgingService";
import { useAuth } from "../../hooks/useAuth";
import ReviewsSection from "../../components/ReviewsSection/ReviewsSection";
import ShareModal from "../../components/ShareModal/ShareModal";
import LodgingGallery from "../../components/LodgingGallery/LodgingGallery";
import Icon from "../../components/Icons/Icon";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import BookingSection from "./BookingSection";
import PublicSessionNotice from "../../components/PublicSessionNotice";
import useBookingAvailability from "./useBookingAvailability";

import "./ProductDetail.css";

export default function ProductDetail() {
	const { id } = useParams();
	const navigate = useNavigate();
	const location = useLocation();
	const { user, sessionStatus } = useAuth();
	const sessionUncertain =
		sessionStatus === "loading" || sessionStatus === "unavailable";
	const [lodgingState, setLodgingState] = useState({
		id,
		lodging: null,
		error: false,
	});
	if (lodgingState.id !== id) {
		setLodgingState({ id, lodging: null, error: false });
	}
	const { lodging, error: lodgingError } = lodgingState;
	useDocumentTitle(lodging?.name || "Alojamiento");
	const booking = useBookingAvailability(id, location.state);
	const [showShare, setShowShare] = useState(false);
	useEffect(() => {
		let active = true;

		getLodging(id)
			.then((lodging) => {
				if (active) setLodgingState({ id, lodging, error: false });
			})
			.catch(() => {
				if (active) setLodgingState({ id, lodging: null, error: true });
			});

		return () => {
			active = false;
		};
	}, [id]);

	function handleBack() {
		if (window.history.length > 1) {
			navigate(-1);
		} else {
			navigate("/");
		}
	}

	function retryLodging() {
		setLodgingState({ id, lodging: null, error: false });
		getLodging(id)
			.then((lodging) =>
				setLodgingState((current) =>
					current.id === id ? { id, lodging, error: false } : current,
				),
			)
			.catch(() =>
				setLodgingState((current) =>
					current.id === id ? { id, lodging: null, error: true } : current,
				),
			);
	}

	if (!lodging)
		return (
			<main className="page-container product-detail-state">
				<PublicSessionNotice />
				{lodgingError ? (
					<div
						className="availability-alert"
						role="alert"
						aria-live="assertive"
						aria-atomic="true"
					>
						<p>No pudimos cargar el alojamiento.</p>
						<button type="button" onClick={retryLodging}>
							Reintentar
						</button>
					</div>
				) : (
					<p role="status" aria-live="polite">
						Cargando...
					</p>
				)}
			</main>
		);

	return (
		<main
			className="page-container product-detail"
			aria-labelledby="product-detail-title"
		>
			<PublicSessionNotice />
			<header className="detail-header">
				<div className="detail-title-group">
					<h1 id="product-detail-title">{lodging.name}</h1>
					<span className="detail-location">
						{lodging.city}, {lodging.country}
					</span>
				</div>
				<button className="btn-share" onClick={() => setShowShare(true)}>
					<Share2 size={16} aria-hidden="true" focusable="false" />
					Compartir
				</button>
				<button type="button" className="back-arrow" onClick={handleBack}>
					<ArrowLeft size={20} aria-hidden="true" focusable="false" />
					<span>Volver</span>
				</button>
			</header>

			<LodgingGallery images={lodging.imageUrls} name={lodging.name} />

			<div className="detail-columns-layout">
				<div className="detail-main-info">
					<section
						className="description"
						aria-labelledby="product-description-title"
					>
						<h2 id="product-description-title">Descripción</h2>
						<p>{lodging.description}</p>
					</section>

					{lodging.features && lodging.features.length > 0 && (
						<section
							className="features-section"
							aria-labelledby="product-features-title"
						>
							<h2 id="product-features-title">¿Qué ofrece este lugar?</h2>
							<div className="features-grid">
								{lodging.features.map((f) => (
									<div key={f.id} className="feature-item">
										<span aria-hidden="true">
											<Icon name={f.icon} size={20} />
										</span>
										<span className="feature-name">{f.name}</span>
									</div>
								))}
							</div>
						</section>
					)}

					{lodging.policies && lodging.policies.length > 0 && (
						<section
							className="policies-section"
							aria-labelledby="product-policies-title"
						>
							<h2 className="policies-title" id="product-policies-title">
								Políticas
							</h2>
							<div className="policies-grid">
								{lodging.policies.map((p) => (
									<div key={p.id} className="policy-item">
										<h3>
											<Icon name={p.icon} size={18} /> {p.name}
										</h3>
										<p>{p.description}</p>
									</div>
								))}
							</div>
						</section>
					)}

					<ReviewsSection
						lodgingId={id}
						user={sessionUncertain ? null : user}
					/>
				</div>

				{lodging.pricePerNight && (
					<aside className="detail-aside-booking">
						<BookingSection
							lodgingId={id}
							lodgingName={lodging.name}
							pricePerNight={lodging.pricePerNight}
							user={user}
							sessionUncertain={sessionUncertain}
							booking={booking}
						/>
					</aside>
				)}
			</div>

			{showShare && (
				<ShareModal lodging={lodging} onClose={() => setShowShare(false)} />
			)}
		</main>
	);
}
