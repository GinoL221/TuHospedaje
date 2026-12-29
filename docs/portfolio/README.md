# TuHospedaje en ocho pantallas

[Probar la demo online](https://tuhospedaje.ginolencina.com.ar) · [Cómo levantarla en local](../../README.md#demo-local-inicio-rápido) · [Decisiones técnicas y presentación](presentacion.md)

Las capturas provienen de la aplicación conectada a MariaDB con los datos de desarrollo: cinco fotos por alojamiento y tarifas ilustrativas en pesos argentinos (ARS). Las fechas se calculan al cargar los datos y pueden diferir de las capturas.

## 1. Buscar alojamiento

![Buscador por ciudad, fechas y categorías](screenshots/home.jpg)

Al buscar Buenos Aires, la página muestra cuántos alojamientos coinciden con los filtros. Se puede compartir la URL de la búsqueda.

![Resultados para Buenos Aires y cantidad de coincidencias](screenshots/search.jpg)

## 2. Elegir fechas

En el detalle se pueden revisar fotos, servicios, políticas y precio por noche antes de iniciar sesión.

![Galería de fotos, descripción y precio por noche del Hotel Buenos Aires Centro](screenshots/detail.jpg)

El calendario de **Departamento Palermo Soho** permite comparar dos meses y seleccionar la entrada y la salida.

![Calendario de dos meses abierto en la sección de reserva](screenshots/calendar.jpg)

## 3. Consultar el historial y opinar

La cuenta de huésped tiene siete reservas. Para probar una reseña nueva, buscá **Departamento Palermo Soho** en **Mis reservas** y elegí **Ver alojamiento**. La estadía ya terminó y todavía no tiene una valoración de esa cuenta.

![Historial del huésped con las fechas y el total de cada reserva](screenshots/history.jpg)

En **Hotel Buenos Aires Centro** esa cuenta ya publicó su opinión. Es un ejemplo distinto del alojamiento que quedó pendiente de valorar.

![Puntuación y comentario de una estadía finalizada](screenshots/reviews.jpg)

## 4. Administrar el catálogo

La cuenta de administración accede desde escritorio a los totales del catálogo y a las reservas recientes. El panel está fuera del recorrido móvil del huésped. En la demo pública online el panel funciona en modo de solo lectura y los datos se restablecen cada noche.

![Panel de administración con métricas y actividad reciente](screenshots/admin.jpg)

## 5. Buscar desde el teléfono

En una pantalla de 390 píxeles el buscador ocupa todo el ancho, con la entrada y la salida en la misma fila, y la navegación se repliega en el menú.

<img src="screenshots/mobile.jpg" alt="Inicio móvil con buscador, foto y categorías" width="320">
