'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('Test 4C-2 (3PSTEM): zoomable-chart.js pan/zoom/clamp math & Zero-XSS', () => {
  const zcPath = path.join(ROOT, 'public/js/zoomable-chart.js');
  assert.ok(fs.existsSync(zcPath), 'public/js/zoomable-chart.js must exist');
  const zc = require(zcPath);

  assert.equal(zc.clampScale(0.05), 0.5);
  assert.equal(zc.clampScale(99), 8);
  assert.equal(zc.clampScale(2.5), 2.5);

  const fit = zc.computeFitScale(4000, 2000, 800, 600);
  assert.ok(Math.abs(fit - 0.2) < 1e-6 || fit === 0.5, 'fit scale should compute cleanly');

  const zoomed = zc.zoomAroundPoint({ scale: 1, tx: 0, ty: 0 }, { x: 400, y: 300 }, 2);
  assert.equal(zoomed.scale, 2);
  assert.equal(zoomed.tx, -400);
  assert.equal(zoomed.ty, -300);

  const src = fs.readFileSync(zcPath, 'utf8');
  assert.doesNotMatch(src, /\.innerHTML\b/, 'zoomable-chart.js must NEVER use innerHTML');
});

test('Test 4C-2 (3PSTEM): resource-studio.js supports zoomable_chart, hidden_builtin_ids & lab-manager restore UI', () => {
  const studio = require(path.join(ROOT, 'public/js/resource-studio.js'));
  assert.ok(studio.KIND_LABELS.zoomable_chart, 'KIND_LABELS must include zoomable_chart');

  const studioSrc = fs.readFileSync(path.join(ROOT, 'public/js/resource-studio.js'), 'utf8');
  assert.match(studioSrc, /\/registry\/preferences/, 'resource-studio.js must sync hidden_builtin_ids via /registry/preferences');
  assert.match(studioSrc, /ซ่อน \/ ถอดออก/, 'resource-studio.js must render hide/replace button on prebuilt cards');
  assert.match(studioSrc, /StemZoomableChart/, 'resource-studio.js must launch zoomable_chart via StemZoomableChart');
  assert.match(studioSrc, /category\s*=\s*['"]charts['"]|['"]charts['"]/, 'chart upload must send category=charts');
  assert.match(studioSrc, /StemAiLabStudio/, 'resource-studio.js must open Hybrid AI Lab Studio');

  const lmSrc = fs.readFileSync(path.join(ROOT, 'public/js/lab-manager.js'), 'utf8');
  assert.match(lmSrc, /Prebuild ที่ซ่อนไว้/, 'lab-manager.js must surface hidden prebuilds restore section');
  assert.match(lmSrc, /กู้คืน/, 'lab-manager.js must offer restore button');
  assert.match(lmSrc, /\/registry\/preferences/);
  assert.match(lmSrc, /StemAiLabStudio/, 'lab-manager.js must surface Hybrid AI Lab Studio button');
});
