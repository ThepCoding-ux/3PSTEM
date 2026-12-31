const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const starterLabs = require('../public/js/starter-labs');
const mathEval = require('../public/js/math-eval');

const ROOT = path.resolve(__dirname, '..');
const WORDS = /^[\p{L}\p{M}\p{N} .,_():+−–\-\/⊥≤≥°=±×·^%]{1,120}$/u;

test('index.html adheres to CSP (zero inline scripts/handlers) and the six-workspace study navigation', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');

  // Zero inline scripts or on* handlers
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);

  assert.match(html, /data-theme="dark"/);
  const nav = html.match(/<nav id="sections"[^>]*>([\s\S]*?)<\/nav>/)[1];
  const links = Array.from(nav.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>/g), match => match[1]);
  assert.deepEqual(links, ['/?workspace=learn', '/?workspace=lab-questions', '/?workspace=practice', '/?workspace=labs', '/?workspace=chat', '/?workspace=graph']);
  assert.match(html, /id="crystallization-count"/);
  assert.doesNotMatch(nav, /data-tab|ทบทวน/);
  for (const id of ['study-pdf-import', 'study-lab-queue']) {
    assert.ok(html.indexOf('id="' + id + '"') > html.indexOf('id="study-utility"'));
  }

  // Copilot Drawer & Taxonomy Filter exist cleanly
  assert.match(html, /id="copilot-drawer"/);
  assert.match(html, /id="taxonomy-search"/);

  // Zero AI-slop emoji characters in index.html
  assert.doesNotMatch(html, /[\u{1F300}-\u{1FAFF}]/u);
});

test('app.css defines Ink Dark & Warm Cream design tokens, single motion curve, and reduced-motion support', () => {
  const css = fs.readFileSync(path.join(ROOT, 'public/app.css'), 'utf8');
  for (const token of ['#07080d', '#0b0d14', '#11141c', '#2dd4bf', '#f7f4ee', '#0f766e', 'cubic-bezier(0.22, 1, 0.36, 1)']) {
    assert.ok(css.includes(token), `Missing design token: ${token}`);
  }
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(css, /@media\s+print/);
  assert.doesNotMatch(css, /animate-pulse/i);
});

test('starter-labs.js covers all 4 STEM subjects & 14 chapters with valid expressions and backend-safe diagram titles', () => {
  const expectedChapters = [
    'math.calculus', 'math.geometry', 'math.algebra', 'math.combinatorics',
    'physics.waves', 'physics.mechanics', 'physics.electricity', 'physics.thermo',
    'chemistry.reactions', 'chemistry.structure',
    'biology.cell', 'biology.genetics', 'biology.physiology', 'biology.ecology'
  ];

  const covered = new Set(starterLabs.LABS.map(l => l.chapter_id));
  for (const ch of expectedChapters) {
    assert.ok(covered.has(ch), `Starter labs missing chapter ${ch}`);
  }

  for (const lab of starterLabs.LABS) {
    assert.ok(WORDS.test(lab.spec.title), `Invalid diagram title characters for ${lab.id}: ${lab.spec.title}`);
    if (lab.renderer === 'surface_3d') {
      assert.equal(mathEval.tryCompile(lab.spec.expr).ok, true, `Invalid 3D expr in ${lab.id}`);
      for (const p of (lab.spec.presets || [])) {
        assert.equal(mathEval.tryCompile(p.expr).ok, true, `Invalid preset expr in ${lab.id}`);
      }
    } else if (lab.renderer === 'graph_2d') {
      assert.ok(Array.isArray(lab.spec.functions) && lab.spec.functions.length >= 1);
      for (const f of lab.spec.functions) {
        assert.equal(mathEval.tryCompile(f.expr).ok, true, `Invalid graph_2d expr in ${lab.id}`);
      }
    } else if (lab.renderer === 'mermaid') {
      for (const nodeLabel of lab.spec.nodes) {
        assert.ok(WORDS.test(nodeLabel), `Invalid mermaid node label in ${lab.id}: ${nodeLabel}`);
      }
    }
  }
});
