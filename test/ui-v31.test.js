const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const EMOJI_RX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'assets' || entry.name === 'node_modules') continue;
      out.push(...walk(full));
    } else if (/\.(html|css|js)$/i.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

test('v3.1.0 UI invariants: zero emoji, zero inline scripts/handlers, 10 CALYSTRIA presets intact, OneClick theme present', () => {
  const files = [...walk(path.join(ROOT, 'public')), ...walk(path.join(ROOT, 'sandbox'))];
  assert.ok(files.length >= 10);

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(src, EMOJI_RX, `Unexpected emoji in ${path.relative(ROOT, file)}`);
    if (file.endsWith('.html') && !file.includes('widget-sandbox')) {
      assert.doesNotMatch(src, /<script(?![^>]*\bsrc=)[^>]*>/i, `Inline <script> in ${file}`);
      assert.doesNotMatch(src, /\son[a-z]+\s*=/i, `Inline on* attribute in ${file}`);
    }
  }

  const starterLabs = require('../public/js/starter-labs.js');
  const calc3d = starterLabs.LABS.find(l => l.id === 'starter-calculus-3d');
  assert.ok(calc3d && !('presets' in calc3d.spec), 'starter-calculus-3d must not override labs-3d.js 10 presets');

  const labs3d = fs.readFileSync(path.join(ROOT, 'public/js/labs-3d.js'), 'utf8');
  const presetIds = [...labs3d.matchAll(/\{\s*id:\s*'([^']+)'/g)].map(m => m[1]);
  assert.equal(presetIds.length, 10, 'labs-3d.js should expose 10 presets');

  const css = fs.readFileSync(path.join(ROOT, 'public/app.css'), 'utf8');
  assert.match(css, /:root\[data-theme="oneclick"\]/);
  assert.match(css, /--accent:\s*#2563eb;/);
  assert.match(css, /\.note-toc-sidebar/);
  assert.match(css, /\.arena-contest-card/);
  assert.match(css, /\.diff-badge\.is-t5/);
});
