const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

test('v3.0.0: masthead single-row layout, eco-menu popover, Liquid Glass dock, taxonomy CRUD toolbar & enabled PDF upload dialog', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'public/app.css'), 'utf8');

  assert.match(html, /<details class="eco-menu">/);
  assert.match(html, /id="tax-add-subject"/);
  assert.match(html, /id="tax-manage-toggle"/);
  assert.match(html, /id="tax-uncategorized"/);
  assert.match(html, /id="upload-subject"/);
  assert.match(html, /id="upload-chapter-select"/);
  assert.match(html, /<button id="add" type="button">/);
  assert.doesNotMatch(html, /<button[^>]*id="add"[^>]*disabled/i);

  assert.match(css, /grid-template-columns:\s*auto\s+minmax\(0,\s*1fr\)\s+auto;/);
  assert.match(css, /body\.is-overview\s+#breadcrumb\s*\{\s*display:\s*none;\s*\}/);
  assert.match(css, /\.galaxy-stage\s*\{[\s\S]*#040507/);
});

test('v3.0.0: CALYSTRIA 3D Surface presets, auto-mount local diagrams, Constellation auto-fit & zoomable bio pathway', () => {
  const labs3d = fs.readFileSync(path.join(ROOT, 'public/js/labs-3d.js'), 'utf8');
  for (const preset of [
    'Gaussian + wave', 'Gaussian hill', 'Paraboloid', 'Saddle',
    'Sinusoidal landscape', 'Mexican hat', 'Rosenbrock', 'Himmelblau', 'Ripple', 'Custom'
  ]) {
    assert.ok(labs3d.includes(preset), `labs-3d.js missing CALYSTRIA preset: ${preset}`);
  }
  assert.match(labs3d, /opacity:\s*0\.9/);

  const diagrams = fs.readFileSync(path.join(ROOT, 'public/diagrams.js'), 'utf8');
  assert.match(diagrams, /options\.eager !== false && !sources\[renderer\]/);

  const galaxy = fs.readFileSync(path.join(ROOT, 'public/js/galaxy.js'), 'utf8');
  assert.match(galaxy, /#040507/);
  assert.match(galaxy, /autoFitScale/);
  assert.match(galaxy, /Fit All/);

  const labs2d = fs.readFileSync(path.join(ROOT, 'public/js/labs-2d.js'), 'utf8');
  assert.match(labs2d, /svgEl\.addEventListener\('wheel'/);
  assert.match(labs2d, /s\('path',\s*attrs\)/);
});

test('v3.0.0: StemImportCenter RFC-4180 CSV parser & JSONL bulk parser handle LaTeX and quoted commas cleanly', () => {
  const code = fs.readFileSync(path.join(ROOT, 'public/js/import-center.js'), 'utf8');
  const win = { window: null };
  win.window = win;
  vm.runInNewContext(code, win);

  assert.ok(win.StemImportCenter, 'StemImportCenter should attach to window');
  const csv = [
    'title,content,stem_format,choice_a,choice_b,choice_c,choice_d,answer,subject,chapter',
    '"Q1, with comma","Find $\\int_0^1 x\\,dx$","mcq","1/2","1","2","0","1","คณิตศาสตร์","แคลคูลัส ""ขั้นสูง"""',
    '"Circuit Q","ต่อวงจร V=12V, R=4 Ohm","circuit_sim","","","","","3 A","ฟิสิกส์","ไฟฟ้ากระแสตรง"'
  ].join('\n');

  const rows = win.StemImportCenter.parseCsvRfc4180(csv);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].title, 'Q1, with comma');
  assert.equal(rows[0].chapter, 'แคลคูลัส "ขั้นสูง"');
  assert.equal(rows[1].stem_format, 'circuit_sim');
  assert.equal(rows[1].answer, '3 A');

  const jsonlRows = win.StemImportCenter.parseBulkInput('{"title":"A","content":"Q1"}\n{"title":"B","content":"Q2"}');
  assert.equal(jsonlRows.length, 2);
  assert.equal(jsonlRows[1].title, 'B');
});

test('v3.0.0: public and sandbox assets stay CSP-safe (no inline scripts, no on*= handlers, no emoji)', () => {
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const walk = dir => {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'assets' && dir.endsWith('public')) continue; // vendored KaTeX/three/mermaid
        out.push(...walk(full));
      } else if (/\.(html|js|css)$/i.test(entry.name)) {
        out.push(full);
      }
    }
    return out;
  };
  for (const file of [...walk(path.join(ROOT, 'public')), ...walk(path.join(ROOT, 'sandbox'))]) {
    const content = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(content, emojiRegex, `Emoji disallowed in ${file}`);
    if (file.startsWith(path.join(ROOT, 'public')) && file.endsWith('.html')) {
      assert.doesNotMatch(content, /<script(?![^>]*\bsrc=)[^>]*>/i, `Inline script disallowed in ${file}`);
      assert.doesNotMatch(content, /\son[a-z]+\s*=/i, `Inline event handler disallowed in ${file}`);
    }
  }
});
