import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import postcardSmall from "../../assets/images/bariloche-640.webp";
import postcard from "../../assets/images/bariloche.webp";
import useCityAutocomplete from "../../hooks/useCityAutocomplete";
import { get } from "../../services/api";

import { formatLocalDate, parseLocalDate } from "../../utils/dateRange";

const loadSearchDatePicker = () => import("./SearchDatePicker");
const FEATURED_POSTCARD = {
	name: "Cabaña del Lago",
	city: "Bariloche",
};

function formatDisplayDate(date) {
	if (!date) return "";
	const day = String(date.getDate()).padStart(2, "0");
	const month = String(date.getMonth() + 1).padStart(2, "0");
	return `${day}/${month}/${date.getFullYear()}`;
}

function DateInputFallback({
	id,
	name,
	label,
	placeholder,
	value,
	ariaInvalid,
	ariaDescribedBy,
	containerRef,
	onPreload,
	onActivate,
	onBlur,
}) {
	return (
		<div ref={containerRef}>
			<label htmlFor={id}>{label}</label>
			<div className="react-datepicker-wrapper">
				<div className="react-datepicker__input-container">
					<input
						id={id}
						name={name}
						type="text"
						readOnly
						value={value}
						placeholder={placeholder}
						aria-label={label}
						aria-invalid={ariaInvalid}
						aria-describedby={ariaDescribedBy}
						onPointerEnter={onPreload}
						onFocus={onActivate}
						onClick={onActivate}
						onBlur={onBlur}
					/>
				</div>
			</div>
		</div>
	);
}

export default function SearchForm({
	initialCity,
	stay,
	categories,
	showPostcard,
}) {
	const navigate = useNavigate();
	const checkInContainerRef = useRef(null);
	const checkOutContainerRef = useRef(null);
	const [checkIn, setCheckIn] = useState(() => parseLocalDate(stay?.checkIn));
	const [checkOut, setCheckOut] = useState(() =>
		parseLocalDate(stay?.checkOut),
	);
	const [LazySearchDatePicker, setLazySearchDatePicker] = useState(null);
	const [pendingOpenField, setPendingOpenField] = useState(null);
	const [featuredLodgingId, setFeaturedLodgingId] = useState(null);
	const mountedRef = useRef(true);
	const loadingPickerRef = useRef(false);
	const featuredLookupRef = useRef(null);
	const navigatingPostcardRef = useRef(false);
	const [formSearchError, setFormSearchError] = useState("");
	const [searchErrorField, setSearchErrorField] = useState(null);
	const {
		city,
		suggestions,
		showSuggestions,
		activeSuggestionIndex,
		loadingCities,
		handleCityChange,
		handleCityFocus,
		handleCityBlur,
		handleCityKeyDown,
		activateSuggestion,
		selectCity,
	} = useCityAutocomplete(initialCity);

	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
		};
	}, []);

	const clearPendingOpen = useCallback(() => {
		setPendingOpenField(null);
	}, []);

	const ensurePickerLoaded = useCallback(() => {
		if (LazySearchDatePicker || loadingPickerRef.current) return;
		loadingPickerRef.current = true;
		loadSearchDatePicker()
			.then((mod) => {
				if (mountedRef.current) {
					setLazySearchDatePicker(() => mod.default);
				}
			})
			.catch(() => {
				loadingPickerRef.current = false;
			});
	}, [LazySearchDatePicker]);

	function activatePicker(field) {
		setPendingOpenField(field);
		ensurePickerLoaded();
	}

	function cancelPendingOpen(field) {
		setPendingOpenField((current) => (current === field ? null : current));
	}

	const resolveFeaturedLodging = useCallback(() => {
		if (featuredLodgingId !== null) return Promise.resolve(featuredLodgingId);
		if (!featuredLookupRef.current) {
			const params = new URLSearchParams({
				city: FEATURED_POSTCARD.city,
				size: "50",
			});
			featuredLookupRef.current = get(`/lodgings/search?${params.toString()}`)
				.then((data) => {
					const list = Array.isArray(data?.lodgings) ? data.lodgings : [];
					const match = list.find(
						(item) =>
							item?.name?.trim().toLowerCase() ===
							FEATURED_POSTCARD.name.toLowerCase(),
					);
					const id = match?.id ?? null;
					if (mountedRef.current && id !== null) {
						setFeaturedLodgingId(id);
					}
					return id;
				})
				.catch(() => null)
				.finally(() => {
					featuredLookupRef.current = null;
				});
		}
		return featuredLookupRef.current;
	}, [featuredLodgingId]);

	function handleSearch(e) {
		e.preventDefault();
		setFormSearchError("");
		setSearchErrorField(null);

		if ((checkIn && !checkOut) || (!checkIn && checkOut)) {
			const invalidField = checkIn ? "checkOut" : "checkIn";
			setFormSearchError(
				"Las fechas de entrada y salida deben enviarse juntas",
			);
			setSearchErrorField(invalidField);
			const targetContainer =
				invalidField === "checkIn"
					? checkInContainerRef.current
					: checkOutContainerRef.current;
			targetContainer?.querySelector("input")?.focus();
			return;
		}

		if (checkIn && checkOut && checkIn >= checkOut) {
			setFormSearchError(
				"La fecha de check-out debe ser posterior al check-in",
			);
			setSearchErrorField("checkOut");
			checkOutContainerRef.current?.querySelector("input")?.focus();
			return;
		}

		const params = new URLSearchParams();
		if (city) params.set("city", city);
		if (checkIn) params.set("checkIn", formatLocalDate(checkIn));
		if (checkOut) params.set("checkOut", formatLocalDate(checkOut));
		for (const id of categories) params.append("categories", id);

		navigate(`/?${params.toString()}`);
	}

	const checkInInvalid =
		formSearchError && searchErrorField === "checkIn" ? "true" : undefined;
	const checkInDescribedBy =
		formSearchError && searchErrorField === "checkIn"
			? "home-search-error"
			: undefined;
	const checkOutInvalid =
		formSearchError && searchErrorField === "checkOut" ? "true" : undefined;
	const checkOutDescribedBy =
		formSearchError && searchErrorField === "checkOut"
			? "home-search-error"
			: undefined;

	const checkInFallback = (
		<DateInputFallback
			id="search-In"
			name="checkIn"
			label="Check-in"
			placeholder="dd/mm/aaaa"
			value={formatDisplayDate(checkIn)}
			ariaInvalid={checkInInvalid}
			ariaDescribedBy={checkInDescribedBy}
			containerRef={checkInContainerRef}
			onPreload={ensurePickerLoaded}
			onActivate={() => activatePicker("checkIn")}
			onBlur={() => cancelPendingOpen("checkIn")}
		/>
	);
	const checkOutFallback = (
		<DateInputFallback
			id="search-Out"
			name="checkOut"
			label="Check-out"
			placeholder="dd/mm/aaaa"
			value={formatDisplayDate(checkOut)}
			ariaInvalid={checkOutInvalid}
			ariaDescribedBy={checkOutDescribedBy}
			containerRef={checkOutContainerRef}
			onPreload={ensurePickerLoaded}
			onActivate={() => activatePicker("checkOut")}
			onBlur={() => cancelPendingOpen("checkOut")}
		/>
	);

	const resultTitle = initialCity
		? `${initialCity} a tu ritmo`
		: "Buscá tu alojamiento";
	const postcardParams = new URLSearchParams({ city: FEATURED_POSTCARD.city });
	for (const id of categories) postcardParams.append("categories", id);
	const postcardFallbackHref = `/?${postcardParams.toString()}`;
	const postcardHref =
		featuredLodgingId !== null
			? `/lodgings/${featuredLodgingId}`
			: postcardFallbackHref;

	async function handlePostcardClick(e) {
		if (
			featuredLodgingId !== null ||
			e.defaultPrevented ||
			e.button !== 0 ||
			e.metaKey ||
			e.ctrlKey ||
			e.shiftKey ||
			e.altKey
		) {
			return;
		}
		e.preventDefault();
		if (navigatingPostcardRef.current) return;
		navigatingPostcardRef.current = true;
		try {
			const id = await resolveFeaturedLodging();
			if (!mountedRef.current) return;
			navigate(id !== null ? `/lodgings/${id}` : postcardFallbackHref);
		} finally {
			navigatingPostcardRef.current = false;
		}
	}
	return (
		<section className={showPostcard ? "search search-postcard" : "search"}>
			<div className="search-card">
				<h1>
					{showPostcard ? "Tu próxima escapada" : resultTitle}
					<span aria-hidden="true">.</span>
				</h1>
				<p className="search-subtitle">
					Elegí tu destino y fechas para encontrar las mejores opciones.
				</p>
				<search aria-label="Buscar hospedaje">
					<form onSubmit={handleSearch}>
						<div style={{ position: "relative", width: "100%" }}>
							<label htmlFor="search-city">Ciudad</label>
							<input
								id="search-city"
								type="search"
								name="city"
								enterKeyHint="search"
								spellCheck={false}
								placeholder="Ej. Bariloche"
								value={city}
								onChange={(e) => handleCityChange(e.target.value)}
								onFocus={handleCityFocus}
								onBlur={handleCityBlur}
								onKeyDown={handleCityKeyDown}
								role="combobox"
								aria-label="Ciudad"
								aria-autocomplete="list"
								aria-expanded={showSuggestions}
								aria-controls="city-suggestions-listbox"
								aria-activedescendant={
									activeSuggestionIndex >= 0
										? `city-suggestion-${activeSuggestionIndex}`
										: undefined
								}
							/>
							{showSuggestions && (
								<ul
									id="city-suggestions-listbox"
									className={
										"city-suggestions" + (loadingCities ? " is-pending" : "")
									}
									role="listbox"
									aria-label="Sugerencias de ciudades"
									aria-busy={loadingCities}
								>
									{loadingCities && (
										<li className="city-suggestions-loading" role="status">
											Buscando...
										</li>
									)}
									{!loadingCities && suggestions.length === 0 && (
										<li className="city-suggestions-empty" role="status">
											Sin resultados
										</li>
									)}
									{suggestions.map((c, index) => (
										<li
											key={c}
											id={`city-suggestion-${index}`}
											role="option"
											aria-selected={activeSuggestionIndex === index}
											className={
												activeSuggestionIndex === index
													? "is-active"
													: undefined
											}
											onMouseEnter={() => activateSuggestion(index)}
											onMouseDown={() => selectCity(c)}
										>
											{c}
										</li>
									))}
								</ul>
							)}
						</div>
						{LazySearchDatePicker ? (
							<LazySearchDatePicker
								id="search-In"
								name="checkIn"
								selected={checkIn}
								onChange={(date) => {
									setCheckIn(date);
									if (formSearchError) {
										setFormSearchError("");
										setSearchErrorField(null);
									}
								}}
								selectsStart
								startDate={checkIn}
								endDate={checkOut}
								minDate={new Date()}
								placeholderText="dd/mm/aaaa"
								ariaLabel="Check-in"
								ariaInvalid={checkInInvalid}
								ariaDescribedBy={checkInDescribedBy}
								instruction="Elegí la entrada"
								containerRef={checkInContainerRef}
								openOnMount={pendingOpenField === "checkIn"}
								onMountedOpen={clearPendingOpen}
							/>
						) : (
							checkInFallback
						)}
						{LazySearchDatePicker ? (
							<LazySearchDatePicker
								id="search-Out"
								name="checkOut"
								selected={checkOut}
								onChange={(date) => {
									setCheckOut(date);
									if (formSearchError) {
										setFormSearchError("");
										setSearchErrorField(null);
									}
								}}
								selectsEnd
								startDate={checkIn}
								endDate={checkOut}
								minDate={checkIn || new Date()}
								placeholderText="dd/mm/aaaa"
								ariaLabel="Check-out"
								ariaInvalid={checkOutInvalid}
								ariaDescribedBy={checkOutDescribedBy}
								instruction="Elegí la salida"
								containerRef={checkOutContainerRef}
								openOnMount={pendingOpenField === "checkOut"}
								onMountedOpen={clearPendingOpen}
							/>
						) : (
							checkOutFallback
						)}
						<button
							type="submit"
							className="btn-search"
							aria-label="Buscar"
							title="Buscar"
						>
							<Search size={20} strokeWidth={2.5} aria-hidden="true" />
							<span>Buscar</span>
						</button>
					</form>
					{formSearchError && (
						<p id="home-search-error" className="search-error" role="alert">
							{formSearchError}
						</p>
					)}
				</search>
			</div>
			{showPostcard && (
				<Link
					to={postcardHref}
					className="search-postcard-link"
					aria-labelledby="search-postcard-caption"
					onPointerEnter={resolveFeaturedLodging}
					onFocus={resolveFeaturedLodging}
					onClick={handlePostcardClick}
				>
					<figure>
						<img
							src={postcard}
							srcSet={`${postcardSmall} 640w, ${postcard} 1280w`}
							sizes="(max-width: 900px) 100vw, 55vw"
							width="1280"
							height="960"
							fetchPriority="high"
							decoding="async"
							alt="Cabaña junto al lago en Bariloche al atardecer"
						/>
						<figcaption id="search-postcard-caption">
							<span>Cabaña del Lago · Bariloche</span>{" "}
							<span className="search-postcard-cta">Ver alojamiento</span>
						</figcaption>
					</figure>
				</Link>
			)}
		</section>
	);
}
