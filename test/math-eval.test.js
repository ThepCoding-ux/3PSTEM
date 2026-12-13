const test = require('node:test');
const assert = require('node:assert/strict');
const mathEval = require('../public/js/math-eval');

test('StemMathEval compiles and evaluates arithmetic, precedence, trig, exponential and multivariable functions', () => {
  // Precedence & right-associative exponent
  assert.equal(mathEval.compile('-x^2')({ x: 3 }), -9);
  assert.equal(mathEval.compile('(-x)^2')({ x: 3 }), 9);
  assert.equal(mathEval.compile('2^-3')(), 0.125);
  assert.equal(mathEval.compile('2^3^2')(), 512);

  // Two-variable surface & parameters
  const surface = mathEval.compile('a*sin(x)*cos(y) + 0.5*(x^2 - y^2)');
  const expected = 2 * Math.sin(1.2) * Math.cos(0.4) + 0.5 * (1.44 - 0.16);
  assert.ok(Math.abs(surface({ a: 2, x: 1.2, y: 0.4 }) - expected) < 1e-12);

  // Multi-arg & log functions
  assert.equal(mathEval.compile('pow(3, 4)')(), 81);
  assert.equal(mathEval.compile('min(4, -2, 7)')(), -2);
  assert.equal(mathEval.compile('max(4, -2, 7)')(), 7);
  assert.ok(Math.abs(mathEval.compile('ln(e^3)')() - 3) < 1e-12);
  assert.ok(Math.abs(mathEval.compile('log(100, 10)')() - 2) < 1e-12);
});

test('StemMathEval computes 1D derivative, 2D gradient, definite integral and clean LaTeX', () => {
  const cube = mathEval.compile('x^3');
  assert.ok(Math.abs(mathEval.derivative1D(cube, 2) - 12) < 1e-4);

  const bowl = mathEval.compile('x^2 + 3*y');
  const grad = mathEval.gradient2D(bowl, 2, 1);
  assert.equal(grad.z, 7);
  assert.ok(Math.abs(grad.dx - 4) < 1e-6);
  assert.ok(Math.abs(grad.dy - 3) < 1e-6);
  assert.ok(Math.abs(grad.mag - 5) < 1e-6);

  const sq = mathEval.compile('x^2');
  assert.ok(Math.abs(mathEval.integrate1D(sq, 0, 3) - 9) < 1e-5);

  const tex = mathEval.toLatex('2*sin(x) + sqrt(x^2 + pi)');
  assert.match(tex, /\\sin/);
  assert.match(tex, /\\sqrt\{/);
  assert.match(tex, /\\pi/);
});

test('StemMathEval rejects unsafe identifiers, empty expressions, unbalanced parens and overflows', () => {
  for (const bad of [
    '',
    '   ',
    'window.location',
    'process.exit(1)',
    'eval("1")',
    'sin(x',
    'sin()',
    '2 x',
    'x + '.repeat(80)
  ]) {
    const attempt = mathEval.tryCompile(bad);
    assert.equal(attempt.ok, false, `Expected failure for: ${bad}`);
  }
});
