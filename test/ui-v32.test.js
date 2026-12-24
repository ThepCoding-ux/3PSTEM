const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('v3.2.0 UI fixes & Focus Runner: single galaxy HUD, nowrap inline-check, Focus Runner & Smart Sets wiring', () => {
  const galaxy = fs.readFileSync(path.join(ROOT, 'public/js/galaxy.js'), 'utf8');
  assert.doesNotMatch(galaxy, /galaxy-hud-corner/, 'Duplicate overlapping corner HUD must be removed');
  assert.match(galaxy, /const dist = 230;/);
  assert.match(galaxy, /Fit All/);
  assert.match(galaxy, /autoFitScale/);

  const css = fs.readFileSync(path.join(ROOT, 'public/app.css'), 'utf8');
  assert.match(css, /\.inline-check\s*\{[\s\S]*?white-space:\s*nowrap;/);
  assert.match(css, /\.focus-runner-dialog\s*\{/);
  assert.match(css, /\.set-launcher-card\s*\{/);
  assert.match(css, /body\[data-focus-runner="1"\]/);

  const fr = fs.readFileSync(path.join(ROOT, 'public/js/focus-runner.js'), 'utf8');
  assert.match(fr, /host\.StemFocusRunner\s*=\s*\{\s*launchSet,\s*renderSetsHub,\s*questionFormat\s*\}/);

  const appJs = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
  assert.match(appJs, /state\.target\.chapter_id \|\| filters\.q \|\| filters\.has_lab \? 'bank' : 'sets'/);
  assert.match(appJs, /state\.questionSubView === 'sets'/);
  assert.match(appJs, /renderSetsHub/);
});
