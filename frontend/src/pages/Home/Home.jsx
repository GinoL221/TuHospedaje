import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { RotateCw } from "lucide-react";
import { getCategories } from "../../services/categoryService";
import { getFavorites } from "../../services/favoriteService";
import { useAuth } from "../../hooks/useAuth";
import PublicSessionNotice from "../../components/PublicSessionNotice";
import useHomeRecommendations from "../../hooks/useHomeRecommendations";
import useHomeSearchResults from "../../hooks/useHomeSearchResults";
import ProductCard from "../../components/ProductCard/ProductCard";
import Pagination from "../../components/Pagination/Pagination";
import WelcomeEmailBanner from "../../components/WelcomeEmailBanner/WelcomeEmailBanner";
import { formatLocalDate, parseLocalDate } from "../../utils/dateRange";
import SearchForm from "./SearchForm";
import CategoryFilter from "./CategoryFilter";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import "../../App.css";
import "./Home.css";

export default function Home() {
	useDocumentTitle("Inicio");
	const navigate = useNavigate();
	const location = useLocation();
	const { search } = location;
	const { user } = useAuth();
	const [showWelcomeBanner, setShowWelcomeBanner] = useState(() =>
		Boolean(location.state?.registered),
	);
	const [categories, setCategories] = useState([]);
	const [categoriesLoaded, setCategoriesLoaded] = useState(false);
	const [categoriesError, setCategoriesError] = useState(false);
	const categoryRequest = useRef(0);
	const [favoriteIds, setFavoriteIds] = useState(new Set());
	const {
		lodgings,
		status: recStatus,
		listBusy,
		listGeneration,
		page,
		totalPages,
		setPage,
		refresh: handleRefreshRecommendations,
		retry: fetchRecommendations,
	} = useHomeRecommendations();
	const {
		searchResults: visibleSearchResults,
		searchError: searchRequestError,
		retrySearch,
	} = useHomeSearchResults(search);

	const searchParams = new URLSearchParams(search);
	const selectedCategories = searchParams.getAll("categories");
	const city = searchParams.get("city") ?? "";
	const checkIn = searchParams.get("checkIn");
	const checkOut = searchParams.get("checkOut");
	const validRange =
		checkIn &&
		checkOut &&
		checkIn < checkOut &&
		formatLocalDate(parseLocalDate(checkIn)) === checkIn &&
		formatLocalDate(parseLocalDate(checkOut)) === checkOut;
	const stay = validRange ? { checkIn, checkOut } : undefined;

	function destinationUrl(destination) {
		const params = new URLSearchParams();
		if (destination) params.set("city", destination);
		if (stay) {
			params.set("checkIn", stay.checkIn);
			params.set("checkOut", stay.checkOut);
		}
		selectedCategories.forEach((id) => params.append("categories", id));
		return params.toString() ? `/?${params.toString()}` : "/";
	}

	function updateCategories(categoryId) {
		const next = new URLSearchParams(search);
		const category = String(categoryId);
		const selected = next.getAll("categories").filter((id) => id !== category);
		next.delete("categories");
		(selected.length === selectedCategories.length
			? [...selected, category]
			: selected
		).forEach((id) => next.append("categories", id));
		next.delete("page");
		navigate(`/?${next.toString()}`);
	}
	function clearCategories() {
		const next = new URLSearchParams(search);
		next.delete("categories");
		next.delete("page");
		navigate(next.toString() ? `/?${next.toString()}` : "/");
	}

	const fetchCategories = useCallback(() => {
		const requestId = ++categoryRequest.current;
		getCategories()
			.then((data) => {
				if (categoryRequest.current !== requestId) return;
				setCategories(Array.isArray(data) ? data : []);
				setCategoriesLoaded(true);
				setCategoriesError(false);
			})
			.catch(() => {
				if (categoryRequest.current !== requestId) return;
				setCategoriesLoaded(true);
				setCategoriesError(true);
			});
	}, []);

	useEffect(() => {
		fetchCategories();
		return () => {
			categoryRequest.current += 1;
		};
	}, [fetchCategories]);

	useEffect(() => {
		if (!user) return;
		getFavorites()
			.then((data) => {
				if (Array.isArray(data)) setFavoriteIds(new Set(data.map((l) => l.id)));
			})
			.catch(() => {});
	}, [user]);

	function handleSearchPageChange(page) {
		const next = new URLSearchParams(search);
		if (page === 0) next.delete("page");
		else next.set("page", String(page));
		navigate(next.toString() ? `/?${next.toString()}` : "/");
	}

	function handleFavoriteToggle(id, add) {
		setFavoriteIds((prev) => {
			const next = new Set(prev);
			if (add) next.add(id);
			else next.delete(id);
			return next;
		});
	}

	const noMatches =
		!searchRequestError && visibleSearchResults?.totalItems === 0;

	return (
		<main className="home page-container">
			<PublicSessionNotice />
			{showWelcomeBanner && user && (
				<WelcomeEmailBanner
					user={user}
					onDismiss={() => setShowWelcomeBanner(false)}
				/>
			)}
			<SearchForm
				key={JSON.stringify([city, checkIn, checkOut])}
				showPostcard={!city && !stay}
				initialCity={city}
				stay={stay}
				categories={selectedCategories}
			/>
			<nav className="destination-links" aria-label="Destinos">
				<Link to={destinationUrl("Buenos Aires")}>Buenos Aires</Link>
				<Link to={destinationUrl("Bariloche")}>Bariloche</Link>
				<Link to={destinationUrl("")}>Ver todos</Link>
			</nav>
			<CategoryFilter
				categories={categories}
				loaded={categoriesLoaded}
				error={categoriesError}
				selectedCategories={selectedCategories}
				onRetry={fetchCategories}
				onToggle={updateCategories}
				onClear={clearCategories}
			/>
			{searchRequestError ? (
				<section className="search-results">
					<div className="search-results-alert" role="alert">
						<p>No pudimos realizar la búsqueda.</p>
						<button type="button" onClick={retrySearch}>
							Reintentar
						</button>
					</div>
				</section>
			) : (
				visibleSearchResults && (
					<section className="search-results" aria-live="polite">
						<div className="section-header">
							<h2>Resultados de búsqueda</h2>
							{selectedCategories.length > 0 && (
								<button className="btn-clear-filter" onClick={clearCategories}>
									Mostrar todos
								</button>
							)}
						</div>
						<p>
							{visibleSearchResults.totalItems ?? 0} resultados de{" "}
							{visibleSearchResults.catalogItems ?? 0} alojamientos
						</p>
						{noMatches && (
							<div className="search-recovery">
								<p>Probá con otra ciudad o cambiá las fechas.</p>
								<Link to="/">Limpiar búsqueda</Link>
							</div>
						)}
						{visibleSearchResults.lodgings?.length > 0 && (
							<div className="hotel-list">
								{visibleSearchResults.lodgings.map((lodging, index) => (
									<ProductCard
										stay={stay}
										key={lodging.id}
										lodging={lodging}
										defaultFavorite={user ? favoriteIds.has(lodging.id) : false}
										onFavoriteToggle={handleFavoriteToggle}
										showUnratedMessage
										imagePriority={
											index === 0 ? "high" : index < 4 ? "eager" : "lazy"
										}
									/>
								))}
							</div>
						)}
						{visibleSearchResults.totalPages > 1 && (
							<nav aria-label="Paginación de resultados de búsqueda">
								<Pagination
									page={visibleSearchResults.currentPage}
									totalPages={visibleSearchResults.totalPages}
									onPageChange={handleSearchPageChange}
									className="home-pagination"
								/>
							</nav>
						)}
					</section>
				)
			)}
			{search && !visibleSearchResults && !searchRequestError && (
				<p className="recommendations-status" role="status">
					Buscando alojamientos...
				</p>
			)}
			{(!search || noMatches) && (
				<section className="recommendations">
					<div className="section-header">
						<h2>Recomendaciones</h2>
						{!search && (
							<button
								type="button"
								className="btn-refresh-recommendations"
								onClick={handleRefreshRecommendations}
							>
								<RotateCw size={15} strokeWidth={2.2} aria-hidden="true" />
								<span>Actualizar recomendaciones</span>
							</button>
						)}
					</div>
					{noMatches && lodgings.length > 0 && (
						<p>Las recomendaciones no usan los filtros de tu búsqueda.</p>
					)}
					{recStatus === "loading" && (
						<p className="recommendations-status" role="status">
							Cargando recomendaciones...
						</p>
					)}
					{recStatus === "error" && (
						<div className="recommendations-alert" role="alert">
							<p>No pudimos cargar las recomendaciones.</p>
							<button type="button" onClick={fetchRecommendations}>
								Reintentar
							</button>
						</div>
					)}
					{lodgings.length > 0 && (
						<div
							key={listGeneration}
							className={"hotel-list" + (listBusy ? " is-pending" : "")}
							role="list"
							aria-label="Recomendaciones"
							aria-busy={listBusy}
						>
							{(search ? lodgings.slice(0, 3) : lodgings).map(
								(lodging, index) => (
									<div
										key={lodging.id}
										role="listitem"
										className="hotel-list-item"
									>
										<ProductCard
											lodging={lodging}
											defaultFavorite={
												user ? favoriteIds.has(lodging.id) : false
											}
											onFavoriteToggle={handleFavoriteToggle}
											showUnratedMessage
											imagePriority={
												index === 0 ? "high" : index < 4 ? "eager" : "lazy"
											}
										/>
									</div>
								),
							)}
						</div>
					)}
					{!listBusy && recStatus !== "error" && lodgings.length === 0 && (
						<p className="empty-state">
							No hay alojamientos cargados todavía. Volvé más tarde.
						</p>
					)}
					{!search && totalPages > 1 && (
						<div className="home-pagination">
							<button disabled={page === 0} onClick={() => setPage(0)}>
								Inicio
							</button>
							<button
								disabled={page === 0}
								onClick={() => setPage((p) => p - 1)}
							>
								Anterior
							</button>
							<span>
								Página {page + 1} de {totalPages}
							</span>
							<button
								disabled={page >= totalPages - 1}
								onClick={() => setPage((p) => p + 1)}
							>
								Siguiente
							</button>
							<button
								disabled={page >= totalPages - 1}
								onClick={() => setPage(totalPages - 1)}
							>
								Última
							</button>
						</div>
					)}
				</section>
			)}
		</main>
	);
}
