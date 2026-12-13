/* Delimiters are parsed on source text. Formatting never runs over generated KaTeX HTML. */
(function (host) {
  const pattern = /\\[$]|`[^`\n]+`|\$\$([\s\S]{1,12000}?)\$\$|\$([^$\n]{1,4000}?)\$/g;

  function escape(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[character]));
  }

  function renderEquation(source, expression, displayMode) {
    try {
      if (host.katex) return host.katex.renderToString(expression.trim(), {
        displayMode, trust: false, throwOnError: false, maxExpand: 200, maxSize: 30
      });
    } catch {}
    return '<code class="stem-math-fallback">' + escape(source) + '</code>';
  }

  function render(value, prose = escape) {
    const source = String(value ?? '');
    let html = '';
    let offset = 0;
    for (const match of source.matchAll(pattern)) {
      html += prose(escape(source.slice(offset, match.index)));
      if (match[0] === '\\$') html += '$';
      else if (match[0][0] === '`') html += '<code>' + escape(match[0].slice(1, -1)) + '</code>';
      else html += renderEquation(match[0], match[1] ?? match[2], match[1] !== undefined);
      offset = match.index + match[0].length;
    }
    return html + prose(escape(source.slice(offset)));
  }

  function protectDisplay(value, buildHtml) {
    const equations = [];
    const source = String(value ?? '').replace(/[\uE000\uE001]/g, '');
    const text = source.replace(pattern, (token, display) => {
      if (display === undefined) return token;
      const index = equations.push(renderEquation(token, display, true)) - 1;
      return '\uE000' + index + '\uE001';
    });
    return buildHtml(text).replace(/\uE000(\d+)\uE001/g, (_, index) => equations[Number(index)]);
  }

  host.StemMath = { escape, render, protectDisplay };
})(globalThis);
