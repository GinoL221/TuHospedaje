# Índice de documentación

Este archivo es un índice de navegación. No reemplaza las fuentes de autoridad, no redefine el alcance del producto y no convierte un informe histórico o una prueba puntual en evidencia actual.

## Cómo leer la documentación

Seguí este orden cuando necesites resolver una duda:

1. **Alcance académico y demostración:** [product.md](../product.md).
2. **Requisitos oficiales:** los PDFs originales de Digital House Sprint 1–4, suministrados fuera del repositorio. La reconciliación documentada está en [la matriz de trazabilidad](markdown/compliance/close-user-story-gaps-traceability.md).
3. **Identidad de marca:** [Manual de Identidad Visual v2.1](diseno/manual-identidad.md).
4. **Traducción técnica de diseño:** [DESIGN.md](../DESIGN.md), siempre subordinado al manual de identidad.
5. **Arquitectura y decisiones académicas:** [Definición del Proyecto](markdown/project-definition.md), verificando las secciones de estado actual.
6. **Implementación y evidencia:** código, tests, CI y documentos fechados, siempre ligados a una revisión, entorno y fecha concretos.

## Jerarquía de autoridad

| Prioridad | Fuente | Qué define | Qué no prueba por sí sola |
| ---: | --- | --- | --- |
| 1 | PDFs originales de Digital House Sprint 1–4 | User stories oficiales | El estado actual de la implementación |
| 2 | [product.md](../product.md) | Alcance académico, recorridos de demo y exclusiones | Requisitos externos no incluidos en el producto |
| 3 | [Manual de Identidad Visual v2.1](diseno/manual-identidad.md) | Marca, tipografía, color, activos, voz e identidad | Que una regla de marca esté implementada |
| 4 | [DESIGN.md](../DESIGN.md) | Traducción técnica, convenciones y estado de adopción | Cambiar una decisión normativa del manual |
| 5 | Código, configuración, tests y CI | Comportamiento observado para una revisión concreta | Estado de otra revisión, otro entorno o infraestructura externa |
| 6 | Informes, auditorías, matrices y planes fechados | Contexto y evidencia histórica | La verdad actual sin una verificación nueva |

## Documentación vigente y normativa

- [Alcance del producto y definición de terminado](../product.md)
- [Manual de identidad visual](diseno/manual-identidad.md) · [PDF](diseno/manual-identidad-visual.pdf) · [paleta de colores](diseno/Paleta_de_colores_TuHospedaje.pdf)
- [Sistema técnico de diseño](../DESIGN.md)
- [README del frontend](../frontend/README.md)
- [Definición del proyecto, arquitectura y ADRs](markdown/project-definition.md)
- [Arquitectura del backend — fuente única de verdad](markdown/backend-architecture.md)
- [Referencia de la API HTTP — 50 operaciones verificadas contra `/v3/api-docs`](markdown/api-reference.md)

La arquitectura del backend se documenta con referencias `path:line` al código actual; ese documento es la descripción autoritativa y los informes históricos enlazan a él en lugar de redefinirla. Para la auto-verificación offline de la política de Testcontainers, leé [offline-safetyunit.md](markdown/offline-safetyunit.md).

Estos documentos deben enlazar a su autoridad superior cuando traducen una decisión. No dupliques aquí sus reglas: usá el índice para encontrarlas.

## Cumplimiento académico y evidencia

- [Matriz de trazabilidad US #1–#35](markdown/compliance/close-user-story-gaps-traceability.md)
- [Guía de demo académica](markdown/sprint-4/academic-demo-guide.md)
- [Verificación manual del frontend](markdown/frontend-testing/frontend-testing-manual-verification.md)

La matriz conserva separados los requisitos oficiales y los incrementos posteriores, con sus fuentes y límites de evidencia. La cobertura de un job no demuestra automáticamente cada criterio de una user story.

## Auditorías, seguridad y operación

- [Reporte de hardening de seguridad del backend](markdown/backend-security-hardening/backend-security-hardening-report.md)
- [Contrato de errores de la API](markdown/api-error-contract.md)
- [Política de rollback de migraciones](markdown/migrations/migration-rollback-policy.md)
- [Migraciones Flyway](../backend/src/main/resources/db/migration/)
- [Runbook de MariaDB](../ops/mariadb/README.md)
- [Runbook de uploads](../ops/uploads/README.md)

Antes de usar un informe fechado para cambiar el producto, verificá la revisión, el entorno y la vigencia del dato. La existencia de una migración, un volumen o un informe no demuestra por sí sola un backup/restauración operativa, un rollback probado ni preparación para producción.

## Sprints y documentos históricos

Los reportes y planes de Sprint describen cortes históricos del proyecto. Usalos para reconstruir decisiones y contexto, no como sustituto de `product.md`, de los PDFs originales o de la evidencia de una revisión actual.

- [Sprint 1 — reporte](markdown/sprint-1/sprint-1-report.md) · [test plan](markdown/sprint-1/sprint-1-test-plan.md)
- [Sprint 2 — reporte](markdown/sprint-2/sprint-2-report.md) · [test plan](markdown/sprint-2/sprint-2-test-plan.md) · [modelo de datos](markdown/sprint-2/sprint-2-data-model.mmd) · [SVG](markdown/sprint-2/sprint-2-data-model.svg)
- [Sprint 3 — reporte](markdown/sprint-3/sprint-3-report.md) · [test plan](markdown/sprint-3/sprint-3-test-plan.md)
- [Sprint 4 — reporte](markdown/sprint-4/sprint-4-report.md) · [test plan](markdown/sprint-4/sprint-4-test-plan.md)

## Entregables publicados en el repositorio

- [Bitácora del proyecto](markdown/bitacora-del-proyecto.md) · [PDF](entregables/bitacora-del-proyecto.pdf): línea de tiempo desde el Sprint 1 hasta `v1.1.3`, con decisiones, exclusiones y límites
- [Definición del proyecto en PDF](entregables/project-definition.pdf)
- [Sprint 1 — reporte PDF](entregables/sprint-1-report.pdf) · [test plan PDF](entregables/sprint-1-test-plan.pdf)
- [Sprint 2 — reporte PDF](entregables/sprint-2-report.pdf) · [test plan PDF](entregables/sprint-2-test-plan.pdf)
- [Sprint 3 — reporte PDF](entregables/sprint-3-report.pdf) · [test plan PDF](entregables/sprint-3-test-plan.pdf)
- [Sprint 4 — reporte PDF](entregables/sprint-4-report.pdf) · [test plan PDF](entregables/sprint-4-test-plan.pdf)

Estos PDFs son artefactos de entrega y contexto. No sustituyen los PDFs originales de requisitos cuando se analiza la autoridad de una user story.

### Regenerar los PDFs

Los PDFs se generan desde los Markdown de `docs/markdown/` con una toolchain fijada (`md-to-pdf` 5.2.5, fuente Inter 5.3.0 y los tokens del Manual de Identidad v2.1). Desde la raíz del repositorio:

```bash
cd tools/docs-pdf
npm ci
npm run build
```

Hace falta Node 22.12 o superior y un Chromium: el script usa el de Playwright (`~/.cache/ms-playwright`) o el que indique `PUPPETEER_EXECUTABLE_PATH`. Cada tipo de documento (definición, informe de sprint, plan de pruebas y bitácora) tiene su propia portada, color y encabezado, definidos en `tools/docs-pdf/documents.json` y `brand.css`. El build reescribe `docs/entregables/SOURCES.sha256` con el SHA-256 de cada Markdown fuente y de los insumos del build (estilos, transformaciones, logo y lockfile). Las tablas muestran los estados (`✔ Pasa`, `No comprobado`) como etiquetas de color; esa conversión se hace solo al renderizar y no modifica los Markdown. Un test de `tools/tests` falla si un fuente cambió y el manifiesto no, así un PDF desactualizado no pasa inadvertido. Los bytes de un PDF no son idénticos entre corridas (llevan fecha de creación); la reproducibilidad es de la toolchain y de las fuentes.

## Cómo citar evidencia actual

Una afirmación sobre implementación debe indicar, como mínimo:

- revisión o commit exacto;
- entorno y fecha de observación;
- test, job, archivo o procedimiento que la respalda;
- límite de lo que la evidencia no demuestra.

No afirmes desde este índice que existe entrega de email en Mailtrap, publicación de JPEG canónicos, backup/restauración de producción, soporte de dark mode, ejecución de proveedores externos o CI verde más allá de la revisión citada. No contiene secretos ni requiere leer `.env` para navegar la documentación.
