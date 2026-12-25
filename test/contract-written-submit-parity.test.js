'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const vm = require('node:vm');
const express = require('express');

const { createApp } = require('../server');

function makeMiniDom() {
  class MiniElement {
    constructor(tagName) {
      this.tagName = String(tagName || 'div').toUpperCase();
      this.className = '';
      this.textContent = '';
      this._innerHTML = '';
      this.children = [];
      this.attributes = new Map();
      this.dataset = {};
      this.style = { setProperty() {} };
      this.listeners = new Map();
      this.hidden = false;
      this.disabled = false;
      this.value = '';
      this.files = [];
      this.type = '';
      this.id = '';
      this.inert = false;
      this.scrollTop = 0;
      this.classList = {
        _set: new Set(),
        add: (...c) => c.forEach(x => this.classList._set.add(x)),
        remove: (...c) => c.forEach(x => this.classList._set.delete(x)),
        toggle: (c, f) => {
          if (f === undefined) this.classList._set.has(c) ? this.classList._set.delete(c) : this.classList._set.add(c);
          else if (f) this.classList._set.add(c);
          else this.classList._set.delete(c);
        },
        contains: c => this.classList._set.has(c)
      };
    }
    set innerHTML(v) { this._innerHTML = String(v ?? ''); this.children = []; }
    get innerHTML() { return this._innerHTML; }
    setAttribute(k, v) { this.attributes.set(k, String(v)); }
    getAttribute(k) { return this.attributes.get(k) ?? null; }
    append(...nodes) {
      for (const n of nodes) {
        if (typeof n === 'string') {
          this.textContent += n;
        } else if (n) {
          n.parentNode = this;
          this.children.push(n);
        }
      }
    }
    insertBefore(node, ref) {
      const i = this.children.indexOf(ref);
      node.parentNode = this;
      if (i >= 0) this.children.splice(i, 0, node);
      else this.children.push(node);
    }
    replaceChildren(...nodes) {
      this.children = [];
      this.append(...nodes);
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    dispatchEvent(ev) {
      const event = { target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...ev };
      for (const fn of (this.listeners.get(event.type) || [])) fn(event);
      return !event.defaultPrevented;
    }
    click() { this.dispatchEvent({ type: 'click' }); }
    focus() {}
    showModal() {}
    close() { this.dispatchEvent({ type: 'close' }); }
    remove() {}
    add(opt) { this.children.push(opt); }
    querySelectorAll(sel) {
      const out = [];
      const walk = node => {
        if (!node || !node.children) return;
        for (const ch of node.children) {
          if (matchesSelector(ch, sel)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 600 }; }
    allText() {
      return [this.textContent, this._innerHTML, ...this.children.map(c => (typeof c.allText === 'function' ? c.allText() : ''))].join(' ');
    }
  }

  function matchesSelector(el, sel) {
    if (sel.startsWith('.')) return String(el.className || '').split(/\s+/).includes(sel.slice(1));
    if (sel.startsWith('#')) return el.id === sel.slice(1);
    return el.tagName === sel.toUpperCase();
  }

  const body = new MiniElement('body');
  const document = {
    body,
    createElement: tag => new MiniElement(tag),
    createTextNode: txt => ({ textContent: String(txt) }),
    getElementById: () => null
  };
  return { document, body, MiniElement };
}

test('Contract Test B (3PSTEM BFF): POST /bff/sets/submit-batch forwards to /api/v1/stem/sets/submit-batch and preserves partial verdict, error_tags & feedback_th', async () => {
  const portalApp = express();
  portalApp.get('/api/sso/verify', (req, res) => {
    if (req.headers.authorization === 'Bearer stem-batch-jwt') {
      return res.json({ authenticated: true, id: 12, username: 'stem_batch_user', role: 'user' });
    }
    res.status(401).json({ authenticated: false });
  });
  const portalSrv = http.createServer(portalApp);
  await new Promise(r => portalSrv.listen(0, '127.0.0.1', r));
  const portalUrl = `http://127.0.0.1:${portalSrv.address().port}`;

  const upstreamHits = [];
  const mockApp = express();
  mockApp.use(express.json({ limit: '25mb' }));
  mockApp.post('/api/v1/stem/sets/submit-batch', (req, res) => {
    upstreamHits.push({ path: req.path, body: req.body });
    res.json({
      ok: true,
      summary: { total: 2, correct: 1, partial: 1, incorrect: 0, unanswered: 0, score_obtained: 1.65, score_max: 2 },
      results: {
        '101': { ok: true, is_correct: true, verdict: 'correct', score: 1, error_tags: [], feedback_th: 'ถูกต้อง' },
        '102': {
          ok: true,
          is_correct: false,
          verdict: 'partial',
          score: 0.65,
          resolved_at_step: 4,
          tokens_used: 180,
          error_tags: ['boundary_or_condition_missed'],
          error_tag_labels: ['ลืมเงื่อนไข / ขอบเขตคำตอบ'],
          feedback_th: 'แสดงวิธีทำส่วนใหญ่ถูกแต่ลืมตรวจเงื่อนไข x > 0',
          rubric_steps: [{ step: 'โดเมน', status: 'incorrect', note: 'ลืมตรวจ x > 0' }]
        }
      }
    });
  });
  const mockSrv = http.createServer(mockApp);
  await new Promise(r => mockSrv.listen(0, '127.0.0.1', r));
  const mockUrl = `http://127.0.0.1:${mockSrv.address().port}`;

  const app = createApp({
    env: {
      CENTRAL_PORTAL_URL: portalUrl,
      CENTRAL_PORTAL_INTERNAL_URL: portalUrl,
      MOCK_API_INTERNAL_URL: mockUrl
    }
  });
  const stemSrv = http.createServer(app);
  await new Promise(r => stemSrv.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${stemSrv.address().port}`;

  try {
    const res = await fetch(`${baseUrl}/bff/sets/submit-batch`, {
      method: 'POST',
      headers: { cookie: 'sso_token=stem-batch-jwt', 'content-type': 'application/json' },
      body: JSON.stringify({
        mode: 'exam',
        items: [
          { question_id: 101, answer: 'ข', time_spent_sec: 10 },
          { question_id: 102, answer: 'x = 12 เพราะ x^2 = 144', time_spent_sec: 35 }
        ]
      })
    });
    assert.equal(res.status, 200, 'POST /bff/sets/submit-batch must be allowed by 3PSTEM BFF');
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(upstreamHits.length, 1);
    assert.equal(upstreamHits[0].path, '/api/v1/stem/sets/submit-batch');
    assert.equal(data.results['102'].verdict, 'partial');
    assert.deepEqual(data.results['102'].error_tags, ['boundary_or_condition_missed']);
    assert.ok(data.results['102'].feedback_th.includes('ลืมตรวจเงื่อนไข'));
  } finally {
    await new Promise(r => stemSrv.close(r));
    await new Promise(r => mockSrv.close(r));
    await new Promise(r => portalSrv.close(r));
  }
});

test('Contract Test B (3PSTEM focus-runner.js): single batch submit in exam & auto-timeout, partial/error_tags/feedback_th preservation, non-canvas written/image support, and textarea Enter guard', async () => {
  const runnerCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'focus-runner.js'), 'utf8');

  // --- Scenario 1: Practice mode written textarea (no canvas ink) + Enter guard ---
  {
    const { document, body } = makeMiniDom();
    const apiCalls = [];
    const win = {
      document,
      window: null,
      Option: class { constructor(t, v) { this.text = t; this.value = v; } },
      Event: class { constructor(type) { this.type = type; } },
      CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
      File: class { constructor(parts, name, opts = {}) { this.name = name; this.type = opts.type || 'image/png'; this._data = parts.join(''); } },
      FileReader: class {
        readAsDataURL() {
          this.result = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
          setTimeout(() => this.onload?.(), 0);
        }
      },
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() {},
      setInterval: () => 1,
      clearInterval() {},
      setTimeout,
      clearTimeout
    };
    win.window = win;
    vm.runInNewContext(runnerCode, win);

    const questions = [
      { id: 301, title: 'Subjective Written', content: 'พิสูจน์อสมการ', question_type: 'subjective', response_mode: 'freehand', stem_format: 'freehand', has_rubric: false },
      { id: 302, title: 'Short Q', content: 'หาค่า x', question_type: 'short_answer', response_mode: 'short', stem_format: 'short' }
    ];

    win.StemFocusRunner.launchSet({
      set: { title: 'Practice Parity Set', runner_mode: 'practice' },
      questions,
      api: async (url, opts) => {
        apiCalls.push({ url, body: opts?.body ? JSON.parse(opts.body) : null });
        return {
          ok: true,
          is_correct: false,
          verdict: 'partial',
          score: 0.6,
          resolved_at_step: 4,
          tokens_used: 150,
          error_tags: ['boundary_or_condition_missed'],
          error_tag_labels: ['ลืมเงื่อนไข / ขอบเขตคำตอบ'],
          feedback_th: 'วิธีทำถูกต้องบางส่วนแต่ลืมเงื่อนไขขอบเขต',
          rubric_steps: [{ step: 'ขั้นที่ 1', status: 'correct', note: 'ตั้งอสมการถูก' }]
        };
      },
      requestOptions: (method, payload) => ({ method, body: JSON.stringify(payload) })
    });

    const dialog = body.children[0];
    const textarea = dialog.querySelector('textarea');
    assert.ok(textarea, 'Subjective/freehand question must render a multi-line textarea for written answers without canvas');

    textarea.value = 'บรรทัดที่ 1: ให้ a, b เป็นจำนวนจริง';
    textarea.dispatchEvent({ type: 'input' });

    // Bare Enter inside textarea MUST NOT submit/check or preventDefault!
    const bareEnterOk = textarea.dispatchEvent({ type: 'keydown', key: 'Enter', shiftKey: false, ctrlKey: false, metaKey: false, isComposing: false });
    await new Promise(r => setTimeout(r, 20));
    assert.equal(bareEnterOk, true, 'Bare Enter in focus-runner textarea must NOT call preventDefault()');
    assert.equal(apiCalls.length, 0, 'Bare Enter in focus-runner textarea must NOT trigger check API');

    // Clicking centerBtn in practice mode with typed text (NO canvas ink) must call /questions/301/check (NOT self-grade reveal_only!)
    const centerBtn = dialog.querySelector('.fr-primary-btn');
    centerBtn.click();
    await new Promise(r => setTimeout(r, 30));
    assert.equal(apiCalls.length, 1);
    assert.equal(apiCalls[0].url, '/questions/301/check', 'Written subjective answer without canvas ink must submit to /check, not self-grade reveal_only');
    assert.equal(apiCalls[0].body.answer, 'บรรทัดที่ 1: ให้ a, b เป็นจำนวนจริง');
    const fbText = dialog.querySelector('.fr-feedback').allText();
    assert.ok(fbText.includes('ได้คะแนนบางส่วน'), 'Feedback must display partial verdict');
    assert.ok(fbText.includes('วิธีทำถูกต้องบางส่วนแต่ลืมเงื่อนไขขอบเขต'), 'Feedback must display feedback_th');
  }

  // --- Scenario 2: Exam mode + auto-timeout calls single /sets/submit-batch and preserves partial/error_tags/feedback_th ---
  {
    const { document, body } = makeMiniDom();
    const apiCalls = [];
    let tickFn = null;
    const win = {
      document,
      window: null,
      Option: class { constructor(t, v) { this.text = t; this.value = v; } },
      Event: class { constructor(type) { this.type = type; } },
      CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
      File: class { constructor(parts, name, opts = {}) { this.name = name; this.type = opts.type || 'image/png'; } },
      FileReader: class {
        readAsDataURL() {
          this.result = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
          setTimeout(() => this.onload?.(), 0);
        }
      },
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() {},
      setInterval: fn => { tickFn = fn; return 1; },
      clearInterval() {},
      setTimeout,
      clearTimeout
    };
    win.window = win;
    vm.runInNewContext(runnerCode, win);

    const questions = [
      { id: 401, title: 'MCQ 1', content: '1+1?', question_type: 'mcq', response_mode: 'mcq', stem_format: 'mcq', choices: ['ก. 1', 'ข. 2', 'ค. 3', 'ง. 4'] },
      { id: 402, title: 'Short 1', content: 'หา x', question_type: 'short_answer', response_mode: 'short', stem_format: 'short' },
      { id: 403, title: 'Subj 1', content: 'แสดงวิธีทำ', question_type: 'subjective', response_mode: 'freehand', stem_format: 'freehand', has_rubric: false }
    ];

    win.StemFocusRunner.launchSet({
      set: { title: 'Exam Batch Parity Set', runner_mode: 'exam', duration_min: 1 },
      questions,
      api: async (url, opts) => {
        const bodyObj = opts?.body && typeof opts.body === 'string' ? JSON.parse(opts.body) : null;
        apiCalls.push({ url, body: bodyObj });
        if (url === '/sets/submit-batch') {
          return {
            ok: true,
            summary: { total: 3, correct: 1, partial: 1, incorrect: 0, unanswered: 1, score_obtained: 1.65, score_max: 3 },
            results: {
              '401': { ok: true, is_correct: true, verdict: 'correct', score: 1, error_tags: [], feedback_th: 'ถูกต้อง' },
              '402': {
                ok: true,
                is_correct: false,
                verdict: 'partial',
                score: 0.65,
                resolved_at_step: 4,
                tokens_used: 120,
                error_tags: ['unit_or_dimension_error'],
                error_tag_labels: ['หน่วยหรือมิติผิดพลาด'],
                feedback_th: 'ตัวเลขถูกแต่ลืมใส่หน่วย m/s',
                rubric_steps: [{ step: 'หน่วย', status: 'incorrect', note: 'ขาด m/s' }]
              },
              '403': {
                ok: true,
                is_correct: false,
                verdict: 'partial',
                score: 0.5,
                resolved_at_step: 4,
                tokens_used: 150,
                error_tags: ['boundary_or_condition_missed'],
                error_tag_labels: ['ลืมเงื่อนไข / ขอบเขตคำตอบ'],
                feedback_th: 'แนวคิดดีแต่ขาดกรณีขอบเขต',
                rubric_steps: []
              }
            }
          };
        }
        throw new Error(`Unexpected sequential API call in exam mode: ${url}`);
      },
      requestOptions: (method, payload) => ({ method, body: JSON.stringify(payload) })
    });

    const dialog = body.children[0];
    // Answer Q1 (MCQ -> ข)
    const choiceBtns = dialog.querySelectorAll('.fr-choice');
    choiceBtns[1].click();

    // Move to Q2 (short_answer) and type '12'
    dialog.querySelectorAll('.fr-nav-btn')[1].click();
    const shortInput = dialog.querySelector('.fr-short-input');
    shortInput.value = '12';
    shortInput.dispatchEvent({ type: 'input' });

    // Move to Q3 (subjective) and type text in textarea (NO canvas ink!)
    dialog.querySelectorAll('.fr-nav-btn')[1].click();
    const ta = dialog.querySelector('textarea');
    assert.ok(ta, 'Exam mode subjective question must also expose textarea');
    ta.value = 'แสดงวิธีทำในโหมดสอบจับเวลา';
    ta.dispatchEvent({ type: 'input' });

    // Trigger auto-timeout by ticking down 60 seconds
    for (let i = 0; i < 60; i++) tickFn();
    await new Promise(r => setTimeout(r, 40));

    assert.equal(apiCalls.length, 1, 'Exam auto-timeout submitFullExam MUST send exactly 1 batch request (not N sequential calls)');
    assert.equal(apiCalls[0].url, '/sets/submit-batch');
    assert.equal(apiCalls[0].body.items.length, 3);
    const subjItem = apiCalls[0].body.items.find(it => it.question_id === 403);
    assert.equal(subjItem.answer, 'แสดงวิธีทำในโหมดสอบจับเวลา', 'Batch payload must carry written text for subjective without canvas ink');

    // Summary screen must display partial verdict, error tags, and feedback_th!
    const summaryText = dialog.querySelector('.fr-summary').allText();
    assert.ok(summaryText.includes('หน่วยหรือมิติผิดพลาด'), 'Exam summary must preserve error_tags/error_tag_labels');
    assert.ok(summaryText.includes('ตัวเลขถูกแต่ลืมใส่หน่วย m/s'), 'Exam summary must preserve feedback_th');
    assert.ok(summaryText.includes('แนวคิดดีแต่ขาดกรณีขอบเขต'), 'Exam summary must preserve subjective feedback_th');
  }
});
