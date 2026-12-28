'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('Test 4D-3: Geo Earth 3D logic & disposal contract', () => {
  const geo = require(path.join(ROOT, 'sandbox/tools/geo-earth-logic.js'));
  const north = geo.latLonToVec3(90, 0, 2);
  assert.ok(Math.abs(north.y - 2) < 1e-6);
  assert.ok(Math.abs(Math.hypot(north.x, north.y, north.z) - 2) < 1e-6);
  const eq0 = geo.latLonToVec3(0, 0, 1);
  const eq180 = geo.latLonToVec3(0, 180, 1);
  assert.ok(Math.abs(eq0.x + eq180.x) < 1e-6);
  assert.ok(geo.classifyClimateZone(5));
  assert.ok(geo.classifyClimateZone(75));
  assert.ok(geo.TECTONIC_PLATES.length >= 5);
  assert.ok(geo.LANDMARKS.length >= 8);
  for (const lm of geo.LANDMARKS) {
    assert.ok(lm.notes?.L1_BASIC && lm.notes?.L2_HS && lm.notes?.L3_OLYMPIAD && lm.notes?.L4_UNI, `landmark ${lm.id} missing L1-L4`);
  }

  const appSrc = fs.readFileSync(path.join(ROOT, 'sandbox/tools/geo-earth-app.js'), 'utf8');
  assert.match(appSrc, /3pstem:dispose/);
  assert.match(appSrc, /dispose/);
  assert.match(appSrc, /CanvasTexture/);
  assert.doesNotMatch(appSrc, /\.innerHTML\b/);
});

test('Test 4D-3: Astro Sky 3D logic, quiz & disposal contract', () => {
  const astro = require(path.join(ROOT, 'sandbox/tools/astro-sky-logic.js'));
  const ncp = astro.raDecToVec3(0, 90, 5);
  assert.ok(Math.abs(ncp.y - 5) < 1e-6);
  assert.ok(astro.CONSTELLATIONS.length >= 8);
  for (const name of ['Orion', 'Ursa Major', 'Scorpius', 'Crux', 'Cassiopeia']) {
    assert.ok(astro.CONSTELLATIONS.some(c => c.name === name), `missing constellation ${name}`);
  }
  const polaris = { raHours: 2.53, decDeg: 89.26 };
  assert.equal(astro.isStarAboveHorizon(polaris, 0, 13.75), true);

  const quiz = astro.createConstellationQuiz(astro.CONSTELLATIONS, { seed: 42 });
  const q1 = quiz.next();
  assert.ok(q1 && q1.target && q1.options.length >= 3);
  const res = quiz.answer(q1.target.id);
  assert.equal(res.isCorrect, true);
  assert.equal(res.streak, 1);
  assert.equal(res.accuracy, 100);

  const appSrc = fs.readFileSync(path.join(ROOT, 'sandbox/tools/astro-sky-app.js'), 'utf8');
  assert.match(appSrc, /3pstem:dispose/);
  assert.match(appSrc, /dispose/);
  assert.doesNotMatch(appSrc, /\.innerHTML\b/);
});

test('Test 4D-3: English Audio logic, Host-side Zero-XSS lab & cleanup contract (Guardrail a)', () => {
  const logic = require(path.join(ROOT, 'public/js/english-audio-logic.js'));
  assert.ok(logic.SENTENCES.length >= 6);
  for (const acc of ['en-US', 'en-GB', 'en-AU']) {
    assert.ok(logic.SENTENCES.some(s => s.accents?.[acc]?.ipa), `missing IPA for ${acc}`);
  }
  assert.equal(logic.normalizeSpeedBucket(0.6), 0.75);
  assert.equal(logic.normalizeSpeedBucket(1.0), 1);
  assert.equal(logic.normalizeSpeedBucket(1.8), 1.25);
  assert.ok(logic.validateCustomSentence('Hello world!').ok);
  assert.equal(logic.validateCustomSentence('   ').ok, false);
  assert.ok(logic.computeShadowingPauseMs('One two three four', 1) >= 2000);

  const labSrc = fs.readFileSync(path.join(ROOT, 'public/js/english-audio-lab.js'), 'utf8');
  assert.match(labSrc, /\/bff\/audio\/synthesize/);
  assert.match(labSrc, /browser_speech/);
  assert.match(labSrc, /speechSynthesis\.cancel/);
  assert.match(labSrc, /getTracks\(\)\.forEach/);
  assert.match(labSrc, /revokeObjectURL/);
  assert.doesNotMatch(labSrc, /\.innerHTML\b/);
});

test('Test 4D-3: Mastery UI, Micro-Rest state machine & Focus Runner/Sidebar wiring', () => {
  const mui = require(path.join(ROOT, 'public/js/mastery-ui.js'));
  assert.equal(mui.formatMasteryBadge(null).mode, 'UNKNOWN');
  assert.equal(mui.formatMasteryBadge({ p_know: 0.25, scaffolding_mode: 'LOW_FLOOR_WORKED' }).label_th, 'ฝึกพื้นฐาน');
  assert.equal(mui.formatMasteryBadge({ p_know: 0.55, scaffolding_mode: 'HIGH_CEILING_FADED_QPOCER' }).label_th, 'เริ่มคล่อง');
  assert.equal(mui.formatMasteryBadge({ p_know: 0.8, scaffolding_mode: 'WIDE_WALLS_PF_CER' }).label_th, 'ประยุกต์ได้');
  assert.equal(mui.formatMasteryBadge({ p_know: 0.95, scaffolding_mode: 'MASTERED_TRANSFER_FSRS' }).label_th, 'ชำนาญ');

  const map = mui.buildChapterMasteryMap(
    [{ topic_id: 'math.algebra', p_know: 0.72, scaffolding_mode: 'WIDE_WALLS_PF_CER' }],
    { subjects: [{ id: 'math', chapters: [{ id: 'math.algebra', subtopics: [] }] }] }
  );
  assert.equal(map.get('math.algebra')?.pct, 72);

  const examRest = mui.createMicroRestController({ focusSec: 2100, breakSec: 300, enabled: false });
  for (let i = 0; i < 2200; i++) examRest.tick();
  assert.equal(examRest.getState().promptVisible, false);

  const practiceRest = mui.createMicroRestController({ focusSec: 2100, breakSec: 300, snoozeSec: 600, enabled: true });
  for (let i = 0; i < 2100; i++) practiceRest.tick();
  assert.equal(practiceRest.getState().promptVisible, true);
  practiceRest.startBreak();
  assert.equal(practiceRest.getState().onBreak, true);
  for (let i = 0; i < 300; i++) practiceRest.tickBreak();
  assert.equal(practiceRest.getState().onBreak, false);

  const frSrc = fs.readFileSync(path.join(ROOT, 'public/js/focus-runner.js'), 'utf8');
  assert.match(frSrc, /what_if_stress_test/);
  assert.match(frSrc, /feynman_teach_back/);
  assert.match(frSrc, /depth_level/);
  assert.match(frSrc, /confidence_rating/);
  assert.match(frSrc, /จุดบอดความมั่นใจสูง/);
  assert.match(frSrc, /createMicroRestController/);
  assert.match(frSrc, /scaffolded_choices/);

  const appSrc = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
  assert.match(appSrc, /\/bff\/learning\/mastery/);
  assert.match(appSrc, /StemMasteryUI/);

  const shSrc = fs.readFileSync(path.join(ROOT, 'public/js/study-home.js'), 'utf8');
  assert.match(shSrc, /StemMasteryUI/);

  const ft = require(path.join(ROOT, 'public/js/flagship-tools.js'));
  for (const id of ['tool-geo-earth-3d', 'tool-astro-sky-3d', 'tool-english-audio-lab']) {
    assert.ok(ft.findById(id), `flagship-tools missing ${id}`);
  }
});
