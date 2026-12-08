const test = require('node:test');
const assert = require('node:assert/strict');

require('../src/modules/materials/engine.js');
const engine = globalThis.LQDDMaterialsEngine;

test('calcula el despiece de un tabique de Pladur con dos caras', () => {
  const items = engine.calculateMaterialBill({
    area: 5.45 * 2.78,
    waste: 5,
    system: 'drywall',
    mode: 'singleWall',
    wallLength: 5.45,
    wallHeight: 2.78,
    stud: 60,
    boardSides: 2,
    profile: '48',
    boardFormat: 'board250'
  });
  assert.ok(items);
  const boards = items.find(item => item.name === 'Placa de yeso laminado');
  const studs = items.find(item => item.name === 'Montantes metálicos 48 mm');
  const channels = items.find(item => item.name === 'Canales superior e inferior 48 mm');
  assert.equal(boards.calculated, 11);
  assert.ok(studs.calculated > 29 && studs.calculated < 30);
  assert.ok(channels.calculated > 11 && channels.calculated < 12);
});

test('no calcula sistemas de pared cuando se ha seleccionado suelo', () => {
  assert.equal(engine.calculateMaterialBill({
    area: 15.15, waste: 5, system: 'drywall', mode: 'floor'
  }), null);
});

test('rechaza superficies inválidas y mermas fuera de rango', () => {
  assert.equal(engine.calculateMaterialBill({area: 0, waste: 5, system: 'tile'}), null);
  assert.equal(engine.calculateMaterialBill({area: 10, waste: 31, system: 'tile'}), null);
});
