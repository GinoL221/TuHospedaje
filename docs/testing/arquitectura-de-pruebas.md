# Qué prueba cada capa y cómo investigar un fallo

**Antes de tocar una aserción, identificá el primer paso que falló.** Si el backend no llegó a estar disponible, todavía no hay un resultado del escenario de navegador.

## Inventario local

Base `3bd61b9`. Contamos archivos versionados con `git ls-files`, no casos ni duración. Las señales se superponen.

| Capa | Evidencia | Qué conviene probar ahí |
|---|---|---|
| Java | 121 archivos `*Test.java`; 56 terminan en `IntegrationTest.java`, 69 contienen `@SpringBootTest` y 47 extienden `AbstractIntegrationTest` | Reglas de dominio con reloj controlado. Transacciones, consultas, concurrencia y contrato HTTP contra componentes reales cuando corresponda. El sufijo no identifica por sí solo la capa. |
| Frontend | 82 archivos `*.test.*`; 12 contienen `readFileSync` | Comportamiento observable, accesibilidad, validaciones y tratamiento de respuestas. Reservar las lecturas de código para requisitos realmente estáticos. |
| Playwright | 36 archivos `e2e/tests/*.spec.js`; 17 contienen `page.route(` | Navegación, teclado, geometría y recuperación. Una ruta interceptada verifica la UI contra esa respuesta, no la integración de esa ruta con Spring. |
| Herramientas | 2 archivos de pruebas de scripts E2E y 18 archivos `test_*.py` en el repo, 14 en `tools/tests` | Comandos de preparación, límites de espera, construcción y publicación. No mezclar con los casos del producto. |

## Qué pasó en CI

Muestra: 50 ejecuciones completas de `ci.yml` creadas entre el 16 y el 20 de diciembre de 2026 (UTC), de `49831042023` a `50683596358`, ambas incluidas. No representa la rama local. Para repetir la medición, consultar `actions/workflows/ci.yml/runs` con `status=completed`, filtrar por esos límites y leer `actions/runs/{id}/jobs?filter=all&per_page=100` para conservar los intentos. Agrupar por ID, `run_attempt` y paso fallido, no solo por SHA.

- **68 intentos**: 29 ejecuciones exitosas sin repetir, una con cinco intentos verdes para medir tiempos, 10 recuperadas tras algún fallo y 10 con resultado final fallido. De las 31 de PR fallaron 8 al cierre; de los 19 pushes, 2.
- Los 13 runs más recientes pasaron en el primer intento de Actions. Esto no descarta reintentos internos de Playwright ni prueba que la tasa futura sea cero.
- **33 jobs fallidos**. Una falla de preparación puede aparecer en cuatro perfiles a la vez. Las filas no cuentan defectos independientes.

| Paso fallido | Jobs |
|---|---:|
| Espera del backend | 13 |
| Registro de usuario E2E | 4 |
| Construcción de imagen backend | 5 |
| Escaneo de imagen y configuración de entrega | 1 + 1 |
| Ejecución de Playwright | 4 |
| Frontend con cobertura | 4 |
| Maven verify | 1 |

**24 de 33 fallaron fuera de los pasos de ejecución de las suites de aplicación**: 17 en preparación y 7 en entrega. Esto incluye controles automatizados de configuración. Los otros 9 tampoco son necesariamente defectos de producto. No hay evidencia para atribuir la frecuencia a la cantidad de pruebas ni a la cobertura.

### Qué dicen los logs

Para contrastar los casos, abrir [Actions](https://github.com/GinoL221/TuHospedaje/actions) por ID de ejecución o consultar `gh run view ID --attempt N --log-failed`. No contar comandos impresos por el runner como errores ejecutados.

| Señal | Evidencia y decisión |
|---|---|
| Backend no disponible | De los 13 jobs, tres muestran un POM padre no resuelto (runs 49835152230 y 49831042023), cuatro muestran `APPLICATION FAILED TO START` (50512107387). En los seis restantes el extracto confirma la espera agotada, no su causa. Mirar el primer error de arranque antes de alargar el timeout. |
| Preparación / entrega | Cuatro fallos de registro pertenecen al mismo run 50514531274. En 50511412113 difieren dos hashes y en 50518726857 falló el escaneo en el segundo intento. No inferir la causa del registro o del escaneo solo por el paso. |
| Descargas | Cuatro builds no pudieron descargar Maven, incluido 50559886761 en ambos intentos. En 50642823341 falló la resolución del POM (HTTP 429). Las mejoras #512 y #513 separaron instalación y caché del runtime. No desactivar el escaneo ni reintentar indiscriminadamente. |
| Frontend | Los cuatro fallos del paso de cobertura muestran `window is not defined` (jobs 155945543460, 155858465854, 155657339362 y 153554092303), no un umbral insuficiente. #509 aisló solicitudes pendientes de Admin. La firma común no demuestra que los cuatro tengan idéntica causa. |
| Reloj y fotos | 50645571199: 401 en vez de 429 al cruzar un minuto (#514, #516). 50647741122: la galería dependía de imágenes no disponibles (#515). En 50516461985 faltaba un elemento en dos navegadores; el síntoma no prueba que sea el mismo fallo. |

## Cómo elegir y mantener una prueba

1. **Contrato:** el controlador y sus pruebas de integración definen las respuestas. En búsqueda, contrastar `LodgingController.search` con el simulador usando los mismos casos: tamaño omitido, tamaño explícito, segunda página, entrada inválida y lista vacía. El tamaño 8 explícito de recomendaciones no es el predeterminado 9 de búsqueda. Un doble no debe generar también las expectativas que lo validan.
2. **Interfaz:** probar nombres accesibles, foco, URL y datos renderizados. Un doble de calendario que no transmite `id` puede romper una prueba de etiquetas aunque el navegador funcione. Las capturas no detectan por sí solas un nombre accesible incorrecto.
3. **Navegador:** para aislar un error, interceptar solo lo necesario. `home-double-calendar.spec.js` controla las respuestas para probar fechas y navegación; `home-retry-real-backend.spec.js` comprueba la recuperación con backend real. `mobile-shell.spec.js` necesita catálogo para probar imágenes rotas. No reemplazar estos recorridos reales por MSW.
4. **Tiempo y estado:** fijar el reloj solo en la prueba que lo necesita, comprobar bordes de ventana y usar días de calendario para estadías. Aislar datos mutables; no compartir resultados de pruebas anteriores como precondición implícita.
5. **Antes de consolidar:** comparar `reservationPathContract.test.jsx` con `BookingPage.test.jsx`, y `accountSharedAuditContract.test.jsx` con `favoriteService.test.js` y `Unauthorized.test.jsx`. Una coincidencia de tema no prueba redundancia: demostrar que la prueba de comportamiento falla ante el mismo defecto antes de retirar una aserción textual.

En notebook, usar [el modo simulado](../../frontend/README.md) para comprobar la UI sin Docker. Ejecutar primero el archivo afectado con Vitest y `--maxWorkers=1`; reservar el entorno real para integración. Mantener los cuatro perfiles, las tolerancias visuales, los umbrales y los controles de seguridad. Registrar por separado un rojo buscado durante el desarrollo, una regresión reproducible, un fallo de preparación y una intermitencia confirmada bajo condiciones equivalentes.
