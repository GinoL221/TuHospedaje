# Guion de Demostración Académica — TuHospedaje

## Objetivo

Mostrar de punta a punta los recorridos definidos en [product.md](../../../product.md): exploración y búsqueda, autenticación con roles, favoritos, reserva e historial/cancelación, y administración del catálogo.

La demostración usa un entorno local descartable. El hardening operativo de producción queda fuera del recorrido académico.

## Preparación

1. Confirmar que el checkout contiene la revisión destinada a la demostración.
2. Seguir el inicio rápido del [README](../../../README.md) («Para corregir: inicio rápido»): `./scripts/dev-setup.sh` y el Compose de desarrollo con seed. Ese flujo ya levanta MariaDB, backend y frontend; no hace falta iniciarlos por separado.
3. Abrir `http://localhost:5173` (usar `localhost`, no `127.0.0.1`, por la política CORS de desarrollo). Verificar las imágenes incluidas en el catálogo, la búsqueda y la galería de un alojamiento.
4. Abrir una ventana incógnito para el recorrido de huésped y otra ventana normal para el administrador.

El usuario administrador de demo usa la credencial de desarrollo documentada en el README. Para el recorrido de huésped podés usar directamente el usuario demo sembrado (`huesped@tuhospedaje.com` / `Huesped1234`), o crear una cuenta nueva si querés mostrar el registro (#16/#17).

El seed incluye siete reservas confirmadas para ese huésped (migraciones `V13_9002__dev_demo_stays.sql` y `V13_9003__dev_demo_reviews.sql`): cinco estadías finalizadas y valoradas (*Hotel Buenos Aires Centro*, *Cabaña Los Arrayanes*, *Cabaña del Lago*, *Hotel Internacional* y *Cabaña El Mirador*), una finalizada pendiente de valorar (*Departamento Palermo Soho*) y una futura (*Hostel Córdoba Backpackers*). Para mostrar la HU #28 —la web no permite reservar en fechas pasadas—: en **Mis reservas** elegir «Ver alojamiento» en la reserva de *Departamento Palermo Soho*, ir a **Reseñas** y completar «Dejá tu reseña» (puntaje y comentario). Las fechas son relativas al día en que se aplica el seed. Además, `V13_9006__dev_demo_more_reviews.sql` completa dos reseñas por alojamiento con tres huéspedes ficticios que no pueden iniciar sesión. Si el volumen demo ya tenía reservas o valoraciones distintas del seed original, las migraciones no agregan nada y conservan esos datos.

## Recorrido recomendado

### 1. Catálogo y búsqueda — huésped anónimo

- Abrir la página inicial.
- Mostrar las tarjetas de alojamientos y el formulario de búsqueda.
- Buscar por ciudad y fechas (check-in y check-out).
- Abrir un resultado y mostrar nombre, ubicación, precio, descripción, características, políticas, galería y disponibilidad.
- Intentar reservar sin sesión: el flujo debe llevar a iniciar sesión.

**Evidencia:** `product.md`, TC-30, TC-31, TC-40 y TC-41.

### 2. Registro, autenticación y favoritos — huésped

- Crear una cuenta desde **Crear cuenta** e iniciar sesión con ella (o saltar el registro e iniciar sesión con el huésped demo sembrado `huesped@tuhospedaje.com` / `Huesped1234`).
- Mostrar en el encabezado el usuario autenticado, **Favoritos**, **Mis reservas** y **Cerrar sesión**.
- Volver a Home y marcar el alojamiento con el corazón de la tarjeta (`ProductCard`); después abrir **Favoritos**. El detalle no tiene control para marcar favoritos. En **Favoritos** la acción disponible es **Quitar de favoritos**.
- Recargar la página para mostrar que la sesión persiste mediante cookies.

Como evidencia técnica opcional, mostrar en las herramientas del navegador que `ACCESS_TOKEN` es `HttpOnly` y que las mutaciones usan el token CSRF. No mostrar valores sensibles en una grabación o presentación.

**Evidencia:** TC-42 y TC-43.

### 3. Reserva y confirmación — huésped autenticado

- Volver al detalle del alojamiento.
- Elegir un rango futuro disponible; las fechas ocupadas deben aparecer deshabilitadas.
- Hacer click en **Reservar**.
- Confirmar que el formulario muestra los datos del alojamiento, los datos del huésped, las fechas y el total calculado.
- Completar el teléfono y confirmar la reserva.
- Mostrar la pantalla de confirmación con alojamiento, fechas, huésped, total y aviso de email.
- Seguir **Ver mis reservas**.

Para el entorno local, si el outbox o SMTP están deshabilitados (`TUHOSPEDAJE_EMAIL_OUTBOX_ENABLED` o `MAIL_SMTP_ENABLED` en `false`), los correos quedan registrados como filas `PENDING` en la tabla `email_outbox` (mediante `EmailOutboxServiceImpl`). Mostrar esa fila en base de datos como evidencia de solicitud de envío; no afirmar que el email llegó a un buzón sin Mailtrap configurado.

**Evidencia:** TC-30, TC-31, TC-32 y TC-35.

### 4. Historial y cancelación — huésped autenticado

- Abrir **Mis reservas**.
- Mostrar nombre del alojamiento, ciudad, fechas, noches, número de reserva, fecha de creación, total y estado **Confirmada** (`CONFIRMED` en la API).
- Hacer click en **Cancelar reserva**.
- Confirmar la operación en el diálogo.
- Verificar que el estado cambia a **Cancelada** (`CANCELLED` en la API) y que la acción de cancelación deja de aparecer.
- No repetir la cancelación desde la interfaz: al pasar a **Cancelada** el botón desaparece. La segunda cancelación es idempotente solo en la API (`ReservationServiceImpl`), no es un paso demostrable en **Mis reservas**.

**Evidencia:** TC-33, TC-44 y TC-47.

### 5. Administración del catálogo — administrador

- Cerrar la sesión del huésped e iniciar sesión con el administrador demo.
- Abrir el panel desde el nombre del administrador en el encabezado.
- Mostrar el dashboard con el total de reservas y las reservas recientes.
- Recorrer las pestañas de categorías, características, políticas, alojamientos, reservas y usuarios.
- Abrir la edición de un alojamiento y mostrar los campos precargados.
- Para evidenciar CRUD sin dejar basura, crear un registro de prueba en una entidad simple, editarlo y eliminarlo dentro de la misma sesión.
- Cerrar sesión con **Salir** (botón del panel) y volver a la página pública.

No usar una base productiva ni credenciales reales para este recorrido.

**Evidencia:** TC-36, TC-37, TC-38 y TC-39.

### 6. Cierre responsive y evidencia automatizada

- Abrir DevTools con un viewport móvil de `390x844`.
- Mostrar el menú móvil, la navegación y el recorrido de **Mis reservas** sin overflow horizontal.
- Mostrar brevemente el plan de pruebas y los resultados automatizados.
- Resaltar que el workflow actual de CI cubre backend, frontend, Chromium, Firefox, mobile Chromium, mobile WebKit y el escaneo de imágenes de contenedor.

**Evidencia:** TC-45, TC-46 y TC-47; resumen de ejecución de [sprint-4-test-plan.md](sprint-4-test-plan.md).

## Evidencia de CI

El workflow actual (`.github/workflows/ci.yml`) ejecuta backend, frontend, E2E en cuatro proyectos (Chromium, Firefox, mobile Chromium y mobile WebKit) y el escaneo de imágenes de contenedor. Una ejecución histórica del PR #233 (`35346391939`) terminó con seis checks (backend, frontend, E2E Chromium, E2E Firefox, E2E mobile Chromium y containers/Trivy) y no incluía mobile WebKit. [Ver ejecución en GitHub Actions](https://github.com/GinoL221/TuHospedaje/actions/runs/35346391939).

Esa referencia histórica prueba la validación de ese candidato; no describe la matriz actual de CI ni una ejecución posterior al merge sobre `main`. Los artefactos de Playwright de las ejecuciones de CI se conservan durante siete días.

## Validación local del recorrido académico

Una ejecución local posterior sobre el entorno descartable `tuhospedaje-dev-seeded` observó:

- backend, frontend y MariaDB saludables;
- 13 checks Chromium exitosos para smoke, búsqueda, autenticación, reserva y listado de reservas;
- registro de un huésped único, rechazo de acceso a `/administración`, creación y consulta de una reserva futura, cancelación y estado final `CANCELLED` sin una segunda acción de cancelación;
- 7 checks Chromium exitosos para acceso administrativo, dashboard y CRUD de políticas con limpieza de los registros creados.

El primer intento del recorrido huésped usó `127.0.0.1` y la interfaz mostró «No pudimos conectarnos con el servidor…» (en la consola, un error de CORS), porque el origen CORS configurado para desarrollo es `http://localhost:5173`. El mismo recorrido pasó al usar el origen configurado. Esta incidencia no se presenta como un defecto del registro.

También se ejecutó un ensayo técnico directo de dump y restore entre dos MariaDB 10.11 efímeras: coincidió el SHA-256 y se recuperaron historial de migración, tablas y un registro marcador. Ese ensayo no ejecutó `ops/mariadb/backup.sh` ni `restore-verify.sh`, y no validó S3, KMS, retención, RPO/RTO, health de una aplicación restaurada ni cutover productivo.

## Criterio de cierre

La demo está completa cuando se observan estos cuatro resultados:

- catálogo y búsqueda funcionando;
- registro o login con roles diferenciados;
- reserva, consulta y cancelación por parte del huésped;
- administración del catálogo con permisos de administrador.

Los escenarios de SMTP sin Mailtrap y hardening productivo no bloquean el recorrido académico si quedan documentados como condiciones del entorno.

## Límites de evidencia

- Cada alojamiento de la demo tiene cinco imágenes. Si aparece «Sin imagen», revisar el montaje de `assets/canonical-lodging-images/` y registrar el fallo.
- Con el outbox o SMTP deshabilitados, las filas `PENDING` en `email_outbox` prueban la solicitud de envío, no la recepción en un buzón. La entrega real requiere habilitar ambos flags y configurar Mailtrap u otro servidor SMTP.
- La existencia de `ops/mariadb/backup.sh` y `restore-verify.sh` documenta el procedimiento, pero no prueba una ejecución real de backup/restore.
- `backend/.env.example` provee una plantilla sanitizada con marcadores de posición para ejecución local sin secretos reales.
