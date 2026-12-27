# Contrato de errores de la API

Las respuestas de error que produce la aplicación son JSON con esta forma (salvo cinco excepciones sin cuerpo detalladas abajo; no se verificaron los errores que genera el contenedor fuera de la aplicación, ni el cuerpo del estado de salud de actuator):

```json
{ "error": "Mensaje legible", "status": 403 }
```

| Campo | Tipo | Cuándo aparece |
| --- | --- | --- |
| `error` | string | Siempre. Mensaje en el idioma de la petición. |
| `status` | número | Siempre. Repite el código HTTP de la respuesta. |
| `code` | string | Solo en dos casos: `duplicate_email` (registro con email ya usado, respuesta 409) y `last_enabled_admin` (intento de dejar el sistema sin administrador habilitado, respuesta 409). |
| `fields` | objeto | Solo en errores de validación 400 de un cuerpo de petición: campo → mensaje. |

## Idioma

El mensaje sale de `messages_es.properties` o `messages.properties` según el header `Accept-Language`. Con `es` responde en español; con cualquier otro idioma responde en inglés (el paquete por defecto). Sin el header, el idioma lo decide la configuración regional del servidor.

## Quién produce cada respuesta

- `GlobalExceptionHandler` responde los errores que ocurren dentro de un controlador o de la validación: 400, 404, 405, 409, 413, 415, 429 y 500, y el 401 de credenciales inválidas en el login.
- `SecurityErrorHandler` responde los 401 y 403 que decide la cadena de filtros de seguridad, antes de que corra cualquier controlador. Usa el mismo formato.
- Tres productores propios usan también `{error, status}`: `AuthController.handleRefreshRejected` (401 al rechazar el refresco de sesión), `AuthRateLimitFilter` y `RefreshRateLimitFilter` (429 por límite de peticiones).

## 409 por duplicados

Crear o renombrar una categoría, característica o política con un nombre que ya existe responde 409 Conflict, no 400. Crear un alojamiento con un nombre o un email que ya existe, o actualizarlo a un nombre o email que otro alojamiento ya tiene, también responde 409. El mensaje sale de `messages_es.properties` o `messages.properties` según `Accept-Language` e incluye el nombre o el email rechazado. El registro con un email ya usado también responde 409, con `code: "duplicate_email"` en el cuerpo.

Actualizar un alojamiento manteniendo su propio nombre y su propio email sigue siendo válido: el control solo rechaza el valor cuando otro alojamiento ya lo tiene.

Si dos peticiones simultáneas pasan la comprobación inicial y la segunda choca contra una restricción única de la base de datos (`UK_categories_name`, `UK_features_name`, `UK_policies_name`, `UK_lodgings_name`, `UK_lodgings_email`, `UK_users_email`), la violación se traduce a la misma respuesta `409 Conflict` y a la misma clave de mensaje localizado (`error.<resource>.duplicate_*` o `error.auth.duplicate_email` con `code: "duplicate_email"`) que el camino secuencial. El resto de las violaciones de integridad (`DataIntegrityViolationException` por claves foráneas, `NOT NULL` o restricciones `CHECK`) siguen respondiendo `400 Bad Request` con `error.data_integrity`.

Dos reglas de negocio siguen en 400 y solo cambiaron a mensajes localizados: eliminar una categoría que tiene alojamientos y puntuar un alojamiento sin una estadía finalizada.

## 401 y 403 de seguridad

El 401 indica que la petición no tiene una autenticación válida: falta el token de acceso, venció, es inválido o fue revocado, o el usuario está deshabilitado. El frontend intenta renovar la sesión solo ante un 401, nunca ante un 403.

| Situación | Estado |
| --- | --- |
| Petición sin autenticación válida a cualquier ruta protegida, con token CSRF válido si el método modifica datos | 401 |
| Petición sin autenticación válida a `/actuator/**` (salvo `/actuator/health/readiness`), que está cerrado para todos | 403 |
| Error que el servidor despacha a `/error` sin pasar por un controlador, como una URL que rechaza el firewall de Spring Security (`//` o `;` en la ruta) | 403 |
| Usuario autenticado sin el rol requerido (`@PreAuthorize`) | 403 |
| Petición que modifica datos (POST, PUT, PATCH, DELETE) sin token CSRF válido, aunque la petición no esté autenticada | 403, con un mensaje propio (`Tu token de seguridad falta o venció…`) |

`/error` conserva el 403 porque ese despacho interno corre sin el filtro JWT: todo usuario parece anónimo y un 401 cerraría en el navegador una sesión válida.

Los 401 que genera Spring Security no incluyen el encabezado `WWW-Authenticate` que pide RFC 9110, sección 15.5.2. La sesión viaja en cookies y no hay un esquema de autenticación HTTP registrado para ese caso.

La comprobación de CSRF corre antes que la autorización. Por eso un POST anónimo a `/api/reservations` sin token responde 403 y, con token válido, 401.

En las rutas protegidas por método (`@PreAuthorize`), la autorización de rol se declara únicamente en el método del controlador (sin duplicar reglas de rol por URL en `SecurityConfig`). Como Spring MVC resuelve y valida los argumentos del controlador (`@Valid @RequestBody`) antes de ejecutar el interceptor de `@PreAuthorize`, un usuario autenticado sin el rol requerido que envíe un cuerpo inválido recibe 400 en lugar de 403.

## 403 del modo demo

Con `APP_DEMO_ENABLED=true`, `DemoModeFilter` responde 403 a toda petición que modifique datos y no esté en su lista de permitidas. Usa el mismo formato `{error, status}`, sin `code`.

| Ruta | Clave | Mensaje en español |
| --- | --- | --- |
| `/api/auth/**` | `error.demo.disabled` | `Esta acción está desactivada en la demo.` |
| Cualquier otra | `error.demo.read_only` | `En la demo, el panel es de solo lectura.` |

Los cambios permitidos tienen un tope de 20 por minuto y por dirección: el siguiente responde 429 con `Retry-After`. Reservar más de 14 noches responde 400 con `error.demo.stay_too_long`.

Con el modo apagado, que es el valor por defecto, nada de esto interviene. La [guía de la demo](../../deploy/demo/README.md) detalla qué puede hacer cada cuenta.

## Cómo lo consume el frontend

`frontend/src/services/api.js`:

- Ante un 401 en una ruta que no es de arranque de sesión, renueva la sesión una vez y reintenta. No lee el cuerpo.
- Ante cualquier otra respuesta no exitosa, arma el mensaje con `fields` (si hay), luego `error` y, si falta, con `Error <status>`. Expone además `code` y `status` en el error lanzado.

## Dónde se documenta en OpenAPI

Todas las respuestas de error (`4xx`/`5xx`) con cuerpo en los controladores —incluidos todos los `409`— referencian el esquema `ApiError` (`dto/common/ApiError.java`), verificado contra `/v3/api-docs` en `OpenApiSecurityDocumentationIntegrationTest`. Las excepciones que devuelven estado sin cuerpo JSON son `POST /api/auth/welcome-email/resend` (`429`, responde solo con el header `Retry-After`) y los cuatro `GET /{id}` públicos cuando el recurso no existe (`GET /api/lodgings/{id}`, `GET /api/categories/{id}`, `GET /api/features/{id}` y `GET /api/policies/{id}`, que devuelven `404` mediante `ResponseEntity.notFound().build()` aunque su esquema OpenAPI declare `ApiError`). Esa clase solo documenta la forma; las respuestas no se construyen con ella.
