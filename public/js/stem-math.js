/* Delimiters are parsed on source text. Formatting never runs over generated KaTeX HTML. */
(function (host) {
  const pattern = /\\[$]|`[^`\n]+`|\$\$([\s\S]{1,12000}?)\$\$|\$([^$\n]{1,4000}?)\$/g;
  const proseAutoMathPattern = /(?<![\w/.:-])(-?\d{1,3})\/(\d{1,3})(?![\w/.:-])|(?<![A-Za-z0-9_\\])sqrt\(\s*([0-9A-Za-z+\-*/^.\s]{1,24}?)\s*\)/g;

  function escape(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[character]));
  }

  function normalizeMathText(value) {
    let out = String(value ?? '').replace(/\r\n/g, '\n');
    out = out.replace(/\\\[([\s\S]{1,12000}?)\\\]/g, (_, inner) => '\n$$\n' + inner.trim() + '\n$$\n');
    out = out.replace(/\\\(([\s\S]{1,4000}?)\\\)/g, (_, inner) => '$' + inner.trim() + '$');
    // Unescape cn_k12-style \$...\$ math wrappers without breaking genuine currency \$100 ... \$200
    out = out.replace(/\\\$([^$\n]{1,1500}?)\\\$/g, (full, inner) => {
      const trimmed = inner.trim();
      if (!trimmed) return full;
      if (/^\d+(?:\.\d+)?\s+[a-z]{2,}/i.test(trimmed)) return full;
      const hasMathOps = /[\\^_{}=+\-*/<>()|]/.test(trimmed);
      if (!hasMathOps) {
        if (/^[A-Za-z0-9.,\s]+$/.test(trimmed) && (trimmed.match(/[A-Za-z]{3,}/g) || []).length <= 2) {
          return '$' + trimmed + '$';
        }
        return full;
      }
      return '$' + trimmed + '$';
    });
    // Promote multi-line single-dollar LaTeX blocks (e.g. AoPS choices block) to $$...$$
    out = out.replace(/(^|[^\\])\$(?!\$)([^$\n]*\n[^$]{1,2500}?)(?<!\\)\$(?!\$)/g, (full, lead, inner) => {
      if (inner.includes('\n\n') || !/[\\^_{}=]/.test(inner)) return full;
      return lead + '\n$$\n' + inner.trim() + '\n$$\n';
    });
    return out;
  }

  function formatInlineFractionsInMath(expr) {
    const src = String(expr || '');
    if (!src.includes('/')) return src;
    return src.replace(/(^|[^\\{}\w.])(\d{1,3})\/(\d{1,3})(?![\w./}])/g, (full, prefix, num, den, offset) => {
      if (Number(den) === 0) return full;
      const before = src.slice(Math.max(0, offset - 28), offset);
      if (/\\(?:text|mathrm|textbf|textit)\s*\{[^}]*$/.test(before)) return full;
      return `${prefix}\\frac{${num}}{${den}}`;
    });
  }

  function renderEquation(source, expression, displayMode) {
    try {
      const expr = formatInlineFractionsInMath(expression.trim());
      if (host.katex) return host.katex.renderToString(expr, {
        displayMode, trust: false, throwOnError: false, maxExpand: 200, maxSize: 30
      });
    } catch {}
    return '<code class="stem-math-fallback">' + escape(source) + '</code>';
  }

  function renderProseSegment(rawSegment, prose) {
    if (!rawSegment) return '';
    if (!rawSegment.includes('/') && !rawSegment.includes('sqrt(')) {
      return prose(escape(rawSegment));
    }
    let out = '';
    let offset = 0;
    proseAutoMathPattern.lastIndex = 0;
    for (const match of rawSegment.matchAll(proseAutoMathPattern)) {
      const idx = match.index;
      const token = match[0];
      if (match[1] !== undefined) {
        const num = match[1];
        const den = match[2];
        const before = rawSegment.slice(Math.max(0, idx - 24), idx);
        const skipDateContext = /(?:วันที่|date|ปี|พ\.ศ\.|ค\.ศ\.|ข้อ(?:ที่)?|หน้า|ครั้งที่|ระดับ)\s*[:=]?\s*$/i.test(before);
        if (Number(den) === 0 || skipDateContext) continue;
        out += prose(escape(rawSegment.slice(offset, idx)));
        const neg = num.startsWith('-');
        const absNum = neg ? num.slice(1) : num;
        out += renderEquation(token, (neg ? '-' : '') + '\\frac{' + absNum + '}{' + den + '}', false);
        offset = idx + token.length;
      } else if (match[3] !== undefined) {
        out += prose(escape(rawSegment.slice(offset, idx)));
        out += renderEquation(token, '\\sqrt{' + match[3].trim() + '}', false);
        offset = idx + token.length;
      }
    }
    return out + prose(escape(rawSegment.slice(offset)));
  }

  function render(value, prose = escape) {
    const source = normalizeMathText(value);
    let html = '';
    let offset = 0;
    pattern.lastIndex = 0;
    for (const match of source.matchAll(pattern)) {
      html += renderProseSegment(source.slice(offset, match.index), prose);
      if (match[0] === '\\$') html += '$';
      else if (match[0][0] === '`') html += '<code>' + escape(match[0].slice(1, -1)) + '</code>';
      else html += renderEquation(match[0], match[1] ?? match[2], match[1] !== undefined);
      offset = match.index + match[0].length;
    }
    return html + renderProseSegment(source.slice(offset), prose);
  }

  function renderInto(target, value) {
    const doc = target.ownerDocument;
    const text = normalizeMathText(value);
    target.replaceChildren();
    function prose(value) {
      value.split('\n').forEach((line, index) => {
        if (index) target.append(doc.createElement('br'));
        if (line) target.append(doc.createTextNode(line));
      });
    }
    let offset = 0;
    for (const match of text.matchAll(new RegExp(pattern))) {
      prose(text.slice(offset, match.index));
      const [token, block, inline] = match;
      if (token === '\\$') target.append(doc.createTextNode('$'));
      else if (token.startsWith('`')) {
        const code = doc.createElement('code');
        code.textContent = token.slice(1, -1);
        target.append(code);
      } else {
        const math = doc.createElement(block !== undefined ? 'div' : 'span');
        math.textContent = token;
        try {
          host.katex?.render(formatInlineFractionsInMath((block ?? inline).trim()), math, {
            displayMode: block !== undefined, trust: false, throwOnError: false, maxExpand: 200, maxSize: 30
          });
        } catch { math.textContent = token; }
        target.append(math);
      }
      offset = match.index + token.length;
    }
    prose(text.slice(offset));
  }

  function protectDisplay(value, buildHtml) {
    const equations = [];
    const source = normalizeMathText(value).replace(/[\uE000\uE001]/g, '');
    pattern.lastIndex = 0;
    const text = source.replace(pattern, (token, display) => {
      if (display === undefined) return token;
      const index = equations.push(renderEquation(token, display, true)) - 1;
      return '\uE000' + index + '\uE001';
    });
    return buildHtml(text).replace(/\uE000(\d+)\uE001/g, (_, index) => equations[Number(index)]);
  }

  host.StemMath = { escape, render, renderInto, protectDisplay, normalizeMathText };
})(globalThis);
