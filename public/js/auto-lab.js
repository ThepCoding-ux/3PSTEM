/* Deterministic Zero-Token Question -> Tool Lab Hydrator for 3PSTEM */
(function (host) {
  function normalizeLatexToEval(raw) {
    let s = String(raw || '').trim();
    s = s.replace(/\\dfrac|\\tfrac|\\frac/g, '\\frac');
    // Convert up to 2 nested \frac{a}{b} -> (a)/(b)
    for (let pass = 0; pass < 3; pass++) {
      s = s.replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '(($1)/($2))');
    }
    s = s.replace(/\\sqrt\s*\{([^{}]+)\}/g, 'sqrt($1)');
    s = s.replace(/\\(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|ln|log|exp|abs|min|max|floor|ceil|sign)\b/g, '$1');
    s = s.replace(/\\pi\b/g, 'pi').replace(/\\theta\b/g, 'theta');
    s = s.replace(/\\left|\\right|\\cdot|\\times/g, m => (m === '\\cdot' || m === '\\times' ? '*' : ''));
    s = s.replace(/\^\{([^{}]+)\}/g, '^($1)');
    s = s.replace(/\{([^{}]+)\}/g, '($1)');
    s = s.replace(/\$([^$]+)\$/g, '$1');
    // Implicit multiplication: 2x -> 2*x, a(x) -> a*(x), x(y) -> x*(y), )( -> )*(
    s = s.replace(/(\d)\s*([A-Za-z(])/g, '$1*$2');
    s = s.replace(/\)\s*([A-Za-z0-9(])/g, ')*$1');
    s = s.replace(/\b([a-cf-zA-Z])\s*\(/g, (m, v) => {
      if (['e', 'pi'].includes(v)) return `${v}*(`;
      return `${v}(`;
    });
    // Single-letter product like ax or bx or kx (skip known function/constant prefixes)
    s = s.replace(/\b([abckmpq])\s*([xy])\b/g, '$1*$2');
    s = s.replace(/\s+/g, ' ').trim();
    return s;
  }

  function extractExpressionsFromContent(content) {
    const src = String(content || '');
    const exprs = [];
    const seen = new Set();

    const tryPush = (candidate, label) => {
      const cleaned = normalizeLatexToEval(candidate).replace(/[,.;:?]+$/, '').trim();
      if (!cleaned || cleaned.length > 140 || cleaned === 'x') return;
      if (!/[xy]/.test(cleaned)) return;
      if (host.StemMathEval && !host.StemMathEval.tryCompile(cleaned).ok) return;
      if (!seen.has(cleaned)) {
        seen.add(cleaned);
        exprs.push({ expr: cleaned, label: label || cleaned });
      }
    };

    // Match explicit f(x)=..., g(x)=..., y=... inside or outside $...$
    for (const m of src.matchAll(/(?:[fgph]\s*\(\s*x\s*\)|y)\s*=\s*([^\n$,;]+)/gi)) {
      const lhs = m[0].split('=')[0].trim().replace(/\s+/g, '');
      const label = /\(x\)$/i.test(lhs) ? lhs : (lhs === 'y' ? 'y' : `${lhs}(x)`);
      tryPush(m[1], label);
      if (exprs.length >= 3) break;
    }

    // Match quadratic / trig / exp expressions inside $...$ when no y=... found
    if (!exprs.length) {
      for (const m of src.matchAll(/\$([^$\n]{3,100})\$/g)) {
        const inner = m[1].trim();
        if (inner.includes('=')) {
          const [lhs, rhs] = inner.split('=');
          if (rhs && rhs.trim() === '0' && lhs.includes('x') && !lhs.includes('y')) {
            tryPush(lhs, 'L(x)');
          } else if (rhs && /\by\b/.test(lhs) && !/\by\b/.test(rhs)) {
            tryPush(rhs, 'f(x)');
          }
        } else if (/\bx\b/.test(inner) && /[+\-*^]/.test(inner)) {
          tryPush(inner, 'f(x)');
        }
        if (exprs.length >= 2) break;
      }
    }

    return exprs;
  }

  function inferParamsForExprs(exprs) {
    const joined = exprs.map(e => e.expr).join(' ');
    const found = [];
    for (const name of ['a', 'b', 'c', 'k']) {
      if (new RegExp(`\\b${name}\\b`).test(joined)) {
        found.push({ name, min: -5, max: 5, step: 0.25, value: 1, label: `พารามิเตอร์ ${name}` });
      }
    }
    return found;
  }

  function buildCustomGraphSpec(exprInput, title = 'Custom Function Plotter') {
    const raw = String(exprInput || '').trim();
    const cleaned = normalizeLatexToEval(raw.replace(/^(?:y|[fg]\(x\))\s*=\s*/i, ''));
    if (host.StemMathEval && !host.StemMathEval.tryCompile(cleaned).ok) return null;
    const params = inferParamsForExprs([{ expr: cleaned }]);
    return {
      title,
      functions: [{ expr: cleaned, label: 'f(x)', color: '#2dd4bf' }],
      params,
      xDomain: [-8, 8],
      yDomain: [-6, 6]
    };
  }

  function starterForChapter(chapterId, preferredRenderer = '') {
    const chList = host.StemStarterLabs?.forChapter?.(chapterId) || [];
    if (preferredRenderer) {
      const hit = chList.find(l => l.renderer === preferredRenderer);
      if (hit) return hit;
    }
    if (chList.length) return chList[0];
    const all = host.StemStarterLabs?.LABS || [];
    if (preferredRenderer) {
      const hitAll = all.find(l => l.renderer === preferredRenderer);
      if (hitAll) return hitAll;
    }
    return all[0] || null;
  }

  function inferForQuestion(q = {}) {
    const text = `${q.title || ''}\n${q.content || ''}`;
    const low = text.toLowerCase();
    const ch = String(q.stem_chapter_id || '');
    const sub = String(q.stem_subject_id || '');
    const title = String(q.title || 'เครื่องมือทด 3PSTEM').slice(0, 80);

    // 1. Physics electricity -> Circuit Simulator
    if (ch === 'physics.electricity' || /circuit|resistor|voltage|capacitor|ohm|ammeter|วงจรไฟฟ้า/i.test(low)) {
      const starter = starterForChapter('physics.electricity', 'circuit_sim');
      if (starter) return { renderer: starter.renderer, spec: starter.spec, label: 'กระดานวงจรไฟฟ้า (Circuit Sim)', isAutoTool: true, extractedExprs: [] };
    }

    // 2. Physics optics / wave / SHM / projectile
    if (ch === 'physics.waves' || ch === 'physics.mechanics' || /wave|optics|lens|projectile|harmonic|คลื่น|แสง|โปรเจกไทล์/i.test(low)) {
      const starter = starterForChapter(ch || 'physics.waves', 'optics_wave');
      if (starter) return { renderer: starter.renderer, spec: starter.spec, label: 'ห้องจำลองฟิสิกส์ (Sim)', isAutoTool: true, extractedExprs: [] };
    }

    // 3. Chemistry -> Interactive Chemistry Lab or 3D Molecules
    if (/vsepr|molecular\s*geometry|tetrahedral|octahedral|bond\s*angle|lone\s*pair|รูปร่างโมเลกุล|มุมพันธะ|คู่โดดเดี่ยว/i.test(low)) {
      return { renderer: 'threejs', spec: { title, scene: 'molecules', molecule: 'CH4' }, label: 'โมเลกุล 3 มิติ (CPK & VSEPR)', isAutoTool: true, extractedExprs: [] };
    }
    if (sub === 'chemistry' || ch === 'chemistry.reactions' || /titrat|\bph\b|pka|buffer|equilibri|le\s*chatelier|kinetics|rate\s*law|half[\s-]?life|activation\s*energy|stoichiometr|limiting\s*reagent|precipitat|ไทเทรต|สมดุลเคมี|อัตราการเกิดปฏิกิริยา|สารกำหนดปริมาณ|กรด[-–]?เบส|บัฟเฟอร์/i.test(low)) {
      let chemMode = 'titration';
      if (/equilibri|le\s*chatelier|สมดุลเคมี|เลอชาเตอลิเยร์/i.test(low)) chemMode = 'equilibrium';
      else if (/kinetics|rate\s*law|half[\s-]?life|activation\s*energy|อัตราการเกิดปฏิกิริยา|ครึ่งชีวิต|พลังงานก่อกัมมันต์/i.test(low)) chemMode = 'kinetics';
      else if (/stoichiometr|limiting\s*reagent|precipitat|mix|สารกำหนดปริมาณ|ตกตะกอน|ปริมาณสัมพันธ์|ผสมสาร/i.test(low)) chemMode = 'mixing';
      const starter = (host.StemStarterLabs?.forChapter?.('chemistry.reactions') || []).find(l => l.renderer === 'chem_lab' && l.spec?.mode === chemMode);
      return {
        renderer: 'chem_lab',
        spec: starter ? starter.spec : { title, mode: chemMode, params: {} },
        label: 'ห้องทดลองเคมี (Chem Lab)',
        isAutoTool: true,
        extractedExprs: []
      };
    }

    // 4. Biology pathway
    if (sub === 'biology' && !/ecology/.test(ch)) {
      const starter = starterForChapter(ch || 'biology.cell', 'pathway_canvas');
      if (starter) return { renderer: starter.renderer, spec: starter.spec, label: 'แผนผังชีววิทยา (Pathway)', isAutoTool: true, extractedExprs: [] };
    }

    // 5. 3D surface if multivariable or explicitly 3D calculus
    if (ch === 'math.calculus' && /3d|multivariable|partial|saddle|paraboloid|gradient|sin\(x\)\*cos\(y\)/i.test(low)) {
      const starter = starterForChapter('math.calculus', 'surface_3d');
      if (starter) return { renderer: 'surface_3d', spec: starter.spec, label: 'พื้นผิวสามมิติ', isAutoTool: true, extractedExprs: [] };
    }

    // 5. Try extracting real functions directly from the question text
    const extracted = extractExpressionsFromContent(q.content || '');
    if (extracted.length) {
      const params = inferParamsForExprs(extracted);
      return {
        renderer: 'graph_2d',
        label: `กราฟฟังก์ชันจากโจทย์ (${extracted.length} สมการ)`,
        isAutoTool: true,
        extractedExprs: extracted.map(e => e.expr),
        spec: {
          title,
          functions: extracted.map((f, idx) => ({
            expr: f.expr,
            label: f.label,
            color: ['#2dd4bf', '#38bdf8', '#e5a84b'][idx % 3]
          })),
          params,
          xDomain: [-8, 8],
          yDomain: [-6, 6]
        }
      };
    }

    // 6. Geometry interactive starter
    if (ch === 'math.geometry' || /\b(triangle|circle|chord|tangent|polygon|circumscribed|inscribed)\b|สามเหลี่ยม|วงกลม/i.test(low)) {
      const starter = starterForChapter('math.geometry', 'jsxgraph');
      if (starter) return { renderer: starter.renderer, spec: starter.spec, label: 'กระดานเรขาคณิต (Geometry)', isAutoTool: true, extractedExprs: [] };
    }

    // 7. Default Interactive 2D Grapher
    const fallbackStarter = starterForChapter(ch || 'math.algebra', 'graph_2d');
    if (fallbackStarter) {
      return { renderer: fallbackStarter.renderer, spec: fallbackStarter.spec, label: 'กราฟ 2 มิติ & พารามิเตอร์', isAutoTool: true, extractedExprs: [] };
    }
    return {
      renderer: 'graph_2d',
      label: 'กราฟ 2 มิติ (Scratch Grapher)',
      isAutoTool: true,
      extractedExprs: ['a*x^2 + b*x + c'],
      spec: {
        title: 'Interactive Function Plotter',
        functions: [{ expr: 'a*x^2 + b*x + c', label: 'f(x)', color: '#2dd4bf' }],
        params: [
          { name: 'a', min: -3, max: 3, step: 0.25, value: 1, label: 'a' },
          { name: 'b', min: -5, max: 5, step: 0.25, value: 0, label: 'b' },
          { name: 'c', min: -5, max: 5, step: 0.25, value: 0, label: 'c' }
        ],
        xDomain: [-6, 6],
        yDomain: [-6, 8]
      }
    };
  }

  host.StemAutoLab = {
    normalizeLatexToEval,
    extractExpressionsFromContent,
    buildCustomSpec: buildCustomGraphSpec,
    inferForQuestion
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
