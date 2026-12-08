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
- Lectura local de texto digital y OCR en PDF e imágenes, con extracción preliminar de etiquetas y cotas. No es todavía un modelo de IA multimodal ni reconoce de forma fiable la geometría, las estancias o la posición de puertas y ventanas. El editor geométrico permite dibujar y calibrar manualmente elementos sobre el plano.

## Límites importantes

Los proyectos, mediciones, materiales y presupuestos pueden sincronizarse con Supabase cuando el usuario inicia sesión. Los archivos PDF e imágenes de planos se guardan en IndexedDB del dispositivo y, en esta versión, no se sincronizan entre dispositivos ni tienen copia de seguridad en servidor. No debe confundirse el estado de sincronización de los datos del proyecto con la sincronización de los documentos. Las mediciones y rendimientos deben introducirse y revisarse por una persona competente; la aplicación no deduce cotas ni certifica cálculos de obra.
