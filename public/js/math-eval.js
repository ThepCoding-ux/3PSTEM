(function (host) {
  const MAX_LEN = 200;
  const SAFE_CHARS = /^[A-Za-z0-9_+\-*/^().,\s]+$/;

  const CONSTANTS = Object.freeze({
    pi: Math.PI,
    PI: Math.PI,
    e: Math.E,
    E: Math.E
  });

  const VAR_NAMES = new Set(['x', 'y', 't', 'a', 'b', 'c', 'k', 'm', 'n', 'p', 'q', 'r', 'theta']);

  const FUNCTIONS = Object.freeze({
    sin: [1, 1, x => Math.sin(x)],
    cos: [1, 1, x => Math.cos(x)],
    tan: [1, 1, x => Math.tan(x)],
    asin: [1, 1, x => Math.asin(x)],
    acos: [1, 1, x => Math.acos(x)],
    atan: [1, 1, x => Math.atan(x)],
    sinh: [1, 1, x => Math.sinh(x)],
    cosh: [1, 1, x => Math.cosh(x)],
    tanh: [1, 1, x => Math.tanh(x)],
    exp: [1, 1, x => Math.exp(x)],
    ln: [1, 1, x => Math.log(x)],
    log: [1, 2, (x, base) => (base === undefined ? Math.log(x) : Math.log(x) / Math.log(base))],
    sqrt: [1, 1, x => Math.sqrt(x)],
    abs: [1, 1, x => Math.abs(x)],
    pow: [2, 2, (a, b) => Math.pow(a, b)],
    min: [1, 8, (...args) => Math.min(...args)],
    max: [1, 8, (...args) => Math.max(...args)],
    floor: [1, 1, x => Math.floor(x)],
    ceil: [1, 1, x => Math.ceil(x)],
    sign: [1, 1, x => Math.sign(x)]
  });

  function tokenize(expr, extraVariables = []) {
    if (typeof expr !== 'string') throw new Error('Expression must be a string');
    const trimmed = expr.trim();
    if (!trimmed || trimmed.length > MAX_LEN) throw new Error('Expression length out of bounds');
    if (!SAFE_CHARS.test(trimmed)) throw new Error('Expression contains unsupported characters');

    const tokens = [];
    let i = 0;
    while (i < trimmed.length) {
      const ch = trimmed[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (/[0-9.]/.test(ch)) {
        const match = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(trimmed.slice(i));
        if (!match) throw new Error('Malformed number near position ' + i);
        const value = Number(match[0]);
        if (!Number.isFinite(value)) throw new Error('Non-finite number literal');
        tokens.push({ type: 'num', value });
        i += match[0].length;
        continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        const match = /^[A-Za-z_][A-Za-z0-9_]*/.exec(trimmed.slice(i));
        const name = match[0];
        if (!Object.hasOwn(CONSTANTS, name) && !VAR_NAMES.has(name) && !extraVariables.includes(name) && !Object.hasOwn(FUNCTIONS, name)) {
          throw new Error('Unknown identifier: ' + name);
        }
        tokens.push({ type: 'id', value: name });
        i += name.length;
        continue;
      }
      if ('+-*/^(),'.includes(ch)) {
        tokens.push({ type: 'op', value: ch });
        i++;
        continue;
      }
      throw new Error('Unexpected character: ' + ch);
    }
    return tokens;
  }

  function parseAst(tokens) {
    let pos = 0;
    const peek = () => tokens[pos] || null;
    const consume = () => tokens[pos++] || null;

    function parseExpr() {
      return parseAddSub();
    }

    function parseAddSub() {
      let node = parseMulDiv();
      while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseMulDiv();
        node = { kind: 'bin', op, left: node, right };
      }
      return node;
    }

    function parseMulDiv() {
      let node = parseUnary();
      while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
        const op = consume().value;
        const right = parseUnary();
        node = { kind: 'bin', op, left: node, right };
      }
      return node;
    }

    function parseUnary() {
      if (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const arg = parseUnary();
        return op === '+' ? arg : { kind: 'neg', arg };
      }
      return parsePower();
    }

    function parsePower() {
      const base = parsePrimary();
      if (peek() && peek().type === 'op' && peek().value === '^') {
        consume();
        const exp = parseUnary();
        return { kind: 'pow', base, exp };
      }
      return base;
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error('Unexpected end of expression');
      if (tok.type === 'num') {
        consume();
        return { kind: 'num', value: tok.value };
      }
      if (tok.type === 'op' && tok.value === '(') {
        consume();
        const inner = parseExpr();
        const close = consume();
        if (!close || close.type !== 'op' || close.value !== ')') throw new Error('Missing closing parenthesis');
        return inner;
      }
      if (tok.type === 'id') {
        consume();
        const name = tok.value;
        if (peek() && peek().type === 'op' && peek().value === '(') {
          if (!Object.hasOwn(FUNCTIONS, name)) throw new Error('Identifier is not callable: ' + name);
          consume();
          const args = [];
          if (peek() && peek().type === 'op' && peek().value === ')') {
            throw new Error('Function requires arguments: ' + name);
          }
          while (true) {
            args.push(parseExpr());
            const next = peek();
            if (next && next.type === 'op' && next.value === ',') {
              consume();
              continue;
            }
            if (next && next.type === 'op' && next.value === ')') {
              consume();
              break;
            }
            throw new Error('Expected "," or ")" after function argument');
          }
          const [minArgs, maxArgs] = FUNCTIONS[name];
          if (args.length < minArgs || args.length > maxArgs) {
            throw new Error(`Function ${name} expects ${minArgs}..${maxArgs} args`);
          }
          return { kind: 'call', name, args };
        }
        if (Object.hasOwn(FUNCTIONS, name)) {
          throw new Error('Function missing parenthesis: ' + name);
        }
        if (Object.hasOwn(CONSTANTS, name)) {
          return { kind: 'num', value: CONSTANTS[name] };
        }
        return { kind: 'var', name };
      }
      throw new Error('Unexpected token: ' + tok.value);
    }

    const ast = parseExpr();
    if (pos !== tokens.length) throw new Error('Unexpected trailing token');
    return ast;
  }

  function evalAst(node, vars) {
    switch (node.kind) {
      case 'num': return node.value;
      case 'var': {
        const val = vars && Object.hasOwn(vars, node.name) ? Number(vars[node.name]) : 0;
        return Number.isFinite(val) ? val : NaN;
      }
      case 'neg': return -evalAst(node.arg, vars);
      case 'pow': return Math.pow(evalAst(node.base, vars), evalAst(node.exp, vars));
      case 'bin': {
        const l = evalAst(node.left, vars);
        const r = evalAst(node.right, vars);
        if (node.op === '+') return l + r;
        if (node.op === '-') return l - r;
        if (node.op === '*') return l * r;
        return r === 0 ? NaN : l / r;
      }
      case 'call': {
        const fn = FUNCTIONS[node.name][2];
        const evaluated = node.args.map(arg => evalAst(arg, vars));
        if (evaluated.some(v => !Number.isFinite(v))) return NaN;
        const out = fn(...evaluated);
        return Number.isFinite(out) ? out : NaN;
      }
      default: return NaN;
    }
  }

  function compile(expr, extraVariables = []) {
    const ast = parseAst(tokenize(expr, extraVariables));
    return function evaluate(vars = {}) {
      const value = evalAst(ast, vars);
      return Number.isFinite(value) ? value : NaN;
    };
  }

  function tryCompile(expr) {
    try {
      const fn = compile(expr);
      return { ok: true, fn };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  }

  function derivative1D(fn, x, vars = {}, h = 1e-4) {
    const step = Number.isFinite(h) && h > 0 ? h : 1e-4;
    const fPlus = fn({ ...vars, x: x + step });
    const fMinus = fn({ ...vars, x: x - step });
    if (!Number.isFinite(fPlus) || !Number.isFinite(fMinus)) return NaN;
    return (fPlus - fMinus) / (2 * step);
  }

  function gradient2D(fn, x, y, vars = {}, h = 1e-4) {
    const step = Number.isFinite(h) && h > 0 ? h : 1e-4;
    const z = fn({ ...vars, x, y });
    const dxPlus = fn({ ...vars, x: x + step, y });
    const dxMinus = fn({ ...vars, x: x - step, y });
    const dyPlus = fn({ ...vars, x, y: y + step });
    const dyMinus = fn({ ...vars, x, y: y - step });
    const dx = Number.isFinite(dxPlus) && Number.isFinite(dxMinus) ? (dxPlus - dxMinus) / (2 * step) : NaN;
    const dy = Number.isFinite(dyPlus) && Number.isFinite(dyMinus) ? (dyPlus - dyMinus) / (2 * step) : NaN;
    const mag = Number.isFinite(dx) && Number.isFinite(dy) ? Math.hypot(dx, dy) : NaN;
    return { z, dx, dy, mag };
  }

  function integrate1D(fn, a, b, vars = {}, steps = 120) {
    if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
    if (a === b) return 0;
    const n = Math.max(4, (Math.round(steps / 2) || 60) * 2);
    const h = (b - a) / n;
    let sum = 0;
    let validSamples = 0;
    for (let i = 0; i <= n; i++) {
      const xi = a + i * h;
      const val = fn({ ...vars, x: xi });
      if (!Number.isFinite(val)) continue;
      validSamples++;
      const coeff = (i === 0 || i === n) ? 1 : (i % 2 === 1 ? 4 : 2);
      sum += coeff * val;
    }
    if (validSamples < 3) return NaN;
    return (h / 3) * sum;
  }

  function toLatex(expr) {
    let text = String(expr || '').trim();
    if (!text) return '';
    text = text
      .replace(/\bpi\b|\bPI\b/g, '\\pi ')
      .replace(/\btheta\b/g, '\\theta ')
      .replace(/\bsqrt\s*\(([^()]+)\)/g, '\\sqrt{$1}')
      .replace(/\b(asin|acos|atan|sinh|cosh|tanh|sin|cos|tan|exp|ln|log)\b/g, '\\$1')
      .replace(/\*/g, ' \\cdot ')
      .replace(/\^(\([^()]+\)|[A-Za-z0-9_.]+)/g, (_, exp) => {
        const clean = exp.startsWith('(') && exp.endsWith(')') ? exp.slice(1, -1) : exp;
        return '^{' + clean + '}';
      });
    return text.replace(/\s+/g, ' ').trim();
  }

  const api = { compile, tryCompile, derivative1D, gradient2D, integrate1D, toLatex };
  host.StemMathEval = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
