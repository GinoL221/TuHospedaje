// Catálogo mínimo para `npm run dev:mock`. Las fotos son archivos locales de
// assets/canonical-lodging-images, servidos solo por vite.mock.config.js.
export const CATEGORIES = [
	{
		id: 1,
		name: "Hotel",
		icon: "hotel",
		description: "Servicio completo",
		imageUrl: null,
	},
	{
		id: 2,
		name: "Cabaña",
		icon: "tree-pine",
		description: "En la naturaleza",
		imageUrl: null,
	},
	{
		id: 3,
		name: "Departamento",
		icon: "building",
		description: "Estadías flexibles",
		imageUrl: null,
	},
	{
		id: 4,
		name: "Hostel",
		icon: "bed-double",
		description: "Económico y social",
		imageUrl: null,
	},
];

export const FEATURES = [
	{ id: 1, name: "Wi-Fi", icon: "wifi" },
	{ id: 2, name: "Cocina equipada", icon: "kitchen-set" },
	{ id: 3, name: "Estacionamiento", icon: "car" },
];

export const POLICIES = [
	{
		id: 1,
		name: "Check-in desde las 14:00",
		icon: "clock",
		description: "Check-out hasta las 10:00.",
	},
	{
		id: 2,
		name: "No fumar",
		icon: "smoking-ban",
		description: "Ambientes libres de humo.",
	},
];

// `dir` es la carpeta de fotos: única ruta que el servidor mock puede leer.
const item = (
	id,
	dir,
	name,
	city,
	categoryId,
	pricePerNight,
	averageRating,
	ratingCount,
) => ({
	id,
	dir,
	name,
	city,
	country: "Argentina",
	categoryId,
	pricePerNight,
	averageRating,
	ratingCount,
	description: `${name}: alojamiento de ejemplo en ${city} con datos simulados.`,
});

export const CATALOG = [
	item(
		1,
		"lodging-001-hotel-buenos-aires-centro",
		"Hotel Buenos Aires Centro",
		"Buenos Aires",
		1,
		85000,
		4.6,
		3,
	),
	item(
		2,
		"lodging-003-departamento-palermo-soho",
		"Departamento Palermo Soho",
		"Buenos Aires",
		3,
		62000,
		4.2,
		2,
	),
	item(
		3,
		"lodging-009-departamento-puerto-madero",
		"Departamento Puerto Madero",
		"Buenos Aires",
		3,
		98000,
		4.8,
		2,
	),
	item(
		4,
		"lodging-029-hostel-san-telmo",
		"Hostel San Telmo",
		"Buenos Aires",
		4,
		24000,
		4,
		2,
	),
	item(
		5,
		"lodging-002-cabana-los-arrayanes",
		"Cabaña Los Arrayanes",
		"Bariloche",
		2,
		72000,
		4.7,
		3,
	),
	item(
		6,
		"lodging-034-resort-llao-llao",
		"Resort Llao Llao",
		"Bariloche",
		1,
		210000,
		4.9,
		2,
	),
	item(
		7,
		"lodging-028-hostel-patagonico",
		"Hostel Patagónico",
		"Bariloche",
		4,
		21000,
		3.8,
		2,
	),
	item(
		8,
		"lodging-005-cabana-del-lago",
		"Cabaña del Lago",
		"Bariloche",
		2,
		68000,
		4.5,
		2,
	),
];

export const IMAGE_COUNT = 5;
export const imageUrls = (lodging) =>
	Array.from(
		{ length: IMAGE_COUNT },
		(_, i) => `/mock-images/${lodging.dir}/${i}.jpg`,
	);

export const REVIEWS = [
	{
		userName: "Lucía M.",
		score: 5,
		comment: "Excelente ubicación y atención.",
	},
	{ userName: "Martín R.", score: 4, comment: "Muy cómodo, volvería." },
	{ userName: "Sofía G.", score: 4, comment: "" },
];
