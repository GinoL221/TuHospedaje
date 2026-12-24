# Frontend de TuHospedaje

Aplicación web React para explorar alojamientos, consultar disponibilidad, gestionar favoritos y reservas, y administrar el catálogo según el rol de la persona autenticada.

## Requisitos

- Node.js `>=22.12.0` (recomendado Node 24 LTS, alineado con el CI y el build contenedorizado).
- npm compatible con el lockfile v3.

El frontend está escrito en JavaScript y JSX. No usa TypeScript ni React Compiler.

## Instalación y desarrollo

Desde este directorio:

```bash
cd frontend
npm install
npm run dev
```

Para una instalación limpia y reproducible, también podés usar `npm ci`. El comando `dev` inicia Vite; la configuración no define un proxy propio ni un puerto alternativo.

### Modo mock liviano (sin Docker ni backend)

Para recorrer inicio, búsqueda y detalle con datos simulados, en equipos con poca RAM:

```bash
cd frontend
npm ci
npm run dev:mock   # http://127.0.0.1:15173
```

| Tema            | Detalle                                                                                                                                                                                                                                                         |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Qué incluye     | Buenos Aires y Bariloche (8 alojamientos), categorías, autocompletado, búsqueda con fechas, recomendaciones, detalle, disponibilidad y calificaciones, con fotos locales de `assets/canonical-lodging-images`.                                                  |
| Cómo funciona   | MSW (`msw`, solo dependencia de desarrollo) intercepta `/api` en el navegador. Usa `vite.mock.config.js`: puerto fijo `15173` (falla si está ocupado) y pisa `VITE_API_URL`, aunque `.env` apunte a una API real.                                               |
| Aislamiento     | El worker y las fotos se sirven solo en este modo (no están en `public/` ni en el build). Las fotos salen de una lista cerrada de carpetas y se cachean durante el proceso: reiniciá el servidor si cambian. `npm run dev`, `build` y `test` no cambian.        |
| Acceso y fallos | Abrí `http://127.0.0.1:15173`; `http://localhost:15173` redirige a ese origen conservando la ruta y búsqueda. Si falla el arranque, habilitá service workers y recargá; se muestra un error y nunca se usa la API real.                                         |
| Límites         | Visitante anónimo: `auth/me` y `refresh` dan 401. Sin login, registro, reservas, favoritos ni admin: cualquier escritura o endpoint no soportado responde 501 y no hay respaldo a la API real. Los datos no persisten. Las fechas ocupadas son relativas a hoy. |
| Offline         | Tras `npm ci` no necesita red: dependencias, worker, fotos e íconos del footer son locales. Los pedidos a otros orígenes (incluida la API real en `localhost:8080`) se bloquean como error de red.                                                              |

### Variables de entorno públicas

Vite incorpora al bundle del navegador las variables con prefijo `VITE_`. No pongas secretos, tokens ni credenciales en ellas.

| Variable               | Uso                                                                                                                                                                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `VITE_API_URL`         | Base de las solicitudes HTTP del cliente en `src/services/api.js` (`resolveApiBase`). Si falta, el modo desarrollo usa `http://localhost:8080/api`; un build de producción sin la variable falla con un error explícito en lugar de pedir a `undefined/...`. |
| `VITE_WHATSAPP_NUMBER` | Número que habilita el botón de WhatsApp en `src/components/WhatsAppButton/WhatsAppButton.jsx` cuando cumple el formato esperado.                                                                                                                            |

Definí los nombres necesarios en tu configuración local sin publicar secretos. El valor por defecto de `VITE_API_URL` en desarrollo es comportamiento del código, no una credencial.

## Scripts disponibles

Ejecutá estos comandos desde `frontend/`:

| Comando                | Uso                                                        |
| ---------------------- | ---------------------------------------------------------- |
| `npm run dev`          | Inicia el servidor de desarrollo de Vite.                  |
| `npm run dev:mock`     | Inicia Vite con API simulada (MSW) en `127.0.0.1:15173`.   |
| `npm run build`        | Genera el bundle de producción.                            |
| `npm run preview`      | Sirve localmente el bundle generado para inspección.       |
| `npm run lint`         | Ejecuta ESLint sobre el paquete frontend.                  |
| `npm run test`         | Ejecuta Vitest una vez.                                    |
| `npm run test:watch`   | Ejecuta Vitest en modo interactivo/watch.                  |
| `npm run coverage`     | Ejecuta Vitest con cobertura V8.                           |
| `npm run format`       | Formatea archivos fuente con Prettier y modifica archivos. |
| `npm run format:check` | Comprueba el formato con Prettier sin modificar archivos.  |

El hook versionado de pre-commit conserva Gitleaks y aplica el formateo staged mediante `frontend/scripts/pre-commit.sh`.

## Arquitectura

- `src/main.jsx`: punto de entrada; monta React, Inter y los estilos globales.
- `src/App.jsx`: `BrowserRouter`, shell público, carga diferida de páginas, guards de autenticación, fallback de carga y boundary de errores de chunks.
- `src/components/`: componentes reutilizables, navegación, formularios, diálogos y piezas del panel.
- `src/pages/`: pantallas agrupadas por recorrido, como Home, detalle, reservas, favoritos y administración.
- `src/context/AuthContext.jsx`: estado global de autenticación.
- `src/hooks/`: hooks de autenticación, disponibilidad, búsqueda, tablas, recomendaciones y reservas.
- `src/services/`: acceso HTTP y servicios de dominio.
- `src/utils/`: utilidades compartidas.
- `src/test/`: configuración y utilidades de las pruebas; `setup.js` carga `@testing-library/jest-dom/vitest` y `cssContractUtils.js` aporta helpers para leer archivos CSS y calcular contraste en los tests de contrato.
- `src/assets/`: recursos empaquetados, con el CSS de autenticación (`css/auth.css`) y las imágenes oficiales de marca en `images/`.
- `src/styles/datepicker.css`: estilos compartidos de los calendarios, importados desde `main.jsx`.

### Rutas principales

Las rutas se declaran en [`src/App.jsx`](src/App.jsx):

- Públicas: `/`, `/search` (redirige al inicio conservando la búsqueda), `/login`, `/register`, `/lodgings/:id`, `/unauthorized` y la ruta de no encontrado.
- Requieren autenticación: `/booking/:lodgingId`, `/booking/confirmation`, `/my-reservations` y `/favorites`.
- Requiere rol ADMIN: `/administración`. `/admin` es un alias que redirige a la ruta canónica. Ambas rutas quedan dentro del guard `RequireAdmin` (`App.jsx:82-88`), de modo que una visita anónima a `/admin` termina en `/login` y no en el panel. En esas rutas el shell público no se renderiza: `App.jsx:37-40` detecta los prefijos `/administración` y `/admin` y suprime `Header` y `Footer` (`App.jsx:49-53` y `App.jsx:94-98`).

Pantallas principales:

- [`src/pages/Home/Home.jsx`](src/pages/Home/Home.jsx)
- [`src/pages/ProductDetail/ProductDetail.jsx`](src/pages/ProductDetail/ProductDetail.jsx)
- [`src/pages/Booking/`](src/pages/Booking/)
- [`src/pages/Favorites/FavoritesPage.jsx`](src/pages/Favorites/FavoritesPage.jsx)
- [`src/pages/MyReservations/MyReservationsPage.jsx`](src/pages/MyReservations/MyReservationsPage.jsx)
- [`src/pages/Admin/Admin.jsx`](src/pages/Admin/Admin.jsx)

### Servicios y solicitudes

- [`src/services/api.js`](src/services/api.js): cliente HTTP compartido con `credentials: "include"`, CSRF para mutaciones, deadline de 15 segundos y un reintento después de refrescar la sesión.
- [`src/services/refreshCoordinator.js`](src/services/refreshCoordinator.js): coordina el refresh de sesión cuando varias solicitudes reciben `401`.
- [`src/services/authService.js`](src/services/authService.js): login, registro y sesión.
- [`src/services/lodgingService.js`](src/services/lodgingService.js): alojamientos, búsqueda, ciudades, disponibilidad y recomendaciones.
- [`src/services/reservationService.js`](src/services/reservationService.js): reservas y cancelaciones.
- [`src/services/favoriteService.js`](src/services/favoriteService.js): favoritos.
- [`src/services/ratingService.js`](src/services/ratingService.js): calificaciones.
- [`src/services/uploadService.js`](src/services/uploadService.js): uploads multipart.
- [`src/services/adminCatalogService.js`](src/services/adminCatalogService.js): operaciones del catálogo administrativo.
- [`src/services/categoryService.js`](src/services/categoryService.js): categorías públicas.

Los guards [`src/components/RequireAuth.jsx`](src/components/RequireAuth.jsx) y [`src/components/RequireAdmin.jsx`](src/components/RequireAdmin.jsx) protegen los recorridos que requieren sesión o rol. Mientras la sesión se resuelve, ambos muestran `RouteLoadingFallback` (`RequireAuth.jsx:9`, `RequireAdmin.jsx:9`). Una visita anónima a cualquier recorrido protegido va a `/login` con la ruta de origen en `from` y un mensaje para la persona usuaria (`RequireAuth.jsx:11-23`, `RequireAdmin.jsx:11-23`); quien inicia sesión sin rol `ADMIN` es enviado a `/unauthorized` (`RequireAdmin.jsx:25`).

### Sesión y resultados inciertos

La sesión vive en cookies que comparten todas las pestañas, y una respuesta puede perderse después de que el servidor guardó el cambio. Estas reglas evitan mostrar datos de otra cuenta o repetir una reserva.

**Un cambio de sesión a la vez.** [`sessionTransitions.js`](src/services/sessionTransitions.js) pone en cola ingresos, registros y cierres, en el orden de los clics. Cada cambio aumenta una generación: si una respuesta privada pertenece a una generación anterior, se descarta. Solo se interrumpe un cierre cuando no había una sesión confirmada.

**Las demás pestañas se enteran.** [`sessionChannel.js`](src/services/sessionChannel.js) avisa que la sesión cambió, sin enviar datos de la cuenta. Las otras pestañas ocultan lo privado y se recargan. Si el navegador no admite el canal, la aplicación funciona igual, sin ese aviso.

**Solo un 4xx prueba un rechazo.** Una respuesta perdida, tardía, ilegible o 5xx tiene resultado incierto ([`uncertainResult.js`](src/utils/uncertainResult.js)). En ese caso no se reenvía a ciegas:

| Acción                 | Qué se comprueba                              |
| ---------------------- | --------------------------------------------- |
| Ingresar o registrarse | Quién está conectado, con `/auth/me`          |
| Reservar               | Si la reserva aparece en la lista del huésped |
| Cancelar               | El estado actual de la reserva en la lista    |

**Límites conocidos.** Al recargar la página se olvida que una reserva o cancelación había quedado incierta; el estado real se ve en «Mis reservas». Si se pierde la respuesta de un ingreso, las otras pestañas no reciben el aviso.

## Testing y cobertura

Vitest está configurado en [`vite.config.js`](vite.config.js) con entorno `jsdom`, globals, CSS deshabilitado para los tests y setup en [`src/test/setup.js`](src/test/setup.js). Además limpia y restablece los mocks entre tests (`clearMocks` y `restoreMocks`, `vite.config.js:13-14`), aplica un `testTimeout` de 10000 ms (`vite.config.js:15`) y en CI impide tests marcados como `only` con `forbidOnly` (`vite.config.js:16`). Los tests se mantienen junto al código, usando nombres `*.test.js` y `*.test.jsx`.

`npm run coverage` genera reportes de texto y HTML en `frontend/coverage/`. Los umbrales configurados son:

- Statements: `85%`
- Branches: `80%`
- Functions: `74%`
- Lines: `87%`

El cálculo excluye `src/main.jsx`, todo `src/test/` y los propios archivos de test (`vite.config.js:26-30`).

Los escenarios Playwright no viven en este paquete: la configuración y los tests E2E están en el directorio hermano [`../e2e/`](../e2e/). El frontend README no afirma que esos escenarios puedan ejecutarse sin el backend, la base de datos y los servicios requeridos.

## Alcance de este README

Este archivo documenta el paquete frontend y sus comandos observables. No declara preparación para producción, entrega externa de email o WhatsApp, disponibilidad de infraestructura, resultados de CI para revisiones futuras ni soporte de funcionalidades que el código no implementa.
