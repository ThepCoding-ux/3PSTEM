'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const reader = require('../public/js/thai-reader.js');

function makeElement(tagName, className = '', childNodes = []) {
  return {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    className,
    childNodes,
    classList: {
      contains: (c) => className.split(/\s+/).includes(c)
    },
    matches(sel) {
      return sel.split(',').some(part => {
        const p = part.trim();
        if (p.startsWith('.')) return this.classList.contains(p.slice(1));
        return this.tagName === p.toUpperCase();
      });
    }
  };
}

function makeTextNode(value) {
  return { nodeType: 3, nodeValue: value };
}

test('Test 3-D: Thai Reader segments DOM Text Nodes via Intl.Segmenter while skipping .katex, code, pre, svg and keeping KaTeX intact', () => {
  // 1. Pure string math-preserving segmentation
  const raw = 'ความเร่งของวัตถุ $a = \\frac{F}{m}$ มีหน่วยเป็นเมตรต่อวินาทีกำลังสอง';
  const segmented = reader.segmentThaiPreservingMath(raw, { escapeHtml: true });
  assert.ok(segmented.includes('$a = \\frac{F}{m}$'), 'inline LaTeX equation must remain verbatim');
  assert.ok(!segmented.includes('<script>'));
  const xssSafe = reader.segmentThaiPreservingMath('ทดสอบ <script>alert(1)</script> $x^2$', { escapeHtml: true });
  assert.equal(xssSafe.includes('<script>'), false, 'HTML special chars must be escaped safely');
  assert.ok(xssSafe.includes('&lt;script&gt;'));

  // 2. DOM Text Node traversal (skipping .katex, code, pre, svg)
  const proseNode = makeTextNode('ความเร่งของวัตถุคือ');
  const katexText = makeTextNode('a=F/m');
  const katexEl = makeElement('span', 'katex', [katexText]);
  const codeText = makeTextNode('constความเร่ง=1;');
  const codeEl = makeElement('code', '', [codeText]);
  const preText = makeTextNode('ทดสอบโค้ด');
  const preEl = makeElement('pre', '', [preText]);
  const svgText = makeTextNode('ป้ายกราฟ');
  const svgEl = makeElement('svg', '', [svgText]);
  const root = makeElement('div', 'fr-stem-text', [proseNode, katexEl, codeEl, preEl, svgEl]);

  reader.segmentThaiElement(root, { enabled: true });
  assert.notEqual(proseNode.nodeValue, 'ความเร่งของวัตถุคือ', 'prose text node should be segmented');
  assert.equal(katexText.nodeValue, 'a=F/m', '.katex text node must NOT be touched');
  assert.equal(codeText.nodeValue, 'constความเร่ง=1;', '<code> text node must NOT be touched');
  assert.equal(preText.nodeValue, 'ทดสอบโค้ด', '<pre> text node must NOT be touched');
  assert.equal(svgText.nodeValue, 'ป้ายกราฟ', '<svg> text node must NOT be touched');

  // Restoring original text works cleanly
  reader.segmentThaiElement(root, { enabled: false });
  assert.equal(proseNode.nodeValue, 'ความเร่งของวัตถุคือ');
});

test('Test 3-D: speakThai uses th-TH when speechSynthesis exists and falls back gracefully when unavailable', () => {
  // Without speechSynthesis
  const noSpeech = reader.speakThai('ทดสอบอ่านออกเสียง', { speechSynthesis: null });
  assert.equal(noSpeech.ok, false);
  assert.equal(noSpeech.supported, false);
  assert.equal(noSpeech.reason, 'SPEECH_SYNTHESIS_UNAVAILABLE');

  // With mock speechSynthesis
  const spoken = [];
  const fakeSynth = {
    cancel() {},
    speak(u) { spoken.push(u); }
  };
  class FakeUtterance {
    constructor(text) { this.text = text; this.lang = ''; this.rate = 1; }
  }
  const okSpeech = reader.speakThai('ความเร่ง $a=F/m$ ของวัตถุ', {
    speechSynthesis: fakeSynth,
    SpeechSynthesisUtterance: FakeUtterance
  });
  assert.equal(okSpeech.ok, true);
  assert.equal(okSpeech.supported, true);
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].lang, 'th-TH');
});

test('Test 3-D: stopSpeaking cancels speechSynthesis and focus-runner stops speech on dialog close and question switch', () => {
  const fs = require('node:fs');
  const path = require('node:path');

  let cancelCalls = 0;
  const fakeSynth = {
    cancel() { cancelCalls += 1; },
    speak() {}
  };
  assert.equal(reader.stopSpeaking({ speechSynthesis: fakeSynth }), true);
  assert.equal(cancelCalls, 1, 'stopSpeaking must call speechSynthesis.cancel()');
  assert.equal(reader.stopSpeaking({ speechSynthesis: null }), false);

  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'focus-runner.js'), 'utf8');
  const cleanupMatch = /const cleanup = \(\) => \{[\s\S]{0,250}StemThaiReader\?\.stopSpeaking\?\.\(\)/.test(src);
  const renderMatch = /function renderActive\(\) \{[\s\S]{0,180}StemThaiReader\?\.stopSpeaking\?\.\(\)/.test(src);
  assert.ok(cleanupMatch, 'focus-runner cleanup() must call StemThaiReader?.stopSpeaking?.() on dialog close');
  assert.ok(renderMatch, 'focus-runner renderActive() must call StemThaiReader?.stopSpeaking?.() on question switch');
});
