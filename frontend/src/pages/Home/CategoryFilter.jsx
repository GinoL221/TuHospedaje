import CategoryCard from "./CategoryCard";

export default function CategoryFilter({
	categories,
	loaded,
	error,
	selectedCategories,
	onRetry,
	onToggle,
}) {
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
			<h2>Categorías</h2>
			{categoryContent}
		</section>
	);
}
