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
  assert.equal(result.height, 3.25);
  assert.equal(result.unit, 'm²');
});

test('interpreta dimensiones habladas sin etiquetas completas', () => {
  const result = parser.parseMeasurementSpeech(
    'voy a hacer un tabique de pladur de tres con cuarenta y cinco de largo por dos cincuenta y ocho'
  );
  assert.equal(result.length, 3.45);
  assert.equal(result.height, 2.58);
});
