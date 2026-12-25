# Separación de departamentos — fase 1 (v230)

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

Las funciones de cada dominio se exportan mediante un objeto LQDD con nombre explícito. Los modelos reciben datos de proyecto en sus argumentos. La calculadora completa recibe sus dependencias del controlador; el proyecto activo se lee y escribe a través de un acceso explícito. La aplicación principal mantiene de momento las pantallas, rutas, autenticación, persistencia y coordinación. Así se preservan las conexiones entre departamentos.

## Normas para siguientes fases

- Separar pantallas y controladores de uno en uno, conservando las claves de datos y el comportamiento actual.
- No introducir llamadas de red, DOM ni almacenamiento en los módulos de reglas de negocio.
- Compartir las funciones de cantidades, redondeo, estancias y vínculos; no duplicar fórmulas.
- Versionar juntos los scripts de `index.html` y las entradas de caché de `sw.js`.
- Verificar la regresión antes de integrar: `node tests/module-boundaries.cjs`. Es una prueba con datos ficticios y DOM simulado; no sustituye a la prueba real en móvil. Para comparar con la versión anterior: `node tests/module-boundaries.cjs /ruta/app-anterior.js`.
