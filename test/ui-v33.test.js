const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

test('v3.3 StemMath Auto-Render normalizes escaped math, multi-line dollars, 1/3 fractions, and sqrt while preserving dates and currency', () => {
  const code = fs.readFileSync(path.join(ROOT, 'public/js/stem-math.js'), 'utf8');
  const calls = [];
  const sandbox = {
    window: {},
    katex: {
      renderToString(src, opts) {
        calls.push({ src, opts });
        return `<k>${src}</k>`;
      }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox);

  const out1 = sandbox.StemMath.render('แก้สมการ \\$x^2 + 1/3\\$ และคำนวณ sqrt(x) โดยราคา \\$100 วันที่ 14/12/2569');
  assert.match(out1, /<k>x\^2 \+ \\frac\{1\}\{3\}<\/k>/);
  assert.match(out1, /<k>\\sqrt\{x\}<\/k>/);
  assert.ok(out1.includes('$100'), 'Real currency $100 must remain unrendered literal currency');
  assert.ok(out1.includes('14/12/2569'), 'Thai date 14/12/2569 must not become fraction');

  const multiline = sandbox.StemMath.render('Find value:\n$\n\\frac{a}{b} + 1/2\n$');
  assert.match(multiline, /<k>\\frac\{a\}\{b\} \+ \\frac\{1\}\{2\}<\/k>/);
  assert.ok(calls.every(c => c.opts && c.opts.trust === false), 'KaTeX must run with trust: false');
});

test('v3.3 StemAutoLab deterministically hydrates 2D graph, geometry, circuit, and custom equations with zero tokens', () => {
  const sandbox = {
    window: {},
    globalThis: null
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  for (const rel of ['public/js/math-eval.js', 'public/js/starter-labs.js', 'public/js/auto-lab.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sandbox);
  }

  const exprs = sandbox.StemAutoLab.extractExpressionsFromContent('Given $f(x) = x^2 + ax + 1$, find extrema.');
  assert.ok(exprs.length >= 1);
  assert.match(exprs[0].expr, /x\^2.*a\*x/);

  const calc = sandbox.StemAutoLab.inferForQuestion({
    title: 'Parabola family',
    content: 'Consider y = x^2 + kx - 3.',
    stem_chapter_id: 'math.calculus'
  });
  assert.equal(calc.renderer, 'graph_2d');
  assert.equal(calc.isAutoTool, true);
  assert.ok(Array.isArray(calc.spec.functions) && calc.spec.functions.length >= 1);

  const geom = sandbox.StemAutoLab.inferForQuestion({
    content: 'A cyclic quadrilateral inside a circle has tangent PT.',
    stem_chapter_id: 'math.geometry'
  });
  assert.equal(geom.renderer, 'jsxgraph');

  const elec = sandbox.StemAutoLab.inferForQuestion({
    content: 'Find voltage across resistor R=5 in series circuit.',
    stem_chapter_id: 'physics.electricity'
  });
  assert.equal(elec.renderer, 'circuit_sim');

  const custom = sandbox.StemAutoLab.buildCustomSpec('sin(x) + k*x');
  assert.ok(custom && custom.functions[0].expr.includes('sin(x)'));
  assert.ok(custom.params.some(p => p.name === 'k'));
});

test('v3.3 UI modules preserve Adaptive Split Studio, Lab Potential Queue, Dynamic Galaxy Graph, and CSP safety', () => {
  const diagrams = fs.readFileSync(path.join(ROOT, 'public/diagrams.js'), 'utf8');
  assert.match(diagrams, /host\.StemDiagrams\s*=\s*\{\s*append,\s*mountRenderer,\s*openFullscreenLab,\s*disposeWithin,\s*verifiedEmbed,\s*RENDERER_LABELS(?:,\s*getJsxThemePalette)?\s*\}/);

  const focus = fs.readFileSync(path.join(ROOT, 'public/js/focus-runner.js'), 'utf8');
  assert.match(focus, /1\. โจทย์ & ตอบ/);
  assert.match(focus, /2\. เนื้อหา & เฉลย/);
  assert.match(focus, /3\. Lab & เครื่องมือ/);
  assert.match(focus, /\/questions\/\$\{q\.id\}\/translate/);
  assert.match(focus, /ดึงโจทย์พิสูจน์จากคลัง/);

  const galaxy = fs.readFileSync(path.join(ROOT, 'public/js/galaxy.js'), 'utf8');
  assert.match(galaxy, /Planetary/);
  assert.match(galaxy, /Neural Net/);
  assert.match(galaxy, /Obsidian Mesh/);
  assert.match(galaxy, /\/hub\/graph/);
  assert.match(galaxy, /const dist = 230;/);
  assert.match(galaxy, /Fit All/);

  const queue = fs.readFileSync(path.join(ROOT, 'public/js/lab-queue.js'), 'utf8');
  assert.match(queue, /host\.StemLabQueue = \{ render \}/);
  assert.match(queue, /\/lab-queue\/batch-prompt/);

  const css = fs.readFileSync(path.join(ROOT, 'public/app.css'), 'utf8');
  assert.match(css, /\.fr-body\.is-split\s*\{/);
  assert.match(css, /\.lq-score-badge\s*\{/);
  assert.match(css, /\.galaxy-hud-bar\s*\{/);
});
