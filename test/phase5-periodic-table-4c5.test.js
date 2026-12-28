'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const EMOJI_RX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
const CDN_RX = /(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|esm\.sh|skypack\.dev|threejs\.org|fonts\.googleapis\.com)/i;

test('Test 5-1 (3PSTEM): Periodic Table 4C.5 Oxidation States completeness for all 118 elements', () => {
  const { ELEMENTS } = require(path.join(ROOT, 'sandbox/tools/periodic-table-data.js'));
  const logic = require(path.join(ROOT, 'sandbox/tools/periodic-table-logic.js'));

  assert.equal(ELEMENTS.length, 118, 'must cover all 118 IUPAC elements');
  assert.equal(typeof logic.formatOxidationState, 'function', 'logic.formatOxidationState required');
  assert.equal(typeof logic.getOxidationDisplay, 'function', 'logic.getOxidationDisplay required');

  for (const el of ELEMENTS) {
    assert.ok(Array.isArray(el.oxidation_states) && el.oxidation_states.length >= 1, `Z=${el.z} missing oxidation_states`);
    assert.ok(Array.isArray(el.common_oxidation_states) && el.common_oxidation_states.length >= 1, `Z=${el.z} (${el.symbol}) missing common_oxidation_states`);
    const allSet = new Set(el.oxidation_states);
    for (const c of el.common_oxidation_states) {
      assert.ok(Number.isInteger(c), `Z=${el.z} common oxidation state must be integer`);
      assert.ok(allSet.has(c), `Z=${el.z} (${el.symbol}) common state ${c} must exist in oxidation_states`);
    }
    const disp = logic.getOxidationDisplay(el);
    assert.ok(Array.isArray(disp.entries) && disp.entries.length === el.oxidation_states.length);
    assert.ok(disp.entries.some(e => e.isCommon === true), `Z=${el.z} must highlight at least one common oxidation state`);
  }

  const bySym = s => ELEMENTS.find(e => e.symbol === s);
  assert.equal(logic.formatOxidationState(3), '+3');
  assert.equal(logic.formatOxidationState(-2), '-2');
  assert.equal(logic.formatOxidationState(0), '0');

  assert.deepEqual([...bySym('Fe').common_oxidation_states], [2, 3]);
  assert.ok(bySym('Fe').oxidation_states.includes(6), 'Fe should include minor +6 state');
  assert.deepEqual([...bySym('C').common_oxidation_states], [-4, 4]);
  assert.deepEqual([...bySym('Cr').common_oxidation_states], [2, 3, 6]);
  assert.deepEqual([...bySym('Mn').common_oxidation_states], [2, 4, 7]);
  assert.deepEqual([...bySym('He').common_oxidation_states], [0]);
});

test('Test 5-1 (3PSTEM): Spin Orbital Box Diagram (1s..7p, 4f, 5f) obeys Aufbau, Pauli, Hund & real exceptions', () => {
  const { ELEMENTS } = require(path.join(ROOT, 'sandbox/tools/periodic-table-data.js'));
  const logic = require(path.join(ROOT, 'sandbox/tools/periodic-table-logic.js'));

  assert.equal(typeof logic.computeSpinOrbitalDiagram, 'function', 'logic.computeSpinOrbitalDiagram required');
  assert.equal(typeof logic.expandElectronConfig, 'function', 'logic.expandElectronConfig required');

  const VALID_SUBSHELLS = new Set([
    '1s', '2s', '2p', '3s', '3p', '4s', '3d', '4p', '5s', '4d', '5p',
    '6s', '4f', '5d', '6p', '7s', '5f', '6d', '7p'
  ]);
  const CAP_BY_L = { 0: 2, 1: 6, 2: 10, 3: 14 };

  for (const el of ELEMENTS) {
    const diag = logic.computeSpinOrbitalDiagram(el);
    assert.equal(diag.totalElectrons, el.z, `Z=${el.z} (${el.symbol}) totalElectrons ${diag.totalElectrons} !== ${el.z}`);
    assert.ok(Array.isArray(diag.subshells) && diag.subshells.length >= 1);

    let counted = 0;
    let unpaired = 0;
    for (const sub of diag.subshells) {
      assert.ok(VALID_SUBSHELLS.has(sub.subshell), `unexpected subshell ${sub.subshell} in ${el.symbol}`);
      assert.equal(sub.boxes.length, CAP_BY_L[sub.l] / 2, `${sub.subshell} box count mismatch`);
      let hasEmpty = false;
      let hasPaired = false;
      let subCount = 0;
      for (const box of sub.boxes) {
        assert.ok(Number.isInteger(box.m) && box.m >= -sub.l && box.m <= sub.l);
        assert.ok(box.spins.length <= 2, `Pauli violation in ${el.symbol} ${sub.subshell}`);
        if (box.spins.length === 2) {
          assert.deepEqual(box.spins, ['up', 'down'], `Pauli opposite-spin violation in ${el.symbol} ${sub.subshell}`);
          hasPaired = true;
        } else if (box.spins.length === 1) {
          assert.equal(box.spins[0], 'up', `Single spin must be 'up' in ${el.symbol} ${sub.subshell}`);
          unpaired += 1;
        } else {
          hasEmpty = true;
        }
        subCount += box.spins.length;
      }
      assert.equal(subCount, sub.count, `${el.symbol} ${sub.subshell} box sum !== count`);
      assert.ok(!(hasPaired && hasEmpty), `Hund's rule violation in ${el.symbol} ${sub.subshell}`);
      counted += subCount;
    }
    assert.equal(counted, el.z, `${el.symbol} summed box spins !== Z`);
    assert.equal(diag.unpairedCount, unpaired, `${el.symbol} unpairedCount mismatch`);
    assert.equal(diag.magneticType, unpaired > 0 ? 'paramagnetic' : 'diamagnetic');
    assert.ok(diag.lastElectron && Number.isInteger(diag.lastElectron.n) && Number.isInteger(diag.lastElectron.l));
    assert.ok(Number.isInteger(diag.lastElectron.m) && Math.abs(diag.lastElectron.m) <= diag.lastElectron.l);
    assert.ok(diag.lastElectron.s === 0.5 || diag.lastElectron.s === -0.5);
  }

  // Real experimental Aufbau exceptions
  const bySym = s => ELEMENTS.find(e => e.symbol === s);
  const subMap = diag => Object.fromEntries(diag.subshells.map(s => [s.subshell, s.count]));

  const cr = logic.computeSpinOrbitalDiagram(bySym('Cr'));
  assert.equal(cr.isAufbauException, true, 'Cr must be flagged as Aufbau exception');
  assert.equal(subMap(cr)['3d'], 5);
  assert.equal(subMap(cr)['4s'], 1);
  assert.equal(cr.unpairedCount, 6);

  const cu = logic.computeSpinOrbitalDiagram(bySym('Cu'));
  assert.equal(cu.isAufbauException, true, 'Cu must be flagged as Aufbau exception');
  assert.equal(subMap(cu)['3d'], 10);
  assert.equal(subMap(cu)['4s'], 1);
  assert.equal(cu.unpairedCount, 1);

  const mo = logic.computeSpinOrbitalDiagram(bySym('Mo'));
  assert.equal(mo.isAufbauException, true, 'Mo must be flagged as Aufbau exception');
  assert.equal(subMap(mo)['4d'], 5);
  assert.equal(subMap(mo)['5s'], 1);

  const pd = logic.computeSpinOrbitalDiagram(bySym('Pd'));
  assert.equal(pd.isAufbauException, true, 'Pd must be flagged as Aufbau exception');
  assert.equal(subMap(pd)['4d'], 10);
  assert.equal(subMap(pd)['5s'] || 0, 0);
  assert.equal(pd.unpairedCount, 0);
  assert.equal(pd.magneticType, 'diamagnetic');

  const ag = logic.computeSpinOrbitalDiagram(bySym('Ag'));
  assert.equal(ag.isAufbauException, true, 'Ag must be flagged as Aufbau exception');
  assert.equal(subMap(ag)['4d'], 10);
  assert.equal(subMap(ag)['5s'], 1);

  const au = logic.computeSpinOrbitalDiagram(bySym('Au'));
  assert.equal(au.isAufbauException, true, 'Au must be flagged as Aufbau exception');
  assert.equal(subMap(au)['4f'], 14);
  assert.equal(subMap(au)['5d'], 10);
  assert.equal(subMap(au)['6s'], 1);

  const og = logic.computeSpinOrbitalDiagram(bySym('Og'));
  assert.equal(subMap(og)['5f'], 14);
  assert.equal(subMap(og)['7p'], 6);
});

test('Test 5-1 (3PSTEM): 3D Quantum Orbital (n, l, m) geometry, contrasting phases & periodic-table-app invariants', () => {
  const logic = require(path.join(ROOT, 'sandbox/tools/periodic-table-logic.js'));

  const sSpec = logic.getOrbitalVisualSpec({ n: 2, l: 's', subshell: '2s' }, 0);
  assert.deepEqual([sSpec.quantum.n, sSpec.quantum.l, sSpec.quantum.m], [2, 0, 0]);
  assert.ok(sSpec.phaseColors && sSpec.phaseColors.pos !== sSpec.phaseColors.neg);

  const pSpecs = [-1, 0, 1].map(m => logic.getOrbitalVisualSpec({ n: 2, l: 'p', subshell: '2p' }, m));
  const pNames = new Set(pSpecs.map(s => s.quantum.orbital_name));
  assert.equal(pNames.size, 3, '2p must distinguish m=-1, 0, +1');

  const dz2 = logic.getOrbitalVisualSpec({ n: 3, l: 'd', subshell: '3d' }, 0);
  assert.equal(dz2.quantum.l, 2);
  assert.equal(dz2.quantum.m, 0);
  assert.ok(dz2.torus && dz2.torus.radius > 0, '3d (m=0, dz2) must include equatorial torus ring');

  const dNames = new Set([-2, -1, 0, 1, 2].map(m => logic.getOrbitalVisualSpec({ n: 3, l: 'd', subshell: '3d' }, m).quantum.orbital_name));
  assert.equal(dNames.size, 5, '3d must distinguish all 5 m values');

  const fSpec = logic.getOrbitalVisualSpec({ n: 4, l: 'f', subshell: '4f' }, 2);
  assert.deepEqual([fSpec.quantum.n, fSpec.quantum.l, fSpec.quantum.m], [4, 3, 2]);
  assert.ok(fSpec.lobes.length >= 6);

  // Inspect periodic-table-app.js UI invariants & strict disposal (Guardrail d)
  const appSrc = fs.readFileSync(path.join(ROOT, 'sandbox/tools/periodic-table-app.js'), 'utf8');
  assert.doesNotMatch(appSrc, EMOJI_RX, 'periodic-table-app.js must be Zero-Emoji');
  assert.doesNotMatch(appSrc, CDN_RX, 'periodic-table-app.js must be Zero CDN');
  assert.doesNotMatch(appSrc, /\.innerHTML\b/, 'periodic-table-app.js must not use innerHTML');
  assert.match(appSrc, /prefers-reduced-motion/, 'periodic-table-app.js must respect prefers-reduced-motion');
  assert.match(appSrc, /electrons|oxidation/i, 'periodic-table-app.js must implement Electrons & Oxidation States mode');
  assert.match(appSrc, /computeSpinOrbitalDiagram/, 'periodic-table-app.js must render Spin Orbital Box Diagram');
  assert.match(appSrc, /pointerenter|mouseenter/, 'periodic-table-app.js must live-update orbital boxes on hover');
  assert.match(appSrc, /disposeObject3D/, 'periodic-table-app.js must dispose old Three.js objects on switch');
  assert.match(appSrc, /clearActiveGroup\(\)/, 'periodic-table-app.js must invoke clearActiveGroup on orbital/mode switches');
});
