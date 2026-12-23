import { useRef } from "react";
import CategoryCard from "./CategoryCard";

export default function CategoryFilter({
	categories,
	loaded,
	error,
	selectedCategories,
	onRetry,
	onToggle,
	onClear,
}) {
	const titleRef = useRef(null);
	let categoryContent;
	if (error) {
		categoryContent = (
			<div className="categories-alert" role="alert">
				<p>No pudimos cargar las categorías.</p>
				<button type="button" onClick={onRetry}>
					Reintentar
				</button>
			</div>
		);
	} else if (loaded && categories.length === 0) {
		categoryContent = (
			<p className="empty-state">No hay categorías disponibles.</p>
		);
	} else {
		categoryContent = (
			<div className="category-list">
				{categories.map((c) => (
					<CategoryCard
						key={c.id}
						category={c}
						isActive={selectedCategories.includes(String(c.id))}
						onClick={() => onToggle(c.id)}
					/>
				))}
			</div>
		);
	}

	return (
		<section className="categories">
			<div className="category-guidance">
				<h2 ref={titleRef} tabIndex={-1}>
					Categorías
				</h2>
				<button
					type="button"
					onClick={() => {
						// This button hides once nothing is selected.
						titleRef.current.focus();
						onClear();
					}}
					disabled={selectedCategories.length === 0}
				>
					Limpiar categorías
				</button>
			</div>
			{!error && categories.length > 0 && (
				<p className="category-help">Podés elegir varias categorías.</p>
			)}
			{categoryContent}
		</section>
	);
}
