# Arquitectura modular de LQDD OBRA AI

## Objetivo
Mantener una sola aplicación y separar el código por funciones para que cada apartado pueda desarrollarse, probarse y revisarse sin modificar los demás.

## Estado actual verificado
- La interfaz y la lógica principal están concentradas en index.html, app.js y styles.css.
- plan-editor.js ya es un archivo independiente.
- app.js todavía contiene lógica de proyectos, mediciones por voz/texto, cálculo de materiales, presupuestos, mano de obra, informes, análisis de planos y almacenamiento/sincronización.
- Crear carpetas por sí solo no completa la separación. La extracción real debe hacerse por etapas y con pruebas.

## Estructura objetivo

    src/
      core/             arranque, navegación y contratos
      shared/           utilidades puras y unidades
      modules/
        projects/       proyectos y selección de obra
        measurements/   dictado, interpretación y cálculos
        plans/           visor, análisis y editor geométrico
        calculators/     calculadoras de obra
        materials/       catálogo y rendimientos
        budget/          partidas y costes
        labour/          mano de obra por unidad
        reports/         informes y exportaciones
      services/
        storage/         persistencia local
        cloud/           sincronización Supabase
        files/           archivos, PDF y OCR
      styles/modules/    estilos por módulo
    tests/
      unit/
      integration/

## Reglas obligatorias
1. Un módulo solo puede modificar su propia carpeta y sus pruebas, salvo cambios de integración documentados.
2. Los módulos no manipulan el estado privado de otro módulo; usan contratos públicos.
3. Los cálculos deben ser funciones puras siempre que sea posible.
4. Cada extracción conserva el comportamiento actual y añade pruebas de regresión antes de retirar la implementación antigua.
5. No se cambia el flujo de publicación de producción durante la refactorización.
6. main se mantiene estable. El trabajo se hace en ramas y se integra tras revisar y comprobar los cambios.
7. No se borra código antiguo hasta verificar que el módulo nuevo lo sustituye y que la aplicación arranca correctamente.

## Orden recomendado
1. Completar y validar el flujo Mediciones → Materiales y el motor de despiece.
2. Extraer las reglas de medición y sus validaciones al módulo `measurements`.
3. Planos: mantener el editor actual aislado y separar análisis/visor.
4. Calculadoras independientes.
5. Materiales: completar catálogo, precios y despieces bajo una API pública.
6. Presupuestos y mano de obra.
7. Informes y proyectos.
8. Persistencia local, archivos y sincronización cloud.

## Flujo de trabajo por apartado
- Crear una rama específica, por ejemplo feature/mediciones o feature/planos-editor.
- Limitar el cambio al módulo elegido y sus contratos de integración.
- Ejecutar comprobaciones automáticas y pruebas del módulo.
- Revisar la aplicación integrada en un entorno de prueba.
- Solo después de validar, integrar en main y desplegar para probar en el móvil.

## Registro de extracción

| Módulo | Código independiente | Integración en la app | Estado |
|---|---|---|---|
| Mediciones | `src/modules/measurements/parser.js` | Cargado antes de `app.js` | Parcial; formulario, guardado y revisión siguen en `app.js` |
| Planos | `src/modules/plans/plan-editor.js` | Cargado como script independiente | Parcial; visor y análisis siguen en `app.js` |
| Materiales | `src/modules/materials/engine.js` | Cargado antes de `app.js`; adaptador en `app.js` | Parcial; catálogo, precios y UI siguen pendientes de extracción |
| Calculadoras | README de módulo | Sin lógica extraída todavía | Pendiente |
| Presupuestos | README de módulo | Sin lógica extraída todavía | Pendiente |
| Proyectos | README de módulo | Sin lógica extraída todavía | Pendiente |
| Servicios cloud/storage | README de servicios | Persistencia y sincronización siguen en `app.js` | Pendiente |

