# LQDD OBRA AI

Plataforma inteligente de mediciones, planos y gestión de obras mediante inteligencia artificial.

## Primera versión

Esta primera entrega contiene una interfaz web adaptable a móviles, tablets y ordenadores, con:

- Panel de inicio.
- Navegación para planos, mediciones, materiales y presupuestos.
- Formulario para crear proyectos (guardado local en el dispositivo).
- Identidad visual LQDD con símbolo geométrico de lobo en trazos técnicos.

## Archivos

- `index.html`: estructura de la aplicación.
- `styles.css`: diseño adaptable.
- `app.js`: interacciones iniciales.
- `assets/lqdd-mark.svg`: símbolo vectorial.

## Estado

Prototipo inicial de interfaz. Todavía no incluye almacenamiento en la nube, lectura automática de planos, cálculos técnicos validados, cuentas de usuario ni conexión a un servicio de IA. Esas funciones se incorporarán por fases y deberán verificarse antes de utilizar mediciones en una obra.


## Módulos funcionales incorporados

- Proyectos locales con selección de obra y borrado de proyecto.
- Planos y documentos: carga de PDF, JPG y PNG, vista, descarga y borrado en IndexedDB.
- Mediciones manuales de m², m³, ml y unidades con fórmulas visibles y edición.
- Materiales vinculados a mediciones, consumo, merma y precio unitario definidos por el usuario.
- Presupuestos con partidas manuales o importadas desde mediciones y materiales.
- Informes imprimibles o guardables como PDF desde el navegador y exportación CSV.
- Asistente local de comprobación básica de datos. No es todavía un modelo de IA ni interpreta planos automáticamente.

## Límites importantes

Los datos se guardan en el navegador/dispositivo. No hay sincronización entre dispositivos ni copias de seguridad en servidor. Las mediciones y rendimientos deben introducirse y revisarse por una persona competente; la aplicación no deduce cotas ni certifica cálculos de obra.
