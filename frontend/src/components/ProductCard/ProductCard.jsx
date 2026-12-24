import { useState } from "react";
import { Link } from "react-router-dom";
import { addFavorite, removeFavorite } from "../../services/favoriteService";
import { useAuth } from "../../hooks/useAuth";
import { Heart } from "lucide-react";
import { formatPesos } from "../../utils/formatPesos";
import LodgingImage from "../LodgingImage";
import "./ProductCard.css";

const covers = import.meta.glob("../../assets/card-covers/*/*.webp", {
	eager: true,
	query: "?url",
	import: "default",
});

function cardImage(src) {
	const match = src?.match(
		/^\/canonical-lodging-images\/([^/]+)\/masters\/([^/]+)\.jpg$/,
	);
	if (!match) return src;
	const [, directory, name] = match;
	return covers[`../../assets/card-covers/${directory}/${name}.webp`] ?? src;
}

export default function ProductCard({
	lodging,
	stay,
	defaultFavorite = false,
	onFavoriteToggle,
	showFavoriteButton = true,
	showUnratedMessage = false,
	imagePriority = "lazy",
}) {
	const { user } = useAuth();
	const [optimisticFavorite, setOptimisticFavorite] = useState(null);
	const [pending, setPending] = useState(false);
	const [favoriteError, setFavoriteError] = useState(false);
	const isFavorite = optimisticFavorite ?? defaultFavorite;

	async function toggleFavorite(e) {
		e.preventDefault();
		e.stopPropagation();
		if (pending) return;
		const next = !isFavorite;
		setFavoriteError(false);
		setPending(true);
		setOptimisticFavorite(next);
		onFavoriteToggle?.(lodging.id, next);
		try {
			if (next) {
				await addFavorite(lodging.id);
			} else {
				await removeFavorite(lodging.id);
			}
		} catch (err) {
			console.error(err);
			setOptimisticFavorite(null);
			setFavoriteError(true);
			onFavoriteToggle?.(lodging.id, !next);
		} finally {
			setPending(false);
		}
	}

	return (
		<Link
			to={`/lodgings/${lodging.id}`}
			state={stay}
			className="hotel-card-link"
		>
			<article className="hotel-card">
				<div className="hotel-card-img-wrapper">
					<LodgingImage
						src={cardImage(lodging.imageUrls?.[0])}
						alt={lodging.name}
						width="400"
						height="300"
						loading={imagePriority === "lazy" ? "lazy" : undefined}
						fetchPriority={imagePriority === "high" ? "high" : undefined}
					/>
					{user && showFavoriteButton && (
						<button
							className={`fav-btn ${isFavorite ? "fav-active" : ""}`}
							onClick={toggleFavorite}
							disabled={pending}
							aria-busy={pending}
							aria-label={
								isFavorite ? "Quitar de favoritos" : "Agregar a favoritos"
							}
						>
							<Heart
								size={20}
								fill={isFavorite ? "var(--primary)" : "none"}
								stroke={isFavorite ? "var(--primary)" : "var(--secondary)"}
							/>
						</button>
					)}
					{favoriteError && (
						<p className="favorite-error" role="alert">
							No se pudo actualizar favoritos. Intentá nuevamente.
						</p>
					)}
					{lodging.averageRating > 0 && (
						<div className="card-rating-overlay">
							{Array.from({ length: 5 }, (_, i) => {
								const fill = lodging.averageRating - i;
								const cls =
									fill >= 1
										? "ov-star-full"
										: fill >= 0.25
											? "ov-star-half"
											: "ov-star-empty";
								return (
									<span key={i} className={cls}>
										★
									</span>
								);
							})}
						</div>
					)}
				</div>
				<div className="hotel-card-body">
					<h3>{lodging.name}</h3>
					<p className="rating-summary">
						{showUnratedMessage &&
						Number(lodging.ratingCount ?? 0) <= 0 &&
						Number(lodging.averageRating ?? 0) <= 0
							? "Sin reseñas"
							: `${Number(lodging.averageRating ?? 0).toFixed(1)} (${lodging.ratingCount ?? 0} ${lodging.ratingCount === 1 ? "opinión" : "opiniones"})`}
					</p>
					<p className="location">
						{lodging.city}, {lodging.country}
					</p>
					<p className="nightly-rate">
						{Number.isFinite(lodging.pricePerNight)
							? `${formatPesos(lodging.pricePerNight)} / noche`
							: "Precio no disponible"}
					</p>
					<p className="description">{lodging.description}</p>
				</div>
			</article>
		</Link>
	);
}
