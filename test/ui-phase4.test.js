const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('Phase 4 / v3.5.0: index.html embeds external nexus-noggon.js without inline scripts and versions assets cleanly', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.match(html, /<script\s+defer\s+src="https:\/\/tpwork\.site\/public\/nexus-noggon\.js\?v=[^"]+"\s*><\/script>/);
  assert.match(html, /\/app\.css\?v=(?:phase3-4|phase4a|phase4b|phase4c|phase4d|phase5|phase51|phase52|phase53|phase6)/i);
  assert.match(html, /\/js\/loader\.js\?v=phase3-4/i);
  assert.match(html, /\/js\/mock-paper\.js\?v=phase3-4/i);
  assert.match(html, /\/js\/import-center\.js\?v=phase3-4/i);
  assert.match(html, /\/js\/learning-path\.js\?v=phase3-4/i);
  assert.match(html, /\/js\/exam-arena\.js\?v=(?:phase3-4|phase52|phase53|phase6)/i);
  assert.match(html, /\/js\/focus-runner\.js\?v=(?:phase3-4|phase4c|phase4d|phase5|phase51|phase52|phase53|phase6)/i);
  assert.match(html, /\/js\/auto-lab\.js\?v=(?:phase3-4|phase53|phase6)/i);
  assert.match(html, /\/js\/lab-queue\.js\?v=(?:phase3-4|phase52|phase53|phase6)/i);
  assert.match(html, /\/app\.js\?v=(?:phase3-4|phase4d|phase5|phase51|phase52|phase53|phase6)/i);
  assert.match(html, /\/js\/study-home\.js\?v=(?:phase3-4|phase4a|phase4d|phase5|phase51|phase52|phase53|phase6)/i);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);

  const css = fs.readFileSync(path.join(ROOT, 'public/app.css'), 'utf8');
  assert.match(css, /--noggon-bottom-offset:\s*12px;/);
  assert.match(css, /padding:\s*24px\s+clamp\(16px,\s*3vw,\s*36px\)\s+84px;/);
});

test('Phase 4: DEPLOY.md documents real Proxmox cd paths, SQLite backup, and legacy /opt/3pmock 3pstem teardown', () => {
  const deploy = fs.readFileSync(path.join(ROOT, 'DEPLOY.md'), 'utf8');
  for (const requiredPath of [
    '/opt/nexus-portal',
    '/opt/3pmock',
    '/opt/3pstem',
    '/root/edge-obsidian-hub',
    'docker compose --profile stem stop 3pstem',
    'https://stem.tpwork.site',
    'STEM_VAULT_BRIDGE_TOKEN',
    'STEM_WORKER_TOKEN'
  ]) {
    assert.ok(deploy.includes(requiredPath), `DEPLOY.md missing required detail: ${requiredPath}`);
  }
});
