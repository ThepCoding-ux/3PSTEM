const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { runInNewContext } = require('node:vm');

const source = readFileSync(path.join(__dirname, '../public/hub.js'), 'utf8');
const normalize = runInNewContext(
  source + '\nnormalizeExternalImport;',
  { $: () => null }
);
const widget = '<!doctype html><title>ทดลอง</title><button>เริ่ม</button>';

test('pasted HTML and fenced HTML use the diagram envelope accepted by the API', () => {
  for (const text of [widget, 'ตัวอย่าง\r\n```html\r\n' + widget + '\r\n```']) {
    const result = normalize(text);
    const document = JSON.parse(result.source);
    assert.equal(result.kind, 'diagram');
    assert.equal(document.schema_version, 1);
    assert.equal(document.items[0].renderer, 'interactive_html');
    assert.equal(document.items[0].spec.title, 'ทดลอง');
    assert.equal(document.items[0].spec.html, widget);
    assert.equal(document.items[0].spec.libs, undefined);
  }
});

test('single renderer JSON receives an envelope and preserves explicit visibility', () => {
  const single = { renderer: 'graph_2d', visibility: 'hint', spec: { title: 'กราฟ' } };
  const result = normalize('```json\n' + JSON.stringify(single) + '\n```',
    { diagramMode: true, questionId: '12', visibility: 'always' });
  assert.equal(result.question_id, 12);
  assert.deepEqual(JSON.parse(result.source).items, [single]);
});

test('a supplied import envelope retains its model, items and visibility', () => {
  const document = { schema_version: 1, kind: 'diagram', model: 'Test AI', items: [
    { renderer: 'interactive_html', spec: { title: 'ทดลอง', html: widget }, visibility: 'solution_only' },
    { renderer: 'graph_2d', spec: { title: 'กราฟ' } }
  ] };
  const output = JSON.parse(normalize(JSON.stringify(document)).source);
  assert.equal(output.model, 'Test AI');
  assert.deepEqual(output.items[0], document.items[0]);
  assert.equal(output.items[1].visibility, 'always');
});

test('question JSON and Markdown notes retain their normal API payload', () => {
  const questions = JSON.stringify({ schema_version: 1, kind: 'questions', items: [] });
  const notes = 'Model: Test AI\n# Lab note\n## concept | Example\n```html\n<div>Example</div>\n```';
  for (const source of [questions, notes]) {
    const result = normalize(source);
    assert.equal(result.source, source);
    assert.equal(result.kind, undefined);
  }
});
