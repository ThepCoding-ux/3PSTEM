const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

const window = {};
runInNewContext(readFileSync(join(__dirname, '../public/js/focus-runner.js'), 'utf8'), { window });
const { questionFormat } = window.StemFocusRunner;

test('exam questions keep their explicit response format when they have a scratch preset', () => {
  assert.equal(questionFormat({ stem_format: 'mcq', canvas_preset: 'lined' }), 'mcq');
  assert.equal(questionFormat({ stem_format: 'short', canvas_preset: 'graph' }), 'short');
  assert.equal(questionFormat({ stem_format: 'circuit_sim', response_mode: 'freehand' }), 'circuit_sim');
});

test('legacy question records render their correct answer format', () => {
  assert.equal(questionFormat({ question_type: 'mcq' }), 'mcq');
  assert.equal(questionFormat({ question_type: 'short_answer' }), 'short');
  assert.equal(questionFormat({ question_type: 'subjective' }), 'freehand');
  assert.equal(questionFormat({ choices: ['1', '2'] }), 'mcq');
});
