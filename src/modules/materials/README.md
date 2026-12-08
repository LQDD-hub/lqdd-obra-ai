# Módulo de materiales

Responsabilidad exclusiva: catálogo, rendimientos, mermas, despieces y estimación de cantidades de materiales a partir de mediciones confirmadas.

## Implementación independiente
- `engine.js`: motor de cálculo sin acceso al DOM ni a almacenamiento. Recibe una configuración normalizada y devuelve una lista de materiales con cantidad base, unidad, merma y cantidad calculada.
- La interfaz y el adaptador del formulario permanecen temporalmente en `app.js`; no deben copiarse a este motor.
- `data/material-yields-es.js` conserva el catálogo de referencia y precios orientativos mientras se prepara su migración.

## Contrato actual
`LQDDMaterialsEngine.calculateMaterialBill(input)`

Entradas principales: `area`, `waste`, `system`, `mode`, formato y parámetros específicos del sistema. Devuelve una lista de partidas o `null` cuando faltan datos o el modo de superficie no es válido.

## Reglas
- No reinterpretar el dictado ni modificar dimensiones originales.
- Consumir mediciones mediante un contrato estable.
- No guardar datos directamente ni acceder a Supabase/localStorage.
- Los precios son orientativos y deben identificarse como tales.

## Pruebas
- `tests/materials-engine.test.cjs`: despiece de tabique de Pladur, rechazo de superficie de suelo para sistemas de pared y validación de entradas.

Estado: motor de despiece extraído; catálogo, precios, guardado e interfaz todavía pendientes.
