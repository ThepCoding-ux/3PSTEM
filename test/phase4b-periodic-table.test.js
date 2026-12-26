'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('Test 4B-2: Periodic Table 118-element dataset completeness & electron shell integrity', () => {
  const { ELEMENTS } = require(path.join(ROOT, 'sandbox/tools/periodic-table-data.js'));
  assert.equal(ELEMENTS.length, 118, 'dataset must include all 118 IUPAC elements');

  const seenZ = new Set();
  const seenSym = new Set();
  const validBlocks = new Set(['s', 'p', 'd', 'f']);

  for (let i = 0; i < ELEMENTS.length; i++) {
    const el = ELEMENTS[i];
    const expectedZ = i + 1;
    assert.equal(el.z, expectedZ, `element index ${i} must have Z=${expectedZ}`);
    assert.ok(!seenZ.has(el.z), `duplicate Z=${el.z}`);
    assert.ok(!seenSym.has(el.symbol), `duplicate symbol ${el.symbol}`);
    seenZ.add(el.z);
    seenSym.add(el.symbol);

    assert.ok(typeof el.symbol === 'string' && el.symbol.length >= 1 && el.symbol.length <= 2);
    assert.ok(typeof el.name_th === 'string' && el.name_th.length > 0, `Z=${el.z} missing name_th`);
    assert.ok(typeof el.name_en === 'string' && el.name_en.length > 0, `Z=${el.z} missing name_en`);
    assert.ok(Number.isFinite(el.mass) && el.mass > 0, `Z=${el.z} invalid mass`);
    assert.ok(el.period >= 1 && el.period <= 7, `Z=${el.z} invalid period`);
    assert.ok(el.gridRow >= 1 && el.gridRow <= 10, `Z=${el.z} invalid gridRow`);
    assert.ok(el.gridCol >= 1 && el.gridCol <= 18, `Z=${el.z} invalid gridCol`);
    assert.ok(validBlocks.has(el.block), `Z=${el.z} invalid block ${el.block}`);
    assert.ok(typeof el.category === 'string' && el.category.length > 0, `Z=${el.z} missing category`);
    assert.ok(typeof el.config === 'string' && el.config.length > 0, `Z=${el.z} missing config`);
    assert.ok(Array.isArray(el.shells) && el.shells.length >= 1, `Z=${el.z} missing shells`);
    const sumShells = el.shells.reduce((a, b) => a + b, 0);
    assert.equal(sumShells, el.z, `Z=${el.z} (${el.symbol}) shells sum ${sumShells} !== ${el.z}`);
    assert.ok(Number.isInteger(el.valence) && el.valence >= 1, `Z=${el.z} invalid valence`);
    assert.ok(el.outer_orbital && el.outer_orbital.n >= 1 && ['s', 'p', 'd', 'f'].includes(el.outer_orbital.l), `Z=${el.z} invalid outer_orbital`);
    assert.ok(Array.isArray(el.oxidation_states) && el.oxidation_states.length >= 1, `Z=${el.z} missing oxidation_states`);
    assert.ok(typeof el.crystal === 'string' && el.crystal.length > 0, `Z=${el.z} missing crystal`);
    assert.ok(typeof el.isotopes === 'string' && el.isotopes.length > 0, `Z=${el.z} missing isotopes`);
    assert.ok(typeof el.uses_th === 'string' && el.uses_th.length > 0, `Z=${el.z} missing uses_th`);
  }
  assert.equal(ELEMENTS[0].symbol, 'H');
  assert.equal(ELEMENTS[117].symbol, 'Og');
});

test('Test 4B-2: Temperature phase calculator, Heatmap switcher, filter, 3D specs & Quiz logic', () => {
  const { ELEMENTS } = require(path.join(ROOT, 'sandbox/tools/periodic-table-data.js'));
  const logic = require(path.join(ROOT, 'sandbox/tools/periodic-table-logic.js'));

  const bySym = sym => ELEMENTS.find(e => e.symbol === sym);

  // Temperature phases
  assert.equal(logic.getPhaseAtTemperature(bySym('H'), 298), 'gas');
  assert.equal(logic.getPhaseAtTemperature(bySym('He'), 298), 'gas');
  assert.equal(logic.getPhaseAtTemperature(bySym('Hg'), 298), 'liquid');
  assert.equal(logic.getPhaseAtTemperature(bySym('Br'), 298), 'liquid');
  assert.equal(logic.getPhaseAtTemperature(bySym('Fe'), 298), 'solid');
  assert.equal(logic.getPhaseAtTemperature(bySym('Fe'), 0), 'solid');
  assert.equal(logic.getPhaseAtTemperature(bySym('N'), 0), 'solid');
  assert.equal(logic.getPhaseAtTemperature(bySym('Fe'), 6000), 'gas');
  assert.equal(logic.getPhaseAtTemperature(bySym('W'), 6000), 'gas');
  assert.equal(logic.getPhaseAtTemperature(bySym('C'), 4200), 'gas');
  assert.equal(logic.getPhaseAtTemperature(bySym('Og'), 298), 'unknown');

  // Heatmap modes in both themes
  for (const mode of ['category', 'radius_pm', 'ie1_kj', 'en_pauling', 'melt_k', 'boil_k']) {
    const scale = logic.computeHeatmapScale(ELEMENTS, mode);
    if (mode !== 'category') {
      assert.ok(Number.isFinite(scale.min) && Number.isFinite(scale.max) && scale.max > scale.min, `${mode} scale invalid`);
    }
    const darkColor = logic.getElementHeatColor(bySym('Fe'), mode, 'dark', scale);
    const creamColor = logic.getElementHeatColor(bySym('Fe'), mode, 'cream', scale);
    assert.ok(darkColor && darkColor.bg, `${mode} dark color missing`);
    assert.ok(creamColor && creamColor.bg, `${mode} cream color missing`);
  }

  // Filter
  assert.equal(logic.filterElements(ELEMENTS, { query: 'ทองคำ' }).some(e => e.symbol === 'Au'), true);
  assert.equal(logic.filterElements(ELEMENTS, { query: 'Carbon' })[0].symbol, 'C');
  assert.equal(logic.filterElements(ELEMENTS, { query: '26' }).some(e => e.symbol === 'Fe'), true);
  assert.ok(logic.filterElements(ELEMENTS, { block: 'f' }).length >= 28);
  assert.ok(logic.filterElements(ELEMENTS, { category: 'noble_gas' }).length === 7);

  // Crystal lattice specs
  for (const type of ['BCC', 'FCC', 'HCP', 'Diamond', 'SC', 'Tetragonal', 'Orthorhombic', 'Monoclinic', 'Rhombohedral', 'Hexagonal', 'Unknown']) {
    const spec = logic.getCrystalLatticeSpec(type);
    assert.ok(spec && Array.isArray(spec.atoms) && Array.isArray(spec.edges), `crystal spec missing for ${type}`);
    if (type !== 'Unknown') assert.ok(spec.atoms.length >= 1, `${type} must have atoms`);
  }

  // Orbital visual specs
  for (const sub of ['s', 'p', 'd', 'f']) {
    const spec = logic.getOrbitalVisualSpec({ n: 4, l: sub, subshell: '4' + sub });
    assert.equal(spec.l, sub);
    assert.ok(Array.isArray(spec.lobes) && spec.lobes.length >= 1, `orbital ${sub} must define lobes`);
  }

  // Active Learning Quiz (3 modes + Accuracy / Streak / Best Streak)
  for (const mode of ['property_guess', 'electron_config', 'trend_compare']) {
    const quiz = logic.createPeriodicQuiz(ELEMENTS, { mode, seed: 42 });
    const q1 = quiz.nextQuestion();
    assert.ok(q1 && q1.prompt && Array.isArray(q1.options) && q1.options.length >= 2);
    const r1 = quiz.submitAnswer(q1.answerId);
    assert.equal(r1.isCorrect, true);
    assert.equal(r1.stats.correct, 1);
    assert.equal(r1.stats.streak, 1);
    assert.equal(r1.stats.bestStreak, 1);
    assert.equal(r1.stats.accuracy, 100);

    const q2 = quiz.nextQuestion();
    const wrong = q2.options.find(o => o.id !== q2.answerId).id;
    const r2 = quiz.submitAnswer(wrong);
    assert.equal(r2.isCorrect, false);
    assert.equal(r2.stats.correct, 1);
    assert.equal(r2.stats.answered, 2);
    assert.equal(r2.stats.streak, 0);
    assert.equal(r2.stats.bestStreak, 1);
    assert.equal(r2.stats.accuracy, 50);
  }

  // Guardrail (a): GPU disposal on switch + scroll container for 18-column grid
  const appSrc = fs.readFileSync(path.join(ROOT, 'sandbox/tools/periodic-table-app.js'), 'utf8');
  assert.match(appSrc, /disposeObject3D/, 'periodic-table-app.js must dispose old 3D group when switching elements/views');
  assert.match(appSrc, /pt-grid-scroll|overflow-x:\s*auto/i, 'periodic-table-app.js must wrap 18-col grid in scroll container');
});
