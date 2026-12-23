import { useRef, useState } from "react";
import CalendarStep from "../../components/CalendarStep";
import { useNavigate } from "react-router-dom";
import DatePicker, { registerLocale } from "react-datepicker";
import { es } from "date-fns/locale/es";
import { Search } from "lucide-react";
import postcard from "../../assets/images/bariloche.webp";
import useCityAutocomplete from "../../hooks/useCityAutocomplete";

import { formatLocalDate, parseLocalDate } from "../../utils/dateRange";

registerLocale("es", es);

/** @type {import("react-datepicker").DatePickerProps["popperModifiers"]} */
const homeCalendarModifiers = [
	{
		name: "homeViewport",
		fn: ({ x, rects }) => ({
			// Both pickers use fixed coordinates, so x is relative to the viewport.
			x: Math.max(
				8,
				Math.min(
					x,
					document.documentElement.clientWidth - rects.floating.width - 8,
				),
			),
		}),
	},
];

export default function SearchForm({
	initialCity,
	stay,
	categories,
	showPostcard,
}) {
	const navigate = useNavigate();
	const checkInPicker = useRef(null);
	const checkOutPicker = useRef(null);
	const checkInContainerRef = useRef(null);
	const checkOutContainerRef = useRef(null);
	const [checkIn, setCheckIn] = useState(() => parseLocalDate(stay?.checkIn));
	const [checkOut, setCheckOut] = useState(() =>
		parseLocalDate(stay?.checkOut),
	);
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

	function closePicker(container, picker) {
		container?.querySelector("input")?.focus({ preventScroll: true });
		picker.current?.setOpen(false, true);
	}

	function handleDayEscape(event, picker) {
		if (
			event.key !== "Escape" ||
			!event.target.closest(
				".react-datepicker__day, .react-datepicker__navigation, .calendar-close",
			)
		)
			return;
		event.preventDefault();
		event.stopPropagation();
		closePicker(event.currentTarget, picker);
	}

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

	const resultTitle = initialCity
		? `${initialCity} a tu ritmo`
		: "Buscá tu alojamiento";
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
								placeholder="Ciudad"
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
						<div
							ref={checkInContainerRef}
							onKeyDownCapture={(event) =>
								handleDayEscape(event, checkInPicker)
							}
						>
							<label htmlFor="search-In">Check-in</label>
							<DatePicker
								id="search-In"
								ref={checkInPicker}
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
								popperProps={{ strategy: "fixed" }}
								popperModifiers={homeCalendarModifiers}
								monthsShown={2}
								startDate={checkIn}
								endDate={checkOut}
								minDate={new Date()}
								placeholderText="Check-in"
								ariaLabel="Check-in"
								aria-invalid={
									formSearchError && searchErrorField === "checkIn"
										? "true"
										: undefined
								}
								aria-describedby={
									formSearchError && searchErrorField === "checkIn"
										? "home-search-error"
										: undefined
								}
								dateFormat="dd/MM/yyyy"
								locale="es"
								popperClassName="home-datepicker-popper"
							>
								<CalendarStep
									onClose={() =>
										closePicker(checkInContainerRef.current, checkInPicker)
									}
									instruction="Elegí la entrada"
								/>
							</DatePicker>
						</div>
						<div
							ref={checkOutContainerRef}
							onKeyDownCapture={(event) =>
								handleDayEscape(event, checkOutPicker)
							}
						>
							<label htmlFor="search-Out">Check-out</label>
							<DatePicker
								id="search-Out"
								ref={checkOutPicker}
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
								popperProps={{ strategy: "fixed" }}
								popperModifiers={homeCalendarModifiers}
								monthsShown={2}
								startDate={checkIn}
								endDate={checkOut}
								minDate={checkIn || new Date()}
								placeholderText="Check-out"
								ariaLabel="Check-out"
								aria-invalid={
									formSearchError && searchErrorField === "checkOut"
										? "true"
										: undefined
								}
								aria-describedby={
									formSearchError && searchErrorField === "checkOut"
										? "home-search-error"
										: undefined
								}
								dateFormat="dd/MM/yyyy"
								locale="es"
								popperClassName="home-datepicker-popper"
							>
								<CalendarStep
									onClose={() =>
										closePicker(checkOutContainerRef.current, checkOutPicker)
									}
									instruction="Elegí la salida"
								/>
							</DatePicker>
						</div>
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
				<figure>
					<img
						src={postcard}
						width="1280"
						height="960"
						fetchPriority="high"
						alt="Cabaña junto al lago en Bariloche al atardecer"
					/>
					<figcaption>Bariloche · Río Negro</figcaption>
				</figure>
			)}
		</section>
	);
}
