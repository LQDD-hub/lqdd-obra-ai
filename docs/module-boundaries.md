# Separación de departamentos — fases 1–3 (v230–v232)

La aplicación conserva el mismo HTML, los formatos de almacenamiento, la autenticación y las conexiones existentes. No se requiere migración de datos.

| Departamento | Módulo |
| --- | --- |
| Proyectos / estancias | `src/modules/projects/zones.js` |
| Planos → mediciones | `src/modules/measurements/geometry.js` y los módulos de planos existentes |
| Mediciones por voz | `src/modules/measurements/parser.js` (existente) |
| Materiales y calculadora | `src/modules/materials/calculator.js`, `quantities.js`, `installations.js` |
| Mano de obra | `src/modules/labour/costs.js` |
| Presupuesto | `src/modules/budget/totals.js` |
| Control económico y cobros | `src/modules/control/costs.js` |
| Valores y redondeos compartidos | `src/shared/values.js` |

Las funciones de cada dominio se exportan mediante un objeto LQDD con nombre explícito. Los modelos reciben datos de proyecto en sus argumentos. La calculadora completa recibe sus dependencias del controlador; el proyecto activo se lee y escribe a través de un acceso explícito. La aplicación principal mantiene las pantallas aún no extraídas, rutas, autenticación, persistencia y coordinación. Así se preservan las conexiones entre departamentos.

## Fase 2: controladores (v231)

- `src/modules/labour/controller.js`: pantalla, formularios, edición y vínculo de mano de obra con presupuesto.
- `src/modules/budget/controller.js`: pantalla, documento profesional, acciones y edición del presupuesto.
- `src/modules/control/controller.js`: pantalla, costes, diario, cobros y acciones de control.

Cada controlador recibe sus dependencias y acceso al estado de forma explícita. Los modelos y formatos de persistencia no cambian. Las pruebas comparan cálculos, HTML generado y vínculo de mano de obra con la versión anterior.

## Fase 3: Planos y Mediciones (v232)

- `src/modules/measurements/controller.js`: pantalla, dictado, revisión, edición, borrado y actualización de vínculos a otros departamentos.
- `src/modules/plans/controller.js`: pantalla, visor, análisis de documentos, OCR, subida y revisión de estancias y huecos.

El editor de geometría, los importadores DXF/PDF, la vista 3D y las funciones de almacenamiento privado conservan sus propios módulos o servicios existentes. Se mantienen los puentes públicos y las comprobaciones de cuenta/proyecto. Las pruebas incluyen medición neta con huecos, actualización de vínculos y clasificación de texto de plano, sin ejecutar OCR real.

## Normas para siguientes fases

- Separar pantallas y controladores de uno en uno, conservando las claves de datos y el comportamiento actual.
- No introducir llamadas de red, DOM ni almacenamiento en los módulos de reglas de negocio.
- Compartir las funciones de cantidades, redondeo, estancias y vínculos; no duplicar fórmulas.
- Versionar juntos los scripts de `index.html` y las entradas de caché de `sw.js`.
- Verificar la regresión antes de integrar: `node tests/module-boundaries.cjs`. Es una prueba con datos ficticios y DOM simulado; no sustituye a la prueba real en móvil. Para comparar con la versión anterior: `node tests/module-boundaries.cjs /ruta/app-anterior.js /ruta/index-anterior.html`.

### Tarifas orientativas de mano de obra (v238)
Tarifas de venta editables, sin materiales ni IVA; no constituyen una media estadística oficial ni una oferta vinculante. Se distinguen del coste interno del personal por jornada. Referencias de contraste (25/12/2026):
- https://subcontrata.online/guias/precio-m2-alicatado — rangos de colocación cerámica y porcelánica, picado, enfoscado y remates; revisar formato y preparación.
- https://www.preoc.es/base_de_precios/U01FS/SOLADOS — referencia de partidas de mano de obra de solado.
- https://vistobra.com/es/precios/pladur/andalucia — referencia orientativa regional de trabajos de yeso laminado.
- https://www.cronoshare.com/cuanto-cuesta/reformar-bano/malaga — contrastes locales previos de tarifas de reforma.
Las especialidades de instalaciones mantienen el catálogo de ejecución existente, basado en estimaciones de tiempo. El resto de partidas son valores iniciales de trabajo, no promedios comprobados individualmente. Se deja el precio sin rellenar si la unidad elegida no coincide con la unidad de tarifa.
