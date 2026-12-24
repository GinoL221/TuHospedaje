# TuHospedaje — guía para agentes

TuHospedaje permite buscar alojamientos, consultar disponibilidad y reservar. El panel de administración está pensado para escritorio. Conservá el recorrido del huésped en móvil y escritorio. Para instalación, perfiles y servicios, usá el [README](README.md); no copies su configuración en este archivo.

## Antes de cambiar algo

- Revisá `git status -sb`, la rama activa y las instrucciones del directorio afectado. No descartes ni incluyas en tu cambio trabajo ajeno. Si te piden un diagnóstico, no implementes la solución sin autorización.
- Trabajá en una rama local, no sobre `main`. Separá los cambios por comportamiento, junto con sus pruebas y documentación. No publiques ramas, abras PR, fusiones ni despliegues sin autorización explícita.
- Seguí las convenciones del módulo. Escribí los textos de la interfaz en español rioplatense y los identificadores en inglés. Mostrá importes en ARS con `formatPesos`; tratá entrada y salida como fechas locales, sin conversiones de zona horaria.

## Elegí el entorno según lo que necesitás demostrar

| Tarea | Punto de partida | Límite |
| --- | --- | --- |
| Probar la interfaz anónima | En `frontend/`, `npm run dev:mock` (MSW, `http://127.0.0.1:15173`) | No requiere Docker. No demuestra autenticación, persistencia ni una reserva real. Nunca uses la API real como respaldo del mock. |
| Verificar integración | Seguí «Demo local: inicio rápido» del README. Para Vite fuera de Compose, usá `npm run dev` en `frontend/` con la API y CORS configurados. | No levantes dos frontends en el mismo puerto. No detengas servicios ajenos. |
| Cambiar datos o esquema | `backend/`: Java 17, Spring Boot, MariaDB y Flyway. Usá una base descartable. | `db/migration` es compartido; `db/dev` es exclusivo del seed optativo. No edites migraciones aplicadas: agregá una nueva y probá instalación y actualización. |

- Antes de arrancar una segunda demo, revisá los puertos, montajes y nombres efectivos de los volúmenes. `compose.dev-seed.yaml` y `compose.dev.yaml` fijan nombres: **cambiar solo el proyecto de Compose no aísla los datos**. No borres ni reinicialices volúmenes existentes sin permiso.
- No registres secretos, tokens, archivos `.env` ni datos personales en Git, capturas o informes. En pruebas aisladas, desactivá el envío real de correo.

## Verificá el comportamiento

Antes de instalar o actualizar dependencias, comprobá la configuración activa. No cambies políticas globales para resolver un problema local. Usá npm con el `package-lock.json` de cada paquete (`frontend/` y `e2e/`), no desde la raíz. Con las dependencias instaladas, ejecutá lo que corresponda al cambio:

| Directorio | Comandos |
| --- | --- |
| `frontend/` · React y Vite | `npm run lint`, `npm run format:check`, `npm run coverage -- --maxWorkers=1`, `npm run build` con `VITE_API_URL` configurada |
| `backend/` | `./mvnw -B verify` con Docker disponible para Testcontainers |
| `e2e/` · Playwright | Con el entorno del README preparado: `npm run test:local -- --project=chromium --workers=1`. Es una prueba parcial, no cubre Firefox ni los proyectos móviles. |

- Con memoria limitada, ejecutá agentes, suites y navegadores de a uno. No cambies la matriz de CI para resolver un límite local.
- Reproducí el fallo antes de corregirlo. Probá el resultado observable en la capa responsable, no la sintaxis del código. Consultá la [arquitectura de pruebas](docs/testing/arquitectura-de-pruebas.md). No bajes umbrales ni tolerancias para conseguir una ejecución verde.
- Para cambios visuales, seguí el [manual de identidad](docs/diseno/manual-identidad.md) y su traducción técnica en [DESIGN.md](DESIGN.md). Revisá móvil, tablet y escritorio, teclado, foco y desbordes. Compará las capturas antes de actualizar referencias y volvé a ejecutar sin regenerarlas.
- Al cerrar, indicá qué cambió, qué probaste, qué quedó sin verificar y si usaste datos simulados o la API real. No presentes una prueba interceptada como integración real.
