# Módulo de mediciones

Responsabilidad exclusiva:
- Entrada escrita y dictado por voz.
- Interpretación de todas las dimensiones expresadas en una frase, no solo una dimensión visible o un patrón fijo.
- Normalización de números dichos con palabras y decimales.
- Identificación del tipo de trabajo y magnitudes: largo, ancho, alto, espesor y repeticiones.
- Cálculos de superficie, longitud y volumen.
- Revisión, edición y guardado de mediciones.

Dependencias permitidas: contratos del core y utilidades compartidas. No debe depender del editor de planos, de materiales ni del presupuesto.

Regresión prioritaria: probar expresiones como «cinco por cuarenta y dos», «seis al azar», «tres con cuarenta y cinco de largo por dos cincuenta y ocho», «cinco con ochenta y cinco de largo y tres cuarenta y cinco de alto», además de varias mediciones en una sola frase.

Estado: el parser de voz/texto y números está en `parser.js` y tiene pruebas de regresión. El formulario, revisión, cálculo final, guardado y conexión con proyectos siguen en `app.js`; la extracción del módulo todavía es parcial.
