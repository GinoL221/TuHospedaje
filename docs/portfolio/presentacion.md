# Cómo presentar TuHospedaje

## Para el portfolio

TuHospedaje es una aplicación de reservas de alojamientos turísticos. El huésped busca por ciudad y fechas, compara opciones, consulta la disponibilidad y puede opinar después de la estadía. El administrador gestiona el catálogo y las reservas desde un panel de escritorio. Cuenta con una [demo pública online](https://tuhospedaje.ginolencina.com.ar) con ingreso en un clic (recorrido completo de huésped, panel de administración de solo lectura, registro cerrado y reinicio nocturno), además de una demo local con datos reproducibles y pruebas de los recorridos en navegador.

[Demo online](https://tuhospedaje.ginolencina.com.ar) · [Recorrido visual](README.md) · [Código y puesta en marcha](../../README.md) · [Referencia de la API](../markdown/api-reference.md)

## Para el CV

**TuHospedaje | Proyecto final de Digital House | Java, Spring Boot, React, MariaDB**

- Desarrollé una aplicación de búsqueda y reserva de alojamientos con disponibilidad por fechas, favoritos, reseñas y administración por roles.
- Preparé un entorno reproducible con Docker Compose y Flyway, y validé recorridos de usuario con pruebas de integración, Vitest y Playwright.

## Para una entrevista técnica

### ¿Qué pasa si dos huéspedes eligen las mismas fechas?

El calendario muestra la disponibilidad en el momento de la consulta. No bloquea el alojamiento. La decisión final corresponde al backend cuando procesa la reserva. Mostrá cómo se trata un conflicto y por qué la interfaz conserva la selección del huésped para que pueda elegir otras fechas.

**Dónde mirar:** [estado de disponibilidad](../../frontend/src/pages/ProductDetail/useBookingAvailability.js) y [pruebas de reservas](../../backend/src/test/java/com/tuhospedaje/reservation/).

### ¿Por qué no validar todo en el formulario?

El navegador da una respuesta inmediata, pero un cliente puede llamar directamente a la API. Por eso el registro valida nombre y apellido en ambas capas. En la búsqueda, las reglas que comparan dos campos pertenecen al servicio: por ejemplo, sin una fecha de salida no se puede evaluar una estadía. Un filtro inválido se rechaza antes de consultar el repositorio.

**Dónde mirar:** [registro](../../backend/src/main/java/com/tuhospedaje/dto/auth/RegisterRequest.java) y [pruebas del servicio de búsqueda](../../backend/src/test/java/com/tuhospedaje/lodging/LodgingQueryServiceSearchTest.java).

### ¿Cómo se prueba una reseña sin esperar al final de un viaje?

El sistema no permite crear reservas retroactivas desde la web. La demo resuelve ese problema con estadías terminadas en una base de desarrollo. Cada alojamiento tiene dos reseñas de ejemplo, y la cuenta de huésped tiene una estadía que cumple los requisitos para escribir otra. La regla de negocio es la misma que en el resto de los entornos.

**Dónde mirar:** [reglas de valoración](../../backend/src/main/java/com/tuhospedaje/service/impl/RatingServiceImpl.java) y [pruebas de migraciones](../../backend/src/test/java/com/tuhospedaje/DatabaseMigrationIntegrationTest.java).

### ¿Qué ocurre si el servidor de correo no responde?

La reserva y la tarea de notificación se guardan juntas. Otro proceso lógico envía los correos pendientes. La confirmación de la reserva no equivale a la entrega del mensaje: en la demo sin SMTP se puede mostrar la reserva, pero no prometer un correo en la bandeja de entrada.

**Dónde mirar:** [arquitectura del backend](../markdown/backend-architecture.md).
