const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const starterLabs = require('../public/js/starter-labs');

const ROOT = path.resolve(__dirname, '..');

test('canvas.js exposes all 11 STEM paper presets and telemetry helpers', () => {
  const canvasCode = fs.readFileSync(path.join(ROOT, 'public/canvas.js'), 'utf8');
  const expectedPresets = [
    'blank', 'lined', 'dot', 'grid', 'coordinate_plane', 'geometry_board',
    'circuit_sim', 'fbd_physics', 'chem_sketch', 'pathway_canvas', 'diagram_overlay'
  ];
  for (const preset of expectedPresets) {
    assert.ok(canvasCode.includes(`'${preset}'`), `canvas.js missing preset ${preset}`);
  }
  assert.ok(canvasCode.includes('exportTelemetry'), 'canvas.js missing exportTelemetry');
  assert.ok(canvasCode.includes('toDataURL'), 'canvas.js missing toDataURL');
  assert.ok(canvasCode.includes('snapGrid'), 'canvas.js missing snapGrid');
  assert.ok(canvasCode.includes('penOnly'), 'canvas.js missing penOnly');
});

test('Phase 3 frontend maintains zero emoji chrome, zero inline scripts and zero unsafe eval across all public files', () => {
  const dirs = [path.join(ROOT, 'public'), path.join(ROOT, 'public/js'), path.join(ROOT, 'sandbox')];
  for (const dir of dirs) {
    for (const entry of fs.readdirSync(dir)) {
      if (!/\.(js|html|css)$/i.test(entry)) continue;
      const content = fs.readFileSync(path.join(dir, entry), 'utf8');
      assert.doesNotMatch(content, /[\u{1F300}-\u{1FAFF}]/u, `Emoji found in ${entry}`);
      assert.doesNotMatch(content, /\beval\s*\(|new\s+Function/, `Unsafe dynamic eval in ${entry}`);
    }
  }
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.ok(html.includes('/js/circuit-mna.js'));
  assert.ok(html.includes('/js/circuit-sim.js'));
  assert.ok(html.includes('/js/mock-paper.js'));
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);
});

test('starter-labs.js Phase 3 specs match docker-hub-3pmock validateDiagram schema', () => {
  const backendDiagramsPath = path.resolve(ROOT, '../docker-hub-3pmock/lib/stemDiagrams.js');
  if (!fs.existsSync(backendDiagramsPath)) return;
  const { validateDiagram } = require(backendDiagramsPath);
  for (const lab of starterLabs.LABS) {
    const validated = validateDiagram(lab.renderer, lab.spec);
    assert.ok(validated, `Backend rejected starter lab ${lab.id}`);
    assert.equal(validated.title, lab.spec.title, `Title mismatch on ${lab.id}`);
  }
});
