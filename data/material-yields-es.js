/* LQDD OBRA AI · Catálogo inicial de rendimientos y precios orientativos España.
 * Valores de referencia propios, no tarifas comerciales ni datos copiados de CYPE.
 * Revisar fichas técnicas y precios locales antes de presupuestar.
 */
window.LQDD_MATERIAL_CATALOG_ES = {
  version: 1,
  updated: "2026-12-07",
  currency: "EUR",
  priceBasis: "Orientativo, suministro minorista España; sin transporte, descuentos, mano de obra, GG, BI ni IVA salvo indicación",
  sources: [
    {name:"CYPE Generador de Precios España",url:"https://generadordeprecios.info/obra_nueva/index.html",role:"Estructura de partidas, parámetros de obra y precios descompuestos; referencia metodológica, no se copian sus bases"},
    {name:"CYPE · Información detallada",url:"https://info.cype.com/es/producto/generador-de-precios-informacion-detallada/",role:"Explica variación geográfica, parámetros y carácter orientativo de los precios"},
    {name:"Placo · Manual del instalador 2026",url:"https://www.placo.es/documents/catalogos-manuales-y-guias/manual-del-instalador-2026.pdf",role:"Criterios de montaje y sistemas de placa de yeso laminado"}
  ],
  materials: {
    "ladrillo perforado 24x11x7": {unit:"ud",price:{min:0.22,typical:0.32,max:0.45},yield:{unit:"ud/m²",min:48,typical:52,max:56},waste:5,pack:"unidad",basis:"Módulo aproximado con junta; depende de formato real"},
    "ladrillo hueco doble 33x20x7": {unit:"ud",price:{min:0.28,typical:0.38,max:0.52},yield:{unit:"ud/m²",min:13,typical:14, max:16},waste:5,pack:"unidad",basis:"Módulo aproximado con junta"},
    "bloque hormigon 39x19x19": {unit:"ud",price:{min:1.10,typical:1.55,max:2.10},yield:{unit:"ud/m²",min:12,typical:12.5,max:13.5},waste:5,pack:"unidad",basis:"Módulo nominal aproximado"},
    "ladrillo hueco sencillo 24x11,5x4": {unit:"ud",price:{min:0.10,typical:0.15,max:0.22},yield:{unit:"ud/m²",min:68,typical:70,max:74},waste:5,pack:"unidad",basis:"Módulo aproximado con junta; verificar formato"},
    "ladrillo hueco sencillo 24x11,5x5": {unit:"ud",price:{min:0.12,typical:0.17,max:0.24},yield:{unit:"ud/m²",min:68,typical:70,max:74},waste:5,pack:"unidad",basis:"Módulo aproximado con junta; verificar formato"},
    "ladrillo hueco sencillo 24x11,5x7": {unit:"ud",price:{min:0.15,typical:0.21,max:0.29},yield:{unit:"ud/m²",min:68,typical:70,max:74},waste:5,pack:"unidad",basis:"Módulo aproximado con junta; verificar formato"},
    "ladrillo hueco doble 24x11,5x9": {unit:"ud",price:{min:0.20,typical:0.29,max:0.39},yield:{unit:"ud/m²",min:34,typical:36,max:40},waste:5,pack:"unidad",basis:"Módulo aproximado con junta"},
    "ladrillo perforado 24x11x9": {unit:"ud",price:{min:0.28,typical:0.38,max:0.52},yield:{unit:"ud/m²",min:34,typical:36,max:40},waste:5,pack:"unidad",basis:"Módulo aproximado con junta"},
    "placa yeso laminado hidrofuga 250x120 13mm": {unit:"ud",price:{min:15,typical:19,max:25},yield:{unit:"m²/ud",min:3,typical:3,max:3},waste:8,pack:"3 m²",basis:"Precio orientativo de placa hidrófuga"},
    "placa yeso laminado fuego 250x120 13mm": {unit:"ud",price:{min:14,typical:18,max:24},yield:{unit:"m²/ud",min:3,typical:3,max:3},waste:8,pack:"3 m²",basis:"Precio orientativo de placa resistente al fuego"},
    "placa yeso laminado 250x120 15mm": {unit:"ud",price:{min:12,typical:16,max:21},yield:{unit:"m²/ud",min:3,typical:3,max:3},waste:8,pack:"3 m²",basis:"Precio orientativo de placa de 15 mm"},
    "montante galvanizado 70mm": {unit:"ml",price:{min:1.35,typical:1.85,max:2.5},waste:5,pack:"barra comercial",basis:"Precio estimado por metro lineal"},
    "montante galvanizado 90mm": {unit:"ml",price:{min:1.6,typical:2.2,max:2.9},waste:5,pack:"barra comercial",basis:"Precio estimado por metro lineal"},
    "canal galvanizado 70mm": {unit:"ml",price:{min:1.05,typical:1.45,max:1.95},waste:5,pack:"barra comercial",basis:"Precio estimado por metro lineal"},
    "canal galvanizado 90mm": {unit:"ml",price:{min:1.25,typical:1.7,max:2.3},waste:5,pack:"barra comercial",basis:"Precio estimado por metro lineal"},
    "cemento saco 25 kg": {unit:"saco",price:{min:4.20,typical:5.30,max:6.80},waste:0,pack:"25 kg",basis:"Precio de referencia genérico"},
    "arena obra": {unit:"m³",price:{min:25,typical:34,max:48},waste:5,pack:"granel/saca",basis:"Muy sensible a transporte y formato de suministro"},
    "yeso enlucido saco 17 kg": {unit:"saco",price:{min:2.80,typical:3.80,max:5.20},yield:{unit:"kg/m²/cm",min:8,typical:8.5,max:10},waste:5,pack:"17 kg",basis:"Consumo según espesor y soporte; confirmar ficha"},
    "mortero enfoscado saco 25 kg": {unit:"saco",price:{min:3.50,typical:4.80,max:6.50},yield:{unit:"kg/m²/cm",min:16,typical:18,max:20},waste:7,pack:"25 kg",basis:"Rango orientativo; depende de granulometría y producto"},
    "adhesivo cementoso saco 25 kg": {unit:"saco",price:{min:7,typical:11,max:18},yield:{unit:"kg/m²",min:3,typical:4,max:6},waste:8,pack:"25 kg",basis:"Varía con llana, planeidad, formato y doble encolado"},
    "rejuntado": {unit:"kg",price:{min:1.8,typical:3.2,max:5.5},yield:{unit:"kg/m²",min:0.2,typical:0.5,max:1.2},waste:5,pack:"1-5 kg",basis:"Depende de formato, ancho y profundidad de junta"},
    "placa yeso laminado 250x120 13mm": {unit:"ud",price:{min:10,typical:13,max:17},yield:{unit:"m²/ud",min:3,typical:3,max:3},waste:8,pack:"3 m²",basis:"Placa estándar; no incluye perfilería"},
    "montante galvanizado 48mm": {unit:"ml",price:{min:1.1,typical:1.55,max:2.1},waste:5,pack:"barra comercial",basis:"Precio por metro lineal estimado"},
    "canal galvanizado 48mm": {unit:"ml",price:{min:0.85,typical:1.2,max:1.7},waste:5,pack:"barra comercial",basis:"Precio por metro lineal estimado"},
    "pasta juntas": {unit:"kg",price:{min:1.1,typical:1.65,max:2.4},yield:{unit:"kg/m²",min:0.25,typical:0.35,max:0.5},waste:5,pack:"saco/cubo",basis:"Depende del sistema y número de capas"},
    "cinta juntas": {unit:"ml",price:{min:0.06,typical:0.10,max:0.16},yield:{unit:"ml/m²",min:0.7,typical:0.8,max:1.1},waste:5,pack:"rollo",basis:"Estimación para juntas estándar"},
    "tornillo placa": {unit:"ud",price:{min:0.012,typical:0.02,max:0.03},yield:{unit:"ud/m²",min:18,typical:20,max:25},waste:5,pack:"caja",basis:"Modulación y número de placas modifican el consumo"},
    "hormigon preparado": {unit:"m³",price:{min:95,typical:115,max:145},yield:{unit:"m³/m³",min:1,typical:1,max:1},waste:5,pack:"m³",basis:"Sin bombeo; resistencia, planta y transporte cambian el precio"}
  },
  systems: {
    masonry:{label:"Fábrica de ladrillo/bloque",waste:5,notes:"La cantidad de piezas depende del formato y de la junta. Mortero calculado por volumen geométrico aproximado; ajustar a aparejo y espesor real."},
    drywall:{label:"Tabique de placa de yeso laminado",waste:8,notes:"El despiece depende de altura, modulación, número de placas por cara, tipo de placa, huecos y refuerzos. Aislamiento opcional."},
    gypsum:{label:"Enlucido de yeso",waste:5,notes:"Consumo variable por espesor medio, planeidad y absorción del soporte."},
    render:{label:"Enfoscado/revoco",waste:7,notes:"Consumo según espesor real, tipo de mortero y rugosidad del soporte."},
    tile:{label:"Alicatado/solado",waste:8,notes:"Adhesivo según formato, llana, soporte y doble encolado; rejuntado según baldosa y junta."},
    concrete:{label:"Hormigón",waste:5,notes:"Dosificación de hormigón in situ no sustituye un diseño de mezcla ni un suministro certificado."}
  },
  disclaimer:"Estimaciones de planificación. Los precios son bandas orientativas, no cotizaciones en tiempo real. Confirmar precio, formato, rendimiento, compatibilidad y ficha técnica con el proveedor/fabricante."
};
