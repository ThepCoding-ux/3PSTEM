(function (root) {
  'use strict';

  const SKIP_SELECTOR = '.katex, .katex-mathml, .katex-html, code, pre, svg, script, style';
  const MATH_TOKEN_RE = /(<span\b[^>]*class="[^"]*\bkatex\b[^"]*"[^>]*>[\s\S]*?<\/span>|\$\$[\s\S]{1,12000}?\$\$|\$[^$\n]{1,4000}?\$|\\\([\s\S]{1,4000}?\\\)|\\\[[\s\S]{1,12000}?\\\])/g;

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function hasThaiChars(text) {
    return /[\u0E00-\u0E7F]/.test(String(text || ''));
  }

  function segmentThaiText(text) {
    const src = String(text ?? '');
    if (!src || !hasThaiChars(src)) return src;
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      try {
        const segmenter = new Intl.Segmenter('th', { granularity: 'word' });
        const tokens = [];
        for (const part of segmenter.segment(src)) {
          tokens.push(part.segment);
        }
        return tokens.reduce(function (acc, tok, idx) {
          if (idx === 0) return tok;
          const prev = tokens[idx - 1];
          const prevThai = hasThaiChars(prev);
          const curThai = hasThaiChars(tok);
          if (prevThai && curThai && prev.trim() && tok.trim()) {
            return acc + ' ' + tok;
          }
          return acc + tok;
        }, '');
      } catch {}
    }
    return src;
  }

  function shouldSkipElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (typeof el.matches === 'function') {
      try { if (el.matches(SKIP_SELECTOR)) return true; } catch {}
    }
    const tag = String(el.tagName || '').toUpperCase();
    if (tag === 'CODE' || tag === 'PRE' || tag === 'SVG' || tag === 'SCRIPT' || tag === 'STYLE') {
      return true;
    }
    if (el.classList && typeof el.classList.contains === 'function') {
      if (el.classList.contains('katex') || el.classList.contains('katex-mathml') || el.classList.contains('katex-html')) {
        return true;
      }
    }
    return false;
  }

  function walkAndSegment(node, enabled) {
    if (!node) return;
    if (node.nodeType === 3) {
      if (enabled) {
        if (node.__origThaiText === undefined) node.__origThaiText = node.nodeValue || '';
        if (hasThaiChars(node.__origThaiText)) {
          node.nodeValue = segmentThaiText(node.__origThaiText);
        }
      } else if (node.__origThaiText !== undefined) {
        node.nodeValue = node.__origThaiText;
      }
      return;
    }
    if (node.nodeType === 1) {
      if (shouldSkipElement(node)) return;
      const children = node.childNodes || [];
      for (let i = 0; i < children.length; i++) {
        walkAndSegment(children[i], enabled);
      }
    }
  }

  function segmentThaiElement(rootEl, options) {
    const enabled = options && typeof options.enabled === 'boolean' ? options.enabled : true;
    if (!rootEl) return false;
    walkAndSegment(rootEl, enabled);
    return true;
  }

  function segmentThaiPreservingMath(input, options) {
    const escape = Boolean(options && options.escapeHtml);
    const src = String(input ?? '');
    if (!src) return '';
    let out = '';
    let last = 0;
    MATH_TOKEN_RE.lastIndex = 0;
    let m;
    while ((m = MATH_TOKEN_RE.exec(src)) !== null) {
      const prose = src.slice(last, m.index);
      const seg = segmentThaiText(prose);
      out += escape ? escapeHtml(seg) : seg;
      out += m[0];
      last = m.index + m[0].length;
    }
    const tail = src.slice(last);
    const tailSeg = segmentThaiText(tail);
    out += escape ? escapeHtml(tailSeg) : tailSeg;
    return out;
  }

  function extractSpeakableThaiText(raw) {
    return String(raw ?? '')
      .replace(/<span\b[^>]*class="[^"]*\bkatex-html\b[^"]*"[^>]*>[\s\S]*?<\/span>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\$\$([\s\S]*?)\$\$/g, ' สมการ ')
      .replace(/\$([^$\n]+)\$/g, ' สมการ ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function speakThai(rawText, options) {
    const opts = options || {};
    const synth = opts.speechSynthesis !== undefined
      ? opts.speechSynthesis
      : (typeof root !== 'undefined' && root.speechSynthesis ? root.speechSynthesis : null);
    const UtterCtor = opts.SpeechSynthesisUtterance !== undefined
      ? opts.SpeechSynthesisUtterance
      : (typeof root !== 'undefined' && root.SpeechSynthesisUtterance ? root.SpeechSynthesisUtterance : null);

    if (!synth || typeof synth.speak !== 'function' || typeof UtterCtor !== 'function') {
      return { ok: false, supported: false, reason: 'SPEECH_SYNTHESIS_UNAVAILABLE' };
    }
    const text = extractSpeakableThaiText(rawText);
    if (!text) return { ok: false, supported: true, reason: 'EMPTY_TEXT' };
    try {
      if (typeof synth.cancel === 'function') synth.cancel();
      const utter = new UtterCtor(text);
      utter.lang = opts.lang || 'th-TH';
      utter.rate = Number.isFinite(Number(opts.rate)) ? Number(opts.rate) : 0.95;
      if (typeof opts.onEnd === 'function') utter.onend = opts.onEnd;
      if (typeof opts.onError === 'function') utter.onerror = opts.onError;
      synth.speak(utter);
      return { ok: true, supported: true, lang: utter.lang, text: text };
    } catch (err) {
      return { ok: false, supported: true, reason: err && err.message ? err.message : 'SPEECH_ERROR' };
    }
  }

  function stopSpeaking(options) {
    const opts = options || {};
    const synth = opts.speechSynthesis !== undefined
      ? opts.speechSynthesis
      : (typeof root !== 'undefined' && root.speechSynthesis ? root.speechSynthesis : null);
    if (synth && typeof synth.cancel === 'function') {
      try { synth.cancel(); } catch {}
      return true;
    }
    return false;
  }

  const api = {
    segmentThaiText,
    segmentThaiElement,
    segmentThaiPreservingMath,
    extractSpeakableThaiText,
    speakThai,
    stopSpeaking
  };

  if (root) root.StemThaiReader = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
