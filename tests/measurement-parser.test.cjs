const test = require('node:test');
const assert = require('node:assert/strict');

require('../src/modules/measurements/parser.js');
const parser = globalThis.LQDDMeasurementParser;

test('normaliza dimensiones decimales dictadas con palabras', () => {
  const text = parser.normalizeConstructionSpeech(
    'tabique de tres con cuarenta y cinco de largo por dos cincuenta y ocho'
  );
  assert.match(text, /3\.45 de largo por 2\.58/);
});

test('interpreta largo y alto de un tabique', () => {
  const result = parser.parseMeasurementSpeech(
    'voy a hacer un tabique de pladur de 4,50 de largo y 3,25 de alto'
  );
  assert.equal(result.workType, 'tabique');
  assert.equal(result.length, 4.5);
  assert.equal(result.width, 3.25);
  assert.equal(result.unit, 'm²');
});

test('interpreta dimensiones habladas sin etiquetas completas', () => {
  const result = parser.parseMeasurementSpeech(
    'voy a hacer un tabique de pladur de tres con cuarenta y cinco de largo por dos cincuenta y ocho'
  );
  assert.equal(result.length, 3.45);
  assert.equal(result.width, 2.58);
});


test('Alicatado de cocina: el tercer número multiplica los paños, incluso escrito sin espacios', () => {
  for (const phrase of [
    'Alicatado de cocina 2 x 2,5 x4',
    'Alicatado 2x2,5x4',
    'Alicatado 2 × 2,5 × 4',
    'Alicatado de cocina dos por dos con cinco por cuatro',
    'Alicatado 2 m de largo por 2,5 m de alto por 4',
    '4 paredes de 2 x 2,5',
    'Alicatado 2 x 2,5 x 4 paredes'
  ]) {
    const p = parser.parseMeasurementSpeech(phrase);
    assert.equal(p.length, 2, phrase);
    assert.equal(p.width, 2.5, phrase);
    assert.equal(p.quantity, 4, phrase);
    assert.equal(p.length * p.width * p.quantity, 20, phrase);
    assert.equal(p.unit, 'm²');
  }
});
test('Las dimensiones de volumen y las repeticiones no se confunden', () => {
  const pillar = parser.parseMeasurementSpeech('Pilar 0,3 x 0,3 x 3 x 4');
  assert.equal(pillar.unit, 'm³');
  assert.equal(pillar.height, 3);
  assert.equal(pillar.quantity, 4);
  const trench = parser.parseMeasurementSpeech('Zanja 6 por 0,5 por 0,6');
  assert.equal(trench.height, 0.6);
  assert.equal(trench.quantity, 1);
  for(const phrase of ['Solera 5 x 4 con 12 cm de espesor','Solera 5x4x12 cm de espesor']){
    const p=parser.parseMeasurementSpeech(phrase);
    assert.equal(p.unit,'m³');assert.equal(p.width,4);assert.equal(p.height,.12);assert.equal(p.quantity,1);
  }
});
test('No se ignoran cantidades inválidas o contradictorias ni se duplican repeticiones explícitas',()=>{
  for(const phrase of ['Alicatado 2 x 2,5 x 0','Alicatado 2 x 2,5 x 4 cantidad 3','Alicatado 2 x 2,5 x 4 m']){
    assert.equal(parser.parseMeasurementSpeech(phrase).quantity,0,phrase);
  }
  assert.equal(parser.parseMeasurementSpeech('Alicatado 2 x 2,5 x 4 cantidad 4').quantity,4);
  const wall=parser.parseMeasurementSpeech('tabique 2x2,5 con ladrillo 24x11x7');
  assert.equal(wall.quantity,1);assert.equal(wall.brick.lengthCm,24);
});

test('suma tramos dictados de rozas convirtiendo metros, centímetros y milímetros',()=>{
 for(const phrase of [
  'Rozas un metro con cincuenta más 50 centímetros más dos con ochenta y seis',
  'rosas 1 m 50 cm + 50 cm + 2,86',
  'Rodapié 1 metro con 50 centímetros más 500 milímetros más 2,86 metros',
  'Rozas 1,50 m + 50 cm + 2,86 m',
  'Rozas un metro con 500 milímetros más 0,50 más dos con ochenta y seis'
 ]){
  const p=parser.parseMeasurementSpeech(phrase);
  assert.equal(p.unit,'ml',phrase);assert.equal(p.length,4.86,phrase);assert.equal(p.width,0,phrase);assert.equal(p.quantity,1,phrase);
  assert.ok(p.calculation.includes('+'),phrase);
 }
});
test('distingue más y por, respeta prioridad, total por y paréntesis',()=>{
 for(const [phrase,total] of [
  ['Rozas 1,50 más 50 centímetros por 2',2.5],
  ['Rozas 1,50 por 2 más 50 centímetros',3.5],
  ['Rozas 2 por 1,50 m más 50 cm',3.5],
  ['Rozas (1,50 + 50 cm) por 2',4],
  ['Rozas 1,50 más 50 centímetros todo por 2',4],
  ['Rozas abre paréntesis uno con cincuenta más cincuenta centímetros cierra paréntesis por dos',4]
 ]){
  const p=parser.parseMeasurementSpeech(phrase);
  assert.equal(p.unit,'ml',phrase);assert.equal(p.length,total,phrase);
 }
 const p=parser.parseMeasurementSpeech('Tabique un metro con cincuenta más 50 centímetros más dos con ochenta y seis todo por dos con cincuenta');
 assert.equal(p.unit,'m²');assert.equal(p.length,4.86);assert.equal(p.width,2.5);assert.equal(p.length*p.width*p.quantity,12.15);
});
test('suma superficies y volúmenes como totales compuestos, sin inventar lados',()=>{
 for(const [phrase,total,unit] of [
  ['Suelo 2 x 3 más 4 x 5',26,'m²'],
  ['Alicatado 2 x 2,5 x 4 más 3 x 2',26,'m²'],
  ['Suelo 2 metros cuadrados más 3 m²',5,'m²'],
  ['Zanja 2 por 0,5 por 0,6 más 1 por 0,4 por 0,5',0.8,'m³']
 ]){
  const p=parser.parseMeasurementSpeech(phrase);assert.equal(p.directTotal,total,phrase);assert.equal(p.unit,unit,phrase);
  assert.equal(p.length,0);assert.equal(p.width,0);assert.equal(p.height,0);assert.equal(p.quantity,1);
 }
});
test('una suma incompleta o de unidades incompatibles nunca se guarda como medición parcial',()=>{
 for(const phrase of ['Rozas 1,50 más','Rozas 1,5 más por 2','Rozas 1,5 m por 2 m','Rozas 1 cosa 2 + 3','Suelo 2 + 3 x 4','Suelo 2 m² más 3 m','Rozas (1,5 + 2','Rozas 1,50 + 0','Rozas 1,50 + palabra 4']){
  const p=parser.parseMeasurementSpeech(phrase);assert.equal(p.quantity,0,phrase);assert.ok(p.calculationError,phrase);
 }
});

test('total o igual cierran una suma de metros lineales y admiten el nombre al final',()=>{
 for(const phrase of [
  'uno con cincuenta más dos con 50 más 3 más 0.50 más 1 más 0,48 electricidad casa',
  'uno con cincuenta más dos con 50 más 3 más 0.50 más 1 más 0,48 electricidad casa total',
  'uno con cincuenta más dos con 50 más 3 más 0.50 más 1 más 0,48 total electricidad cuarto, total',
  'Electricidad cuarto 1,50 + 2,50 + 3 + 0,50 + 1 + 0,48 igual',
  '1,50 + 2,50 + 3 + 0,50 + 1 + 0,48 =',
  '1,50 + 2,50 + 3 + 0,50 + 1 + 0,48 electricidad cuarto 2 total'
 ]){
  const p=parser.parseMeasurementSpeech(phrase);
  assert.equal(p.length,8.98,phrase);assert.equal(p.unit,'ml',phrase);assert.equal(p.quantity,1,phrase);
  assert.equal(p.width,0,phrase);assert.equal(p.height,0,phrase);
  assert.equal(p.calculation,'1,5 + 2,5 + 3 + 0,5 + 1 + 0,48',phrase);
 }
 const single=parser.parseMeasurementSpeech('Total fontanería 3,50 igual');
 assert.equal(single.unit,'ml');assert.equal(single.length,3.5);
 const units=parser.parseMeasurementSpeech('1,50 más 50 centímetros todo por 2,50 total');
 assert.equal(units.unit,'m²');assert.equal(units.length,2);assert.equal(units.width,2.5);
 const area=parser.parseMeasurementSpeech('2 por 3 más 4 por 5 total suelo casa');
 assert.equal(area.unit,'m²');assert.equal(area.directTotal,26);
});
test('el cierre no oculta operaciones incompletas ni cifras sobrantes',()=>{
 for(const phrase of ['1,5 más total','1+2 total por 3','1+2 igual 7','1+2 menos 3 total','1+2 electricidad casa 8 total','1+2 por total','1+2 total + 4','1 más 2 más electricidad casa total']){
  const p=parser.parseMeasurementSpeech(phrase);
  assert.equal(p.quantity,0,phrase);assert.ok(p.calculationError,phrase);
 }
});
