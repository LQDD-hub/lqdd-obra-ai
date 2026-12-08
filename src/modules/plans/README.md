# Módulo de planos

Responsabilidad exclusiva:
- Carga y visualización de PDF e imágenes.
- Análisis del contenido del plano y extracción de cotas.
- Detección y revisión de puertas, ventanas, estancias y tabiques.
- Editor geométrico: puntos arrastrables, trazos, escala, cotas y exportación.
- Envío explícito de elementos revisados al módulo de mediciones.

El editor actual está en plan-editor.js. El visor y el análisis de archivos siguen parcialmente en app.js y deben extraerse sin duplicar ni alterar la lógica ya funcional.

El módulo de planos no debe calcular presupuestos ni cambiar las reglas de interpretación del dictado.
