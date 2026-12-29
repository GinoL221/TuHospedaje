# Registro de cambios

Cambios posteriores a **v1.1.3**, la versión de la entrega final (2026-12-16). La historia anterior está en la [bitácora del proyecto](docs/markdown/bitacora-del-proyecto.md).

## Sin versión todavía

- Las rutas protegidas devuelven `401` sin sesión válida para que la aplicación renueve tokens vencidos en lugar de responder `403` ([#552]).
- Los avisos de disponibilidad y los mensajes de error conservan su aspecto al volver de otra página ([#551]).
- Todos los alojamientos de la demo tienen al menos dos reseñas, de tres huéspedes ficticios ([#548]).
- Las tarjetas de la demo cargan miniaturas WebP: las 38 portadas pasan de 12,4 MB a 2,1 MB ([#547]).

## 1.2.0 (2026-12-24)

### Demo pública

- Modo demo con cuentas compartidas, registro cerrado y panel de administración de solo lectura, y un [stack para publicarla](deploy/demo/README.md) con reinicio nocturno ([#545]).

### Para quien reserva

- **Inicio nuevo**, con una postal de Bariloche y resultados compactos. Al buscar se ven solo las coincidencias, y al volver de un alojamiento se recupera el resultado elegido ([#519], [#534], [#535]).
- **Precios en pesos argentinos** antes y durante la reserva, y búsqueda y fechas que se conservan al navegar ([#517], [#523]).
- **Calendario, búsqueda e ingreso más claros**, con la estadía elegida a la vista al iniciar sesión ([#522], [#536]).
- **Avatares, íconos y fotos de respaldo propios**, sin pedirlos a otros sitios ([#525]).

### Sesión y fallas de red

- Una falla pasajera al renovar la sesión ya no la cierra, y se puede reintentar sin perder el destino ([#527], [#528]).
- Los ingresos y cierres se ejecutan en el orden de los clics ([#529]).
- Si la sesión cambia en una pestaña, las demás ocultan lo privado y se recargan ([#532]).
- Si se pierde la respuesta al reservar, cancelar o ingresar, la aplicación comprueba qué pasó antes de ofrecer otro intento ([#531], [#540], [#541], [#542], [#543]).
- El tiempo máximo de espera también cubre la lectura de la respuesta ([#526]).
- El historial ya no se duplica cuando vencen varias solicitudes a la vez ([#530]).

El [README del frontend](frontend/README.md#sesión-y-resultados-inciertos) explica cómo funciona.

### Seguridad

- Tomcat 11.0.29 por CVE-2026-118028 ([#518]) y Spring Boot 4.0.10 por CVE-2026-59414 ([#533]).
- Dependencias del frontend con avisos de seguridad resueltos ([#521]).
- Las credenciales de prueba ya no quedan en los reportes de Playwright ([#524]).

### Datos de ejemplo

- Las 190 fotos de los 38 alojamientos vienen con el repositorio ([#503], [#504]).
- Tarifas y totales de las reservas de ejemplo actualizados ([#523], [#538]).

### Desarrollo

- Modo con API simulada para trabajar en la interfaz sin Docker ([#520]).
- CI más rápido y estable, con controles de imágenes en paralelo ([#501], [#509], [#510], [#511], [#512], [#513]).
- Búsqueda, detalle y encabezado separados en piezas más chicas ([#505], [#506], [#507]).
- Portfolio con recorrido, arquitectura y capturas actualizadas ([#508], [#539], [#543]).

[#501]: https://github.com/GinoL221/TuHospedaje/pull/501
[#503]: https://github.com/GinoL221/TuHospedaje/pull/503
[#504]: https://github.com/GinoL221/TuHospedaje/pull/504
[#505]: https://github.com/GinoL221/TuHospedaje/pull/505
[#506]: https://github.com/GinoL221/TuHospedaje/pull/506
[#507]: https://github.com/GinoL221/TuHospedaje/pull/507
[#508]: https://github.com/GinoL221/TuHospedaje/pull/508
[#509]: https://github.com/GinoL221/TuHospedaje/pull/509
[#510]: https://github.com/GinoL221/TuHospedaje/pull/510
[#511]: https://github.com/GinoL221/TuHospedaje/pull/511
[#512]: https://github.com/GinoL221/TuHospedaje/pull/512
[#513]: https://github.com/GinoL221/TuHospedaje/pull/513
[#517]: https://github.com/GinoL221/TuHospedaje/pull/517
[#518]: https://github.com/GinoL221/TuHospedaje/pull/518
[#519]: https://github.com/GinoL221/TuHospedaje/pull/519
[#520]: https://github.com/GinoL221/TuHospedaje/pull/520
[#521]: https://github.com/GinoL221/TuHospedaje/pull/521
[#522]: https://github.com/GinoL221/TuHospedaje/pull/522
[#523]: https://github.com/GinoL221/TuHospedaje/pull/523
[#524]: https://github.com/GinoL221/TuHospedaje/pull/524
[#525]: https://github.com/GinoL221/TuHospedaje/pull/525
[#526]: https://github.com/GinoL221/TuHospedaje/pull/526
[#527]: https://github.com/GinoL221/TuHospedaje/pull/527
[#528]: https://github.com/GinoL221/TuHospedaje/pull/528
[#529]: https://github.com/GinoL221/TuHospedaje/pull/529
[#530]: https://github.com/GinoL221/TuHospedaje/pull/530
[#531]: https://github.com/GinoL221/TuHospedaje/pull/531
[#532]: https://github.com/GinoL221/TuHospedaje/pull/532
[#533]: https://github.com/GinoL221/TuHospedaje/pull/533
[#534]: https://github.com/GinoL221/TuHospedaje/pull/534
[#535]: https://github.com/GinoL221/TuHospedaje/pull/535
[#536]: https://github.com/GinoL221/TuHospedaje/pull/536
[#538]: https://github.com/GinoL221/TuHospedaje/pull/538
[#539]: https://github.com/GinoL221/TuHospedaje/pull/539
[#540]: https://github.com/GinoL221/TuHospedaje/pull/540
[#541]: https://github.com/GinoL221/TuHospedaje/pull/541
[#542]: https://github.com/GinoL221/TuHospedaje/pull/542
[#543]: https://github.com/GinoL221/TuHospedaje/pull/543
[#545]: https://github.com/GinoL221/TuHospedaje/pull/545
[#547]: https://github.com/GinoL221/TuHospedaje/pull/547
[#548]: https://github.com/GinoL221/TuHospedaje/pull/548
[#551]: https://github.com/GinoL221/TuHospedaje/pull/551
[#552]: https://github.com/GinoL221/TuHospedaje/pull/552
