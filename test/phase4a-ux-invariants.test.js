'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const ROOT = path.resolve(__dirname, '..');
const MOCK_ROOT = path.resolve(ROOT, '../docker-hub-3pmock');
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

test('Test 4A-5 (3PSTEM): 2 high-craft Math/Physics 3D Starters pass 3PMock validateDiagram & zero CDN warnings with NO biology sphere templates', () => {
  const templatesPath = path.join(ROOT, 'public/js/templates-3d.js');
  assert.ok(fs.existsSync(templatesPath), 'public/js/templates-3d.js must exist');
  const { TEMPLATES } = require(templatesPath);
  const { validateDiagram, inspectHtmlSandboxWarnings } = require(path.join(MOCK_ROOT, 'lib/stemDiagrams.js'));

  assert.equal(TEMPLATES.length, 2, 'Phase 4A v2 includes exactly 2 Procedural Math/Physics 3D Starters');
  const ids = TEMPLATES.map(t => t.id).sort();
  assert.deepEqual(ids, ['builtin-3d-geometry-slicer', 'builtin-3d-physics-projectile']);

  for (const tpl of TEMPLATES) {
    assert.ok(['math', 'physics'].includes(tpl.subject_id), `${tpl.id} must be math/physics only`);
    assert.equal(tpl.renderer, 'interactive_html');
    assert.equal(tpl.builtin_3d, true);
    assert.ok(tpl.spec.libs.includes('three'), `${tpl.id} must declare three lib`);
    const valid = validateDiagram('interactive_html', tpl.spec);
    assert.ok(valid, `${tpl.id} must pass validateDiagram`);
    const warnings = inspectHtmlSandboxWarnings(tpl.spec.html);
    assert.deepEqual(warnings, [], `${tpl.id} must produce zero external CDN warnings`);
    assert.match(tpl.spec.html, /Stem3D/, `${tpl.id} must dogfood window.Stem3D`);
    assert.match(tpl.spec.html, /Play|เล่น/i, `${tpl.id} must include playback control`);
    assert.match(tpl.spec.html, /Reset|รีเซ็ต/i, `${tpl.id} must include reset control`);
  }

  // Ensure starter-calculus-3d remains intact without presets override
  const starterLabs = require(path.join(ROOT, 'public/js/starter-labs.js'));
  const calc3d = starterLabs.LABS.find(l => l.id === 'starter-calculus-3d');
  assert.ok(calc3d && !('presets' in calc3d.spec), 'starter-calculus-3d must not override labs-3d.js presets');
});

test('Test 4A-5 (3PSTEM): resource-studio.js GLB mesh scanner, Single-Active-WebGL manager, Dynamic Facets & 4-tab modal', () => {
  const studioPath = path.join(ROOT, 'public/js/resource-studio.js');
  assert.ok(fs.existsSync(studioPath), 'public/js/resource-studio.js must exist');
  const studio = require(studioPath);

  // Build minimal valid GLB v2 buffer with mesh names
  const jsonText = JSON.stringify({
    asset: { version: '2.0' },
    meshes: [{ name: 'Femur_Shaft' }, { name: 'Patella' }],
    nodes: [{ name: 'FemurNode', mesh: 0 }, { name: 'PatellaNode', mesh: 1 }]
  });
  const pad = (4 - (Buffer.byteLength(jsonText) % 4)) % 4;
  const jsonBuf = Buffer.from(jsonText + ' '.repeat(pad), 'utf8');
  const hdr = Buffer.alloc(20);
  hdr.write('glTF', 0, 'ascii');
  hdr.writeUInt32LE(2, 4);
  hdr.writeUInt32LE(20 + jsonBuf.length, 8);
  hdr.writeUInt32LE(jsonBuf.length, 12);
  hdr.writeUInt32LE(0x4E4F534A, 16);
  const glb = Buffer.concat([hdr, jsonBuf]);
  const ab = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength);

  const meshNames = studio.extractGlbMeshNames(ab);
  assert.ok(meshNames.includes('Femur_Shaft'));
  assert.ok(meshNames.includes('Patella'));

  // Invalid buffer returns []
  assert.deepEqual(studio.extractGlbMeshNames(new ArrayBuffer(4)), []);

  // Single-Active-WebGL manager disposes previous stage before switching
  let d1 = 0, d2 = 0;
  studio.acquireActiveStage(() => { d1++; });
  assert.equal(d1, 0);
  studio.acquireActiveStage(() => { d2++; });
  assert.equal(d1, 1, 'previous WebGL stage must be disposed before mounting next');
  studio.releaseActiveStage();
  assert.equal(d2, 1);

  // launchResourceViewer sends asset_url, asset_kind, annotations, and libs (['three','stem3d'] / ['3dmol','stem3d'])
  const mountedCalls = [];
  let disposedCount = 0;
  const origSandbox = globalThis.StemSandbox;
  globalThis.StemSandbox = {
    mount(_host, spec) {
      mountedCalls.push(spec);
      return { dispose() { disposedCount++; } };
    }
  };
  try {
    const fakeHost = { replaceChildren() {} };
    studio.launchResourceViewer({
      resource_kind: 'glb_atlas_3d',
      title: 'Bone Atlas',
      asset_path: 'models3d/11111111-1111-4111-8111-111111111111-abcdef123456.glb',
      annotations: { parts: [{ mesh: 'Femur' }] }
    }, fakeHost);
    studio.launchResourceViewer({
      resource_kind: 'molecular_3d',
      title: 'Enzyme CIF',
      asset_path: 'pdb/22222222-2222-4222-8222-222222222222-abcdef123456.cif',
      annotations: { default_style: 'stick' }
    }, fakeHost);
    assert.equal(mountedCalls.length, 2);
    assert.equal(disposedCount, 1, 'launching second resource must dispose first WebGL stage');
    assert.equal(mountedCalls[0].asset_url, '/bff/assets/models3d/11111111-1111-4111-8111-111111111111-abcdef123456.glb');
    assert.equal(mountedCalls[0].asset_kind, 'glb');
    assert.deepEqual(mountedCalls[0].libs, ['three', 'stem3d']);
    assert.deepEqual(mountedCalls[0].annotations, { parts: [{ mesh: 'Femur' }] });
    assert.equal(mountedCalls[1].asset_url, '/bff/assets/pdb/22222222-2222-4222-8222-222222222222-abcdef123456.cif');
    assert.equal(mountedCalls[1].asset_kind, 'cif');
    assert.deepEqual(mountedCalls[1].libs, ['3dmol', 'stem3d']);
    assert.deepEqual(mountedCalls[1].annotations, { default_style: 'stick' });
    studio.releaseActiveStage();
    assert.equal(disposedCount, 2);
  } finally {
    globalThis.StemSandbox = origSandbox;
  }

  const studioSrc = fs.readFileSync(studioPath, 'utf8');
  assert.match(studioSrc, /\/registry\/facets/, 'must fetch dynamic facets');
  assert.match(studioSrc, /ลองฝึกโจทย์บทนี้ทันที/, 'must include practice CTA');
  assert.match(studioSrc, /models3d/, 'must support .glb upload tab');
  assert.match(studioSrc, /pdb/, 'must support .pdb/.cif upload tab');
  assert.match(studioSrc, /notion_ref/, 'must support Notion ref tab');
  assert.match(studioSrc, /external_link/, 'must support external web link tab');
});

test('Test 4A-5 (3PSTEM): UX CSS loading skeleton, prefers-reduced-motion, strict verifiedEmbed & zero-emoji/CDN/inline invariants', () => {
  const css = fs.readFileSync(path.join(ROOT, 'public/app.css'), 'utf8');
  assert.match(css, /\.sandbox-loading-overlay/);
  assert.match(css, /\.resource-studio/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*sandbox-loading-overlay|prefers-reduced-motion/);

  const diagramsSrc = fs.readFileSync(path.join(ROOT, 'public/diagrams.js'), 'utf8');
  assert.match(diagramsSrc, /sims\\\/html\\\//, 'verifiedEmbed must validate PhET path regex');
  assert.match(diagramsSrc, /material\\\/iframe\\\/id\\\//, 'verifiedEmbed must validate GeoGebra path regex');
  assert.match(diagramsSrc, /\\\/calculator/, 'verifiedEmbed must validate Desmos path regex');
  assert.match(diagramsSrc, /ลองฝึกโจทย์บทนี้ทันที/, 'diagrams.js must expose practice CTA');

  const files = [...walk(path.join(ROOT, 'public')), ...walk(path.join(ROOT, 'sandbox'))];
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(src, EMOJI_RX, `Emoji disallowed in ${path.relative(ROOT, file)}`);
    if (file.endsWith('.html') && !file.includes('widget-sandbox')) {
      assert.doesNotMatch(src, /<script(?![^>]*\bsrc=)[^>]*>/i, `Inline <script> disallowed in ${file}`);
      assert.doesNotMatch(src, /\son[a-z]+\s*=/i, `Inline on*= disallowed in ${file}`);
    }
  }
});

test('Hotfix UX surface: Resource Studio & + เพิ่ม Resource surfaced on บทเรียน & Lab and จัดการ Lab; plastic cell starter removed', () => {
  const starterLabsSrc = fs.readFileSync(path.join(ROOT, 'public/js/starter-labs.js'), 'utf8');
  assert.doesNotMatch(starterLabsSrc, /showcase-cells/, 'legacy plastic cell starter must be removed from starter-labs.js');
  assert.doesNotMatch(starterLabsSrc, /scene:\s*'cells'/, 'legacy scene:"cells" must be removed from starter-labs.js');

  const studyHomeSrc = fs.readFileSync(path.join(ROOT, 'public/js/study-home.js'), 'utf8');
  assert.doesNotMatch(studyHomeSrc, /showcase-cells/, 'study-home.js must not reference legacy showcase-cells');
  assert.doesNotMatch(studyHomeSrc, /สำรวจเซลล์พืชและเซลล์สัตว์/, 'study-home.js must not display legacy cell card');
  assert.doesNotMatch(studyHomeSrc, /\+ เพิ่ม Resource/, 'Phase 5.2 Button Diet: study-home.js (/study) must not duplicate + เพิ่ม Resource button');

  const appSrc = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
  const resourceStudioSrc = fs.readFileSync(path.join(ROOT, 'public/js/resource-studio.js'), 'utf8');
  assert.match(appSrc, /StemResourceStudio\.mount/, 'app.js (/lab) must mount StemResourceStudio');
  assert.match(appSrc, /includeBuiltins:\s*true/, 'app.js (/lab) must show builtin Math/Physics 3D starters');
  assert.match(resourceStudioSrc, /\+ เพิ่ม Resource/, 'resource-studio.js (/lab) must surface + เพิ่ม Resource button');

  const labManagerSrc = fs.readFileSync(path.join(ROOT, 'public/js/lab-manager.js'), 'utf8');
  assert.match(labManagerSrc, /\+ เพิ่ม Resource/, 'lab-manager.js must surface + เพิ่ม Resource button');
  assert.match(labManagerSrc, /StemResourceStudio\?\.openAddModal/, 'lab-manager.js must open StemResourceStudio modal');

  const studio = require(path.join(ROOT, 'public/js/resource-studio.js'));
  assert.equal(typeof studio.mount, 'function');
  assert.equal(typeof studio.openAddModal, 'function');
  assert.equal(typeof studio.launchBuiltinStarter, 'function');

  // Switching from GLB resource to builtin 3D starter disposes previous WebGL context first
  let disposed = 0;
  const origSandbox = globalThis.StemSandbox;
  globalThis.StemSandbox = {
    mount() { return { dispose() { disposed++; } }; }
  };
  try {
    const fakeHost = { replaceChildren() {} };
    studio.launchResourceViewer({
      resource_kind: 'glb_atlas_3d',
      title: 'Atlas',
      asset_path: 'models3d/11111111-1111-4111-8111-111111111111-abcdef123456.glb'
    }, fakeHost);
    studio.launchBuiltinStarter({
      id: 'builtin-3d-geometry-slicer',
      spec: { title: 'Slicer', html: '<div>slicer</div>', libs: ['three'] }
    }, fakeHost);
    assert.equal(disposed, 1, 'launching builtin 3D starter must dispose previous WebGL stage');
    studio.releaseActiveStage();
    assert.equal(disposed, 2);
  } finally {
    globalThis.StemSandbox = origSandbox;
  }
});
