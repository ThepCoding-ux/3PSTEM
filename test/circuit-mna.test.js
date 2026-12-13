const test = require('node:test');
const assert = require('node:assert/strict');
const mna = require('../public/js/circuit-mna');
const starterLabs = require('../public/js/starter-labs');

const closeTo = (actual, expected, tol = 1e-3, msg = '') => {
  assert.ok(Math.abs(actual - expected) <= tol, `${msg}: expected ${expected}, got ${actual}`);
};

test('MNA solves series voltage divider accurately with ammeter, bulb brightness and wire flow', () => {
  const sim = mna.solve(mna.PRESET_CIRCUITS.voltage_divider);
  assert.equal(sim.ok, true);
  assert.equal(sim.error, null);

  // 12V / (100 + 200) = 0.04 A
  closeTo(Math.abs(sim.components.r1.current), 0.04, 1e-4, 'R1 current');
  closeTo(Math.abs(sim.components.r1.voltage_drop), 4.0, 1e-3, 'R1 drop');
  closeTo(Math.abs(sim.components.b1.current), 0.04, 1e-4, 'Bulb current');
  closeTo(Math.abs(sim.components.b1.voltage_drop), 8.0, 1e-3, 'Bulb drop');
  closeTo(sim.components.b1.power, 0.32, 1e-3, 'Bulb power');
  assert.ok(sim.components.b1.brightness > 0.2);
  closeTo(sim.components.a1.current, 0.04, 1e-3, 'Ammeter reading');

  // Wire flow is non-zero along series loop
  assert.ok(sim.wires.some(w => Math.abs(Math.abs(w.current_est) - 0.04) < 1e-3));
});

test('Open switch isolates circuit cleanly without singular matrix errors', () => {
  const openCircuit = JSON.parse(JSON.stringify(mna.PRESET_CIRCUITS.voltage_divider));
  openCircuit.components.find(c => c.id === 'sw1').closed = false;

  const sim = mna.solve(openCircuit);
  assert.equal(sim.ok, true);
  closeTo(sim.components.b1.current, 0, 1e-6);
  assert.equal(sim.components.b1.brightness, 0);
  closeTo(sim.components.r1.power, 0, 1e-6);
});

test('Parallel bulbs with T-junction wires split branch currents accurately', () => {
  const sim = mna.solve(mna.PRESET_CIRCUITS.parallel_bulbs);
  assert.equal(sim.ok, true);

  // 12V across 60 ohm (0.20 A) and 120 ohm (0.10 A) -> 0.30 A total
  closeTo(Math.abs(sim.components.b1.current), 0.20, 1e-3, 'Bulb 1 current');
  closeTo(Math.abs(sim.components.b2.current), 0.10, 1e-3, 'Bulb 2 current');
  closeTo(Math.abs(sim.components.v1.current), 0.30, 1e-3, 'Battery total current');
  assert.ok(sim.components.b1.brightness > sim.components.b2.brightness);
});

test('Wheatstone bridge reads 0V when balanced and exact imbalance voltage when shifted', () => {
  const balanced = mna.solve(mna.PRESET_CIRCUITS.wheatstone_bridge);
  assert.equal(balanced.ok, true);
  closeTo(balanced.components.vm1.voltage_drop, 0, 1e-4, 'Balanced bridge Vg');

  const unbalancedSpec = JSON.parse(JSON.stringify(mna.PRESET_CIRCUITS.wheatstone_bridge));
  unbalancedSpec.components.find(c => c.id === 'r4').value = 600;
  const unbalanced = mna.solve(unbalancedSpec);
  assert.equal(unbalanced.ok, true);
  // Top midpoint: 10 * 200 / 300 = 6.6667 V, Bottom midpoint: 10 * 600 / 750 = 8.0000 V -> |diff| = 1.3333 V
  closeTo(Math.abs(unbalanced.components.vm1.voltage_drop), 4 / 3, 1e-3, 'Unbalanced bridge Vg');
});

test('Voltmeter high impedance and DC capacitor stored charge calculation', () => {
  const spec = {
    grid: { cols: 10, rows: 6 },
    components: [
      { id: 'v1', type: 'battery', x: 1, y: 3, rotation: 270, value: 12, unit: 'V' },
      { id: 'r1', type: 'resistor', x: 4, y: 1, rotation: 0, value: 100, unit: 'ohm' },
      { id: 'r2', type: 'resistor', x: 7, y: 1, rotation: 0, value: 100, unit: 'ohm' },
      { id: 'c1', type: 'capacitor', x: 4, y: 4, rotation: 0, value: 100, unit: 'uF' },
      { id: 'vm1', type: 'voltmeter', x: 7, y: 4, rotation: 0 },
      { id: 'g1', type: 'ground', x: 1, y: 5 }
    ],
    wires: [
      { from: [1, 2], to: [1, 1] }, { from: [1, 1], to: [3, 1] },
      { from: [5, 1], to: [6, 1] },
      { from: [8, 1], to: [9, 1] }, { from: [9, 1], to: [9, 5] }, { from: [9, 5], to: [1, 5] }, { from: [1, 5], to: [1, 4] },
      // Connect c1 across r1 ([3,1]..[5,1]) and vm1 across r2 ([6,1]..[8,1])
      { from: [3, 1], to: [3, 4] }, { from: [5, 1], to: [5, 4] },
      { from: [6, 1], to: [6, 4] }, { from: [8, 1], to: [8, 4] }
    ]
  };
  const sim = mna.solve(spec);
  assert.equal(sim.ok, true);
  closeTo(Math.abs(sim.components.vm1.voltage_drop), 6.0, 1e-3, 'Voltmeter reads 6V without loading');
  assert.ok(Math.abs(sim.components.vm1.current) < 1e-7);
  closeTo(sim.components.c1.charge_c, 6e-4, 1e-6, 'Capacitor stored charge Q = C*V');
});

test('Direct battery short circuit fails safely without NaN or Infinity', () => {
  const shortSpec = {
    grid: { cols: 8, rows: 6 },
    components: [{ id: 'v1', type: 'battery', x: 3, y: 3, rotation: 0, value: 12, unit: 'V' }],
    wires: [
      { from: [2, 3], to: [2, 1] },
      { from: [2, 1], to: [4, 1] },
      { from: [4, 1], to: [4, 3] }
    ]
  };
  const sim = mna.solve(shortSpec);
  assert.equal(sim.ok, false);
  assert.equal(sim.error, 'SHORT_CIRCUIT');
  assert.ok(sim.warnings.length >= 1);
});

test('starter-physics-circuit starter lab simulates cleanly in StemCircuitMNA', () => {
  const circuitLab = starterLabs.LABS.find(l => l.id === 'starter-physics-circuit');
  assert.ok(circuitLab);
  const sim = mna.solve(circuitLab.spec);
  assert.equal(sim.ok, true);
  closeTo(sim.components.a1.current, 0.04, 1e-4, 'Starter circuit ammeter');
});
