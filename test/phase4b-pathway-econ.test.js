'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('Test 4B-3: Pathway Engine validator, L1-L4 depth switching, step animator & What-If disruption state', () => {
  const engine = require(path.join(ROOT, 'sandbox/tools/pathway-engine-logic.js'));

  // Reject invalid JSON structures
  assert.equal(engine.validatePathwaySpec(null).ok, false);
  assert.equal(engine.validatePathwaySpec({ title: 'Empty', nodes: [] }).ok, false);
  assert.equal(engine.validatePathwaySpec({
    title: 'Dup IDs',
    nodes: [{ id: 'a', label: 'A', x: 0, y: 0 }, { id: 'a', label: 'A2', x: 100, y: 0 }],
    edges: []
  }).ok, false);
  assert.equal(engine.validatePathwaySpec({
    title: 'Bad Edge',
    nodes: [{ id: 'a', label: 'A', x: 0, y: 0 }],
    edges: [{ from: 'a', to: 'missing' }]
  }).ok, false);
  assert.equal(engine.validatePathwaySpec({
    title: 'Bad Disruption',
    nodes: [{ id: 'a', label: 'A', x: 0, y: 0 }],
    edges: [],
    disruptions: [{ id: 'd1', label: 'D1', blockNodes: ['nope'] }]
  }).ok, false);

  // Sample template must be valid
  const sampleCheck = engine.validatePathwaySpec(engine.SAMPLE_PATHWAY_TEMPLATE);
  assert.equal(sampleCheck.ok, true, 'SAMPLE_PATHWAY_TEMPLATE must pass validation');

  // Controller tests with custom pathway
  const ctrl = engine.createPathwayController({
    schema_version: 1,
    title: 'Demo Pathway',
    counters: [{ id: 'energy', label: 'Energy', unit: 'U' }],
    nodes: [
      { id: 'n1', label: 'Step 1', x: 100, y: 100, depth: { L1_BASIC: 'Basic 1', L2_HS: 'HS 1', L3_OLYMPIAD: 'Oly 1', L4_UNI: 'Uni 1' } },
      { id: 'n2', label: 'Step 2', x: 300, y: 100, depth: { L1_BASIC: 'Basic 2', L4_UNI: 'Uni 2' } }
    ],
    edges: [{ id: 'e1', from: 'n1', to: 'n2', label: 'flow' }],
    steps: [
      { title: 'Start', activeNodes: ['n1'], activeEdges: [], counters: { energy: 2 }, depth: { L1_BASIC: 'Start L1', L2_HS: 'Start L2' } },
      { title: 'Finish', activeNodes: ['n2'], activeEdges: ['e1'], counters: { energy: 5 }, depth: { L1_BASIC: 'End L1', L2_HS: 'End L2' } }
    ],
    disruptions: [
      {
        id: 'block_e1',
        label: 'Block Flow',
        blockEdges: ['e1'],
        affectedNodes: ['n2'],
        counterOverrides: { energy: 2 },
        depth: { L1_BASIC: 'Blocked L1', L4_UNI: 'Blocked L4' }
      }
    ]
  });

  // L1-L4 switching & graceful fallback
  ctrl.setDepth('L1_BASIC');
  assert.equal(ctrl.getNodeText('n1'), 'Basic 1');
  ctrl.setDepth('L3_OLYMPIAD');
  assert.equal(ctrl.getNodeText('n1'), 'Oly 1');
  assert.ok(ctrl.getNodeText('n2').length > 0, 'missing depth level must fall back gracefully');
  ctrl.setDepth('L4_UNI');
  assert.equal(ctrl.getNodeText('n2'), 'Uni 2');

  // Step animator & cumulative counters
  assert.equal(ctrl.getState().stepIndex, 0);
  assert.equal(ctrl.getState().counters.energy, 2);
  ctrl.next();
  assert.equal(ctrl.getState().stepIndex, 1);
  assert.equal(ctrl.getState().counters.energy, 7);
  ctrl.prev();
  assert.equal(ctrl.getState().stepIndex, 0);
  ctrl.goTo(1);
  assert.equal(ctrl.getState().stepIndex, 1);
  ctrl.reset();
  assert.equal(ctrl.getState().stepIndex, 0);

  // What-If Disruption mode
  ctrl.setDisruption('block_e1');
  const dState = ctrl.getState();
  assert.equal(dState.edgeStatus.e1, 'blocked');
  assert.equal(dState.nodeStatus.n2, 'affected');
  assert.equal(dState.counters.energy, 2);
  assert.equal(dState.disruptionText, 'Blocked L4');
  ctrl.setDisruption(null);
  assert.equal(ctrl.getState().edgeStatus.e1, 'normal');
});

test('Test 4B-3: Bio Cellular Respiration & Civics Constitutional Checks starters + Zero-XSS pathway app', () => {
  const engine = require(path.join(ROOT, 'sandbox/tools/pathway-engine-logic.js'));
  const starters = require(path.join(ROOT, 'sandbox/tools/pathway-starters.js'));

  const bio = starters.BIO_CELLULAR_RESPIRATION;
  const civ = starters.CIVICS_CONSTITUTIONAL_CHECKS;
  assert.equal(engine.validatePathwaySpec(bio).ok, true, 'Bio starter must validate');
  assert.equal(engine.validatePathwaySpec(civ).ok, true, 'Civics starter must validate');

  // Bio must include key nodes, ATP/NADH/FADH2 counters, L1-L4 & Complex IV disruption -> 2 ATP
  const bioLabels = bio.nodes.map(n => n.label).join(' ');
  assert.match(bioLabels, /Glycolysis/);
  assert.match(bioLabels, /Pyruvate/);
  assert.match(bioLabels, /Krebs/);
  assert.match(bioLabels, /Electron Transport|ETC/i);
  const counterIds = bio.counters.map(c => c.id);
  assert.ok(counterIds.includes('atp') && counterIds.includes('nadh') && counterIds.includes('fadh2'));
  const bioCtrl = engine.createPathwayController(bio);
  bioCtrl.goTo(bio.steps.length - 1);
  assert.ok(bioCtrl.getState().counters.atp >= 30, 'normal aerobic respiration should yield ~30-32 ATP');
  const o2Block = bio.disruptions.find(d => /o2|complex/i.test(d.id + ' ' + d.label));
  assert.ok(o2Block, 'Bio starter must include Complex IV / O2 disruption');
  bioCtrl.setDisruption(o2Block.id);
  assert.equal(bioCtrl.getState().counters.atp, 2, 'anaerobic/blocked ETC must drop net ATP to 2');

  // Civics must cover 3 branches + independent organs + Checks & Balances disruptions
  const civText = civ.nodes.map(n => n.label).join(' ');
  assert.match(civText, /นิติบัญญัติ/);
  assert.match(civText, /บริหาร/);
  assert.match(civText, /ตุลาการ/);
  assert.match(civText, /องค์กรอิสระ/);
  assert.ok(civ.disruptions.length >= 3, 'Civics starter must include multiple Checks & Balances What-If tests');

  // Guardrail (b): Zero-XSS in pathway-engine-app.js (NO innerHTML)
  const appSrc = fs.readFileSync(path.join(ROOT, 'sandbox/tools/pathway-engine-app.js'), 'utf8');
  assert.doesNotMatch(appSrc, /\.innerHTML\b/, 'pathway-engine-app.js must NEVER use innerHTML');
  assert.match(appSrc, /textContent/, 'pathway-engine-app.js must render text via textContent');
});

test('Test 4B-3: Econ Demand-Supply & Market Equilibrium exact math engine', () => {
  const econ = require(path.join(ROOT, 'sandbox/tools/econ-market-logic.js'));
  const approx = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `expected ${a} ≈ ${b}`);

  // Baseline: Pd = 100 - 2Q, Ps = 10 + Q -> Q* = 30, P* = 40, CS = 900, PS = 450, DWL = 0
  const base = econ.solveMarket({ aD: 100, bD: 2, aS: 10, bS: 1, shiftD: 0, shiftS: 0, tax: 0 });
  approx(base.eqQ, 30);
  approx(base.eqP, 40);
  approx(base.cs, 900);
  approx(base.ps, 450);
  approx(base.dwl, 0);
  assert.ok(base.elasticityD < 0, 'demand elasticity at equilibrium must be negative');
  assert.ok(base.elasticityS > 0, 'supply elasticity at equilibrium must be positive');

  // Demand shift right (+30) -> Pd = 130 - 2Q = 10 + Q -> Q* = 40, P* = 50
  const dUp = econ.solveMarket({ aD: 100, bD: 2, aS: 10, bS: 1, shiftD: 30, shiftS: 0, tax: 0 });
  approx(dUp.eqQ, 40);
  approx(dUp.eqP, 50);

  // Supply shift right (+15) -> Ps = -5 + Q = 100 - 2Q -> Q* = 35, P* = 30
  const sUp = econ.solveMarket({ aD: 100, bD: 2, aS: 10, bS: 1, shiftD: 0, shiftS: 15, tax: 0 });
  approx(sUp.eqQ, 35);
  approx(sUp.eqP, 30);

  // Per-unit tax t = 15 -> Qt = 25, Pb = 50, Ps = 35, Revenue = 375, DWL = 37.5
  const taxed = econ.solveMarket({ aD: 100, bD: 2, aS: 10, bS: 1, shiftD: 0, shiftS: 0, tax: 15 });
  approx(taxed.tradedQ, 25);
  approx(taxed.buyerP, 50);
  approx(taxed.sellerP, 35);
  approx(taxed.govRevenue, 375);
  approx(taxed.dwl, 37.5);
  assert.ok(taxed.buyerBurden > taxed.sellerBurden, 'steeper demand bears larger tax share');

  // Binding Price Ceiling = 25 (< 40) -> Qd = 37.5, Qs = 15, Shortage = 22.5, DWL > 0
  const ceil = econ.solveMarket({ aD: 100, bD: 2, aS: 10, bS: 1, priceControl: 'ceiling', controlPrice: 25 });
  assert.equal(ceil.controlBinding, true);
  approx(ceil.tradedQ, 15);
  approx(ceil.shortage, 22.5);
  assert.ok(ceil.dwl > 0);

  // Binding Price Floor = 55 (> 40) -> Qs = 45, Qd = 22.5, Surplus = 22.5, DWL > 0
  const floor = econ.solveMarket({ aD: 100, bD: 2, aS: 10, bS: 1, priceControl: 'floor', controlPrice: 55 });
  assert.equal(floor.controlBinding, true);
  approx(floor.tradedQ, 22.5);
  approx(floor.surplus, 22.5);
  assert.ok(floor.dwl > 0);

  // Ensure Zero-XSS in econ-market-app.js too
  const econAppSrc = fs.readFileSync(path.join(ROOT, 'sandbox/tools/econ-market-app.js'), 'utf8');
  assert.doesNotMatch(econAppSrc, /\.innerHTML\b/, 'econ-market-app.js must NEVER use innerHTML');
});
