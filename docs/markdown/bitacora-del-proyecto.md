---
title: "Bitácora del Proyecto"
subtitle: "TuHospedaje — de la base del sistema a la versión 1.1.3"
author: "Equipo de Desarrollo"
date: "Diciembre 2026"
---

# BITÁCORA DEL PROYECTO — TUHOSPEDAJE

## 1. Cómo leer esta bitácora

Esta bitácora cuenta en orden cronológico cómo se construyó TuHospedaje: qué se entregó en cada etapa, qué se decidió y por qué, qué quedó fuera a propósito y qué no se comprobó. Cada hito cita su fuente (commit, pull request o documento) para que pueda verificarse.

- **Corte:** 2026-12-16, tag **v1.1.3**. Siguen integrados los hitos anteriores: las tareas T1 a T14 cerraron en `main@c9d91d0` y el tag `v1.0.1` (`bd3bc43`), seguidas por el cierre del contrato `409`, la documentación técnica, la higiene de compilación y el primer lote de `NullAway` (PRs #453 a #474), el inicio rápido para corrección académica (PR #476), la modernización de Playwright E2E y CI (PRs #478 a #480), la modernización del frontend (PRs #481 a #486), los releases **v1.1.0** (`ae2ae02`, PR #488) y **v1.1.1** (`1a66703`, PRs #489 a #491), la exclusión de archivos locales de la raíz (`9a12551`, PR #492), el release **v1.1.2** (`e092c36`, PR #495), el fallback de la API en desarrollo (PR #496, `efe0352`), la glibc parcheada de la imagen de runtime (PR #497, `main@757269c`), las fotos de alojamiento en el inicio rápido de desarrollo (PR #498) y los scripts de shell en LF (PR #499). El detalle está en la sección 6.6.
- **Alcance:** resume y enlaza los informes y planes de prueba de cada sprint. No los reemplaza ni redefine el alcance de [product.md](../../product.md).
- **Límite:** no afirma que el sistema esté desplegado ni verificado en producción. La sección 9 detalla qué falta comprobar.

## 2. Línea de tiempo

| Fecha | Hito | Evidencia |
| --- | --- | --- |
| 2026-05-18 | Inicio del repositorio con la base del Sprint 1 | commit `74cb8a2` |
| Mayo 2026 | Sprint 1 y Sprint 2 (documentados con fecha de mes) | `sprint-1-report`, `sprint-2-report` |
| 2026-06-04 | Sprint 3 integrado: búsqueda, galería, favoritos, íconos y rediseño del panel | commit `7c29cf7` |
| 2026-06-10 | Sprint 4 integrado: reservas, WhatsApp, email de confirmación y E2E | commit `3343017` |
| 2026-06-27 | Cierre del Sprint 4 con pruebas faltantes y documentación | commit `4671cb1` |
| 2026-07-23 | Rama `sprint-4` integrada en `main` | PR #36 (`8a3fd43`) |
| 2026-08-10 | Reconciliación documental del Sprint 4 | PR #76 (`fe9420f`) |
| 2026-11-04 | Rediseño visual integrado en `main` | PR #343 (`ab73d8e`) |
| 2026-11-07 | Release **v1.0.0** y cierre del plan de endurecimiento | PR #413, tag `v1.0.0` en `a3f90a6` |
| 2026-11-08 | Unificación de errores 401/403 y deuda técnica posterior al release | PR #415 a #423, `main@83cda57` |
| 2026-11-08 a 11-10 | Correcciones de v1.0.1 (T1 a T13) | PR #425 a #449, `main@c9d91d0` |
| 2026-11-11 | Release **v1.0.1** (T14) con entregables regenerados | PR #451, tag `v1.0.1` en `bd3bc43` |
| 2026-11-12 a 11-17 | Cierre posterior a v1.0.1: contrato 409, docs de API/backend, guards de compilación y NullAway lote 1 | PR #453 a #474, `main@53d554a` |
| 2026-11-18 a 11-19 | Inicio rápido para corrección académica (`dev-setup.sh`, huésped demo) | PR #476, `main@f3d5eba` |
| 2026-11-24 | Modernización de Playwright E2E y CI (Ubuntu Noble, `mobile-webkit`, `axe-core` WCAG AA y snapshots visuales) | PR #478 a #480, `main@721fee2` |
| 2026-11-24 a 11-25 | Modernización del frontend: LCP, tokens y tablas del Admin, autofill/ARIA, `<dialog>` nativo y `@container` | PR #481 a #486, `main@7f4e846` |
| 2026-11-25 a 11-26 | Sincronización de entregables y release **v1.1.0** | PR #487, #488, tag `v1.1.0` en `ae2ae02` |
| 2026-12-02 | Corrección de la grilla móvil en Home, release **v1.1.1** y exclusión de archivos locales de la raíz | PR #489 a #492, tag `v1.1.1` en `1a66703`, `main@9a12551` |
| 2026-12-05 | Release **v1.1.2** | PR #495, tag `v1.1.2` en `e092c36` |
| 2026-12-15 | Fallback de la API en desarrollo y glibc parcheada en la imagen de runtime | PR #496 y #497, `main@757269c` |
| 2026-12-15 a 12-16 | Fotos de alojamiento en el inicio rápido de desarrollo, scripts de shell en LF y cierre documental **v1.1.3** | PR #498, PR #499 y PR de cierre; tag `v1.1.3` |

## 3. Sprint por sprint

Las 35 historias oficiales (#1 a #35) se reparten entre los cuatro sprints. Las historias #36 a #43 y la cancelación de reservas son incrementos posteriores y no integran ese conjunto oficial.

### Sprint 1 — Base del sistema (US #1 a #11)

Estructura responsive, catálogo público, galería, paginación y panel de administración de alojamientos. El plan de pruebas aprobó 11 de 11 casos y registró 37 tests automatizados de backend. Detalle: informe y plan del Sprint 1.

### Sprint 2 — Seguridad y organización (US #12 a #21)

Autenticación con JWT, roles, categorías y características. La US #19 (correo de confirmación de registro) es la única historia opcional y no evaluada. El plan documenta 9 casos (TC-12 a TC-20), declara el incremento aprobado y registra 49 tests automatizados (JUnit 5 y MockMvc) sin fallos.

### Sprint 3 — Búsqueda, favoritos y políticas (US #22 a #29)

Búsqueda por ciudad y fechas, disponibilidad, favoritos, políticas, compartir en redes, puntuaciones y eliminación de categorías. El plan registró 139 tests de backend en verde y 62 de 62 escenarios funcionales, más cinco mejoras complementarias (TC-30 a TC-34).

### Sprint 4 — Reservas (US #30 a #35)

Selección de fechas con bloqueo de días ocupados, detalle e inicio de reserva, confirmación, historial personal, botón de WhatsApp y correo de confirmación. En CI sobre `main` quedaron 422 de 422 tests de backend, 416 de 416 de frontend (53 archivos) y 45 escenarios E2E en 13 specs. El plan verificó 152 de 152 escenarios funcionales.

## 4. Plan de endurecimiento (P0 a P28)

Después del Sprint 4 se ejecutó un plan de 29 tareas en 10 fases (0 a 9) para dejar el producto listo para publicar. Cerró con el release v1.0.0. Fuente: pull requests integrados hasta el tag `v1.0.0` (`a3f90a6`).

| Fase | Tareas | Qué entregó |
| --- | --- | --- |
| 0 | P0 | Subida local de imágenes (`LocalImageStorageService`) en lugar de Cloudinary, con validación de tipo real del archivo |
| 1 | P1 | Rate limit por IP real detrás de un proxy inverso |
| 2 | P2 a P4 | Revocación inmediata de JWT al cambiar la contraseña, empaquetado estable del backend y borrado seguro de alojamientos |
| 3 | P5 a P8 | Accesibilidad: contraste, teclado y ARIA, voseo homogéneo y tabla de administración operable en pantallas angostas |
| 4 | P9 a P11 | Continuidad de la experiencia: destino tras el login, fechas en la ficha y formato local de fechas |
| 5 | P12 a P17 | Integridad del backend: códigos 4xx correctos, unicidad de puntuaciones, zona horaria, bloqueo de reservas concurrentes, política de contraseñas y correos en español |
| 6 | P18 a P21 | CI e infraestructura: permisos mínimos, acciones fijadas por SHA, dependencias sin alertas altas y `.gitignore` saneado |
| 7 | P22 a P25 | Frontend: limpieza de CSS e imágenes sin uso, títulos dinámicos, landmarks semánticos, objetivos táctiles de 44×44 px y tokens del Manual v2.1 |
| 8 | P26 y P27 | Documentación: README con arranque desde cero y definición del proyecto actualizada |
| 9 | P28 | Versión 1.0.0 |

## 5. Release v1.0.0

El 2026-11-07 se creó el tag anotado `v1.0.0` sobre `a3f90a6` (PR #413). Las imágenes de backend y frontend se escanean con Trivy y se publican en GHCR desde CI. Los conteos de CI registrados en el seguimiento del proyecto para esa revisión son 780 tests de backend (1 omitido), 759 de frontend con 94,5 % de cobertura de líneas y E2E en Chromium, Firefox y móvil. Estos conteos se citan del registro; no se recalcularon para este documento.

## 6. Después de v1.0.0

### 6.1 Deuda técnica posterior al release (2026-11-08)

| PR | Cambio |
| --- | --- |
| #415 | Versiones del stack corregidas en README y definición del proyecto |
| #417 | Las respuestas 401 y 403 de Spring Security devuelven cuerpo JSON localizado |
| #419 | OpenAPI alineado con los códigos 401 y 403 reales |
| #421 | Guard de respuestas ya enviadas y prueba de token CSRF inválido |
| #423 | Estilos `.btn-cancel` centralizados y utilidades de contrato CSS compartidas |

Al final de esta etapa `main` quedó en `83cda57` (793 tests de backend con 1 omitido, 767 de frontend y E2E en los tres navegadores, según el registro del proyecto).

### 6.2 Correcciones de v1.0.1

Una revisión general de `main@83cda57` produjo la lista de correcciones y endurecimientos de v1.0.1. Las tareas T1 a T8 se integraron en `main@9ef737d` y la secuencia T9 a T13 llevó `main` a `c9d91d0`. Fuente: los pull requests de la tabla siguiente.

| Tarea | PR | Resultado |
| --- | --- | --- |
| T1 | #425 | La sesión se renueva al arrancar si `/auth/me` responde 401 |
| T2 | #427 | El límite de login por email (30 por minuto) queda por encima del límite por IP |
| T3 | #429 | El largo máximo de la URL de imagen (255) coincide con la columna de la base |
| T4 | #431 | Script y runbook de backup del volumen de uploads |
| T5 | #433 | Las variables de producción llegan al backend en `compose.prod.yaml` |
| T6 | #435 | Cabeceras de seguridad y CSP en el nginx del frontend |
| T7 | #437 | CI, Dockerfile y acciones migrados a Node 24 |
| T8 | #439 | Higiene previa al release: puertos en loopback, `HEAD` en GET públicos, configuración obsoleta eliminada |
| T9 | #445 | Versión 1.0.1 alineada en backend, frontend, e2e y OpenAPI |
| T10 | #448 | Toolchain reproducible de PDFs con manifiesto `SOURCES.sha256` |
| T11 | #446 | Claridad de estado: avisos de registro histórico y tabla configurado vs comprobado |
| T12 | #449 | Bitácora del proyecto y rediseño editorial de portadas y tablas |
| T13 | #447 | Cierre de reservas: pass-through de `TOMCAT_INTERNAL_PROXIES`, regex de assets en nginx y gitignore |
| T14 | #451 | Pulido documental final y entregables regenerados para el tag `v1.0.1` (`bd3bc43`) |

### 6.3 Cierre posterior a v1.0.1 (2026-11-12 a 2026-11-17)

Después del tag `v1.0.1` se cerró el contrato HTTP `409 Conflict` para duplicados y carreras de unicidad, se documentaron en detalle el backend y los 50 endpoints de la API con pruebas anti-deriva contra `/v3/api-docs`, se corrigió el aislamiento de limpieza en `AbstractIntegrationTest` y se activaron guards de compilación junto con el primer lote de `NullAway`.

| PR | Cambio |
| --- | --- |
| #453, #458 | Nombres y emails duplicados responden `409 Conflict` con mensajes localizados (`es`/`en`) |
| #459 | Referencia de los 50 endpoints (`api-reference.md`), arquitectura del backend (`backend-architecture.md`) y test anti-deriva contra `/v3/api-docs` |
| #461 | Limpieza de tablas hijas con FK a `users` (`email_outbox`, `refresh_tokens`) en `AbstractIntegrationTest` |
| #463 a #466 | Migración de deprecaciones de Jackson 3, `HttpStatus` y `MariaDBContainer`, limpieza de dependencias/imports y `failOnWarning` + Checkstyle en `verify` |
| #467, #468 | Piloto y lote 1 de Error Prone + `NullAway` con `@NullMarked` en 11 paquetes del backend |
| #470 | Estabilidad del test de rate limit ante cambio de minuto |
| #471 a #474 | Cierre de los seguimientos `#454` a `#457`: carreras de constraint única a `409`, renombre solo por mayúsculas/minúsculas en políticas y alojamientos, mensajes localizados en `Auth`/`Reservation`/`LodgingQuery` y verificación completa de `ApiError` en `/v3/api-docs` |

Al cierre de esta etapa `main` quedó en `53d554a` (861 tests de backend corridos con 1 omitido, 52 tests en `tools/tests` y los 6 jobs de CI en verde).

### 6.4 Entrega académica, Playwright E2E y modernización frontend (2026-11-18 a 2026-11-25)

Tras el corte documental de `#475` (`2113c00`) se sumaron el arranque simplificado para corrección académica, la modernización de la suite Playwright en CI y una pasada de mejoras de plataforma web sobre `frontend/` dividida en 6 PRs apilados.

| PR | Cambio |
| --- | --- |
| #476 | Inicio rápido para corrección: `scripts/dev-setup.sh`, migración demo `db/dev/V1_9001__dev_demo_guest.sql` (`huesped@tuhospedaje.com`) y guía en `README.md` (`main@f3d5eba`) |
| #477 | Volumen aislado para `backend/target` en desarrollo contenedorizado |
| #478 a #480 | Playwright `1.61.1`, contenedor Ubuntu Noble fijado por digest en CI con `mobile-webkit` (CI bajó de ~24 min a ~12 min), runner local `e2e/scripts/run-e2e.cjs`, `storageState`, auditoría WCAG AA con `@axe-core/playwright` y snapshots visuales (`main@721fee2`) |
| #481 | Priorización LCP (`fetchPriority="high"`, sin `loading="lazy"` sobre el pliegue) y dimensiones explícitas en imágenes de `LodgingGallery`, `ProductCard`, `Home`, `Header` y `Footer` |
| #482 | Tokens CSS en `App.css`/`Admin.css` sin hex fijos, tablas Admin navegables por teclado (`tabIndex={0}`, `role="region"`, `thead` sticky) y margen inferior para el botón flotante |
| #483 | `autoComplete`, `enterKeyHint`, `<search>`, asociación ARIA completa de errores y foco directo por ref en formularios de autenticación, reserva, búsqueda y Admin |
| #484 y #485 | Primitiva `<dialog>` nativa (`ModalDialog` con `showModal()` y fallback para Safari/WebKit), migración de `ConfirmDialog`, los 3 modales Admin, `ShareModal`, `GalleryModal`, `UserProfileModal` y `LodgingFormModal`, y reemplazo de `window.confirm` en `MyReservationsPage` |
| #486 | Container queries (`@container`) en `LodgingGallery`, `ProductCard`, `ReviewsSection` y `BookingPage`, y cierre accesible por `Escape`/click externo con retorno de foco en el menú mobile de `Header` |

Al cierre de esta etapa `main` quedó en `7f4e846` con los 7 jobs de CI en verde en el run `45646830494` (`frontend`, `backend`, `e2e` en `chromium`, `firefox`, `mobile-chromium` y `mobile-webkit`, y `containers`).

### 6.5 Releases v1.1.0 y v1.1.1 (2026-11-25 a 2026-12-04)

| PR | Cambio |
| --- | --- |
| #487 | Sincronización documental de la bitácora, PDF de entregables y `DESIGN.md` hasta `main@7f4e846` (`main@e7a3e9d`) |
| #488 | Release **v1.1.0**: alineación de manifiestos y versión OpenAPI a `1.1.0`, tag anotado `v1.1.0` y publicación en GHCR (`main@ae2ae02`) |
| #489 | Exclusión de archivos locales ajenos al producto (`.gitignore`) y limpieza de sus citas en la bitácora (`main@0fcb331`) |
| #490 | Corrección del desborde horizontal en Home móvil cuando fallan imágenes de tarjetas (`minmax(0, 1fr)` en `Home.css`, `max-width: 100%` en `ProductCard.css` y E2E en `mobile-shell.spec.js`, `main@36120b0`) |
| #491 | Release **v1.1.1**: alineación de versión a `1.1.1`, tag anotado `v1.1.1`, GitHub Release `Latest` y publicación en GHCR (`main@1a66703`) |
| #492 | Exclusión de archivos locales de herramientas de la raíz del repositorio entregado y actualización del guard en `tools/tests/test_repo_hygiene.py` (`main@9a12551`) |

Al cierre de esta etapa `main` quedó en `9a12551` con el CI 7/7 en verde (sin despliegue en producción externa).

### 6.6 Cierre v1.1.2 y v1.1.3 (2026-12-05 a 2026-12-16)

| PR | Cambio |
| --- | --- |
| #495 | Release **v1.1.2**: alineación de versión a `1.1.2` en backend, frontend, e2e y OpenAPI, y tag anotado `v1.1.2` (`e092c36`) |
| #496 | Si falta `VITE_API_URL`, el frontend de desarrollo usa `http://localhost:8080/api`. Sin ese fallback, una revisión vio `POST http://localhost:5173/undefined/lodgings` con 404. Una build de producción sin la variable falla de forma explícita (`efe0352`) |
| #497 | La imagen de runtime exige glibc parcheada: el build falla si `libc6` queda por debajo de `2.43-2ubuntu2.8` (CVE-2026-136270) (`757269c`) |
| #498 | Alta y edición de alojamientos con fotos en el inicio rápido de desarrollo. El validador solo aceptaba `https`, y ese entorno sirve `http://localhost`. `http` queda permitido solo para `localhost` o `127.0.0.1`, con ruta bajo `/uploads/` o `/canonical-lodging-images/`, y solo si el único perfil activo es `dev`. Producción sigue exigiendo `https` (PR #498). Una regresión E2E cubre la carga real y la edición (`1e5b45a`) |
| #499 | Los scripts de shell quedan fijados a LF para que un checkout en Windows pueda ejecutar `dev-setup.sh` y los entrypoints de los contenedores (`2efabd2`) |

El tag **v1.1.3** alinea backend, frontend, e2e y OpenAPI y cierra esta documentación en el PR de cierre. Los PR #495 a #499 están en `main` (`2efabd2`). No hubo despliegue en producción externa.

## 7. Decisiones

| Decisión | Motivo | Fuente |
| --- | --- | --- |
| Cloudinary reemplazado por almacenamiento local (#122) | Había credenciales expuestas en commits antiguos y la US #3 exige subida funcional sin depender de un servicio externo | P0 |
| Revocación de JWT con `token_version` | Un cambio de contraseña invalida de inmediato los tokens anteriores, sin esperar su expiración | P2, migración V12 |
| Bloqueo pesimista sobre `Lodging` al reservar | El control optimista de `Reservation` no frena inserciones concurrentes sobre las mismas fechas | P15 |
| **D2:** límite de login por email en 30 por minuto | Evita que un atacante bloquee la cuenta de otra persona; el límite por IP se alcanza antes | T2 |
| **D3:** largo máximo de URL de imagen en 255, sin migración V14 | Alinea la validación con la columna `VARCHAR(255)` sin tocar el esquema | T3 |
| **D6:** cabeceras estándar y CSP con `img-src 'self' data: blob: https:` | Protección base del navegador sin romper la carga de imágenes | T6 |
| **D7:** regex de assets en nginx y proxies en T13; `Category.imageUrl` diferido | Resuelve las reservas de despliegue sin introducir una migración V14 antes del release | T13 |
| H5 pospuesto a después de v1.0.1 | Cambiar el usuario del contenedor de desarrollo podía desestabilizar los permisos de los volúmenes locales | T8 |
| Política offline para autochequeos | Maven y Testcontainers no descargan ni sustituyen imágenes; es una regla de conveniencia, no un sandbox | `offline-safetyunit.md` |

Las decisiones que cambian contratos o comportamiento visible se consultaron antes de implementarse.

## 8. Qué quedó fuera a propósito

- **Alcance del producto:** pasarela de pagos, mensajería interna y mapas interactivos.
- **N6:** depende de la configuración del proxy TLS externo.
- **H5:** contenedor de desarrollo como root sobre `./backend`, pospuesto por la razón de la sección 7.
- **Migración V14 para `Category.imageUrl`:** en base es `VARCHAR(2048)` (`V6`) mientras `HttpsImageUrlValidator` valida hasta 255; se difiere para no alterar el esquema antes del corte.
- **Extensión de `@NullMarked` a `service/impl`, `dto/**` y `entity`:** tras cubrir 11 paquetes en `#467` y `#468`, el resto se difiere para no modificar entidades JPA ni DTOs en el corte de entrega.
- **N10 a N19, H7 y H8:** hallazgos menores y limpieza local, reservados para issues posteriores. El detalle de cada uno no forma parte de este repositorio.

## 9. Límites conocidos

Esta tabla separa lo que el repositorio configura de lo que se comprobó en un entorno real.

| Control | Estado en el repositorio | Comprobado en producción |
| --- | --- | --- |
| TLS y reverse proxy | Fuera de Compose; el proxy debe conservar `Host` y enviar `X-Forwarded-Proto: https` | No comprobado |
| Entrega real de correo | Outbox y SMTP configurables, desactivados por defecto | No comprobado |
| Backups externos | Scripts y runbooks para MariaDB y uploads | No comprobado |
| Imágenes canónicas | La demo monta por defecto las 190 copias optimizadas del repositorio; el montaje de los originales externos es opcional | No comprobado |
| Longitud URL de categoría | Base admite 2048 (`V6`), validador restringe a 255 sin migración V14 | Restringido por API, esquema diferido |

Los informes anteriores a v1.0.0 son registros históricos y no describen el estado actual. La correspondencia de las historias oficiales #1 a #35 está en la [matriz de trazabilidad](compliance/close-user-story-gaps-traceability.md).

## 10. Fuentes

- Informes y planes de prueba de los Sprints 1 a 4: `docs/markdown/sprint-{1..4}/`.
- Plan de endurecimiento y correcciones de v1.0.1: pull requests y tags `v1.0.0` y `v1.0.1` citados en las secciones 4 y 6.
- Referencia técnica vigente: `docs/markdown/backend-architecture.md`, `docs/markdown/api-reference.md` y `docs/markdown/api-error-contract.md`.
- Historia de Git: commits y pull requests citados en cada tabla.
- Alcance oficial: [product.md](../../product.md) y la [matriz de trazabilidad](compliance/close-user-story-gaps-traceability.md).
