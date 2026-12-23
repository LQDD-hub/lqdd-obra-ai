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
