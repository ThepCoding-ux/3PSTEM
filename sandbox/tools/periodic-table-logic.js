(function (host) {
  'use strict';

  const CATEGORIES = {
    alkali_metal: { label_th: 'โลหะแอลคาไล', dark: '#5b2c2e', cream: '#f8d7da', borderDark: '#f87171', borderCream: '#dc2626' },
    alkaline_earth: { label_th: 'โลหะแอลคาไลน์เอิร์ท', dark: '#5c4024', cream: '#fde8cc', borderDark: '#fbbf24', borderCream: '#d97706' },
    transition_metal: { label_th: 'โลหะแทรนซิชัน', dark: '#213a54', cream: '#dbeafe', borderDark: '#60a5fa', borderCream: '#2563eb' },
    post_transition: { label_th: 'โลหะหลังแทรนซิชัน', dark: '#26414a', cream: '#cffafe', borderDark: '#38bdf8', borderCream: '#0284c7' },
    metalloid: { label_th: 'กึ่งโลหะ', dark: '#1e463e', cream: '#ccf2ec', borderDark: '#2dd4bf', borderCream: '#0f766e' },
    nonmetal: { label_th: 'อโลหะ', dark: '#1f442d', cream: '#dcfce7', borderDark: '#4ade80', borderCream: '#15803d' },
    halogen: { label_th: 'แฮโลเจน', dark: '#3f305a', cream: '#ede9fe', borderDark: '#a78bfa', borderCream: '#6d28d9' },
    noble_gas: { label_th: 'แก๊สมีสกุล', dark: '#4f2b4b', cream: '#fce7f3', borderDark: '#f472b6', borderCream: '#be185d' },
    lanthanide: { label_th: 'แลนทาไนด์', dark: '#3b3720', cream: '#fef3c7', borderDark: '#facc15', borderCream: '#a16207' },
    actinide: { label_th: 'แอกทิไนด์', dark: '#4d2d37', cream: '#ffe4e6', borderDark: '#fb7185', borderCream: '#be123c' }
  };

  const HEATMAP_MODES = [
    { id: 'category', label_th: 'หมวดหมู่ธาตุ', unit: '' },
    { id: 'radius_pm', label_th: 'รัศมีอะตอม', unit: 'pm' },
    { id: 'ie1_kj', label_th: 'IE1', unit: 'kJ/mol' },
    { id: 'en_pauling', label_th: 'EN Pauling', unit: '' },
    { id: 'melt_k', label_th: 'จุดหลอมเหลว', unit: 'K' },
    { id: 'boil_k', label_th: 'จุดเดือด', unit: 'K' }
  ];

  function getPhaseAtTemperature(el, tempK) {
    if (!el || !Number.isFinite(Number(tempK))) return 'unknown';
    const t = Math.max(0, Number(tempK));
    const hasMelt = Number.isFinite(el.melt_k);
    const hasBoil = Number.isFinite(el.boil_k);
    if (!hasMelt && !hasBoil) return 'unknown';
    // Handle sublimation cases (e.g. Arsenic where boil_k < melt_k at 1 atm)
    if (hasMelt && hasBoil && el.boil_k < el.melt_k) {
      return t >= el.boil_k ? 'gas' : 'solid';
    }
    if (hasBoil && t >= el.boil_k) return 'gas';
    if (hasMelt && t >= el.melt_k) return 'liquid';
    if (hasMelt && t < el.melt_k) return 'solid';
    if (hasBoil && t < el.boil_k) return 'liquid';
    return 'unknown';
  }

  function computeHeatmapScale(elements, mode) {
    if (!mode || mode === 'category') return { mode: 'category', min: 0, max: 1 };
    let min = Infinity;
    let max = -Infinity;
    for (const el of elements || []) {
      const val = el?.[mode];
      if (Number.isFinite(val)) {
        if (val < min) min = val;
        if (val > max) max = val;
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
      return { mode, min: 0, max: 1 };
    }
    return { mode, min, max };
  }

  function lerp(a, b, t) {
    return Math.round(a + (b - a) * t);
  }

  function getElementHeatColor(el, mode, theme = 'dark', scale = null) {
    const isCream = theme === 'cream' || theme === 'light';
    if (!mode || mode === 'category') {
      const cat = CATEGORIES[el?.category] || CATEGORIES.transition_metal;
      return {
        bg: isCream ? cat.cream : cat.dark,
        border: isCream ? cat.borderCream : cat.borderDark,
        text: isCream ? '#1f1b16' : '#eef0f5',
        value: null
      };
    }
    const val = el?.[mode];
    if (!Number.isFinite(val)) {
      return {
        bg: isCream ? '#e7e2d9' : '#1a1f2b',
        border: isCream ? '#b8afa2' : '#3a4254',
        text: isCream ? '#6b6358' : '#7a8296',
        value: null
      };
    }
    const min = scale?.min ?? 0;
    const max = scale?.max ?? 1;
    const t = Math.max(0, Math.min(1, (val - min) / (max - min || 1)));
    // Teal -> Amber -> Coral scientific heatmap
    let rgb;
    if (t < 0.5) {
      const u = t * 2;
      rgb = isCream
        ? [lerp(204, 254, u), lerp(242, 232, u), lerp(236, 179, u)]
        : [lerp(18, 120, u), lerp(74, 92, u), lerp(82, 34, u)];
    } else {
      const u = (t - 0.5) * 2;
      rgb = isCream
        ? [lerp(254, 252, u), lerp(232, 165, u), lerp(179, 165, u)]
        : [lerp(120, 148, u), lerp(92, 46, u), lerp(34, 52, u)];
    }
    const borderRgb = isCream
      ? [lerp(15, 190, t), lerp(118, 40, t), lerp(110, 45, t)]
      : [lerp(45, 248, t), lerp(212, 113, t), lerp(191, 113, t)];
    return {
      bg: `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`,
      border: `rgb(${borderRgb[0]}, ${borderRgb[1]}, ${borderRgb[2]})`,
      text: isCream ? '#1f1b16' : '#f4f6fa',
      value: val
    };
  }

  function filterElements(elements, opts = {}) {
    const q = String(opts.query || '').trim().toLowerCase();
    const cat = String(opts.category || '').trim();
    const block = String(opts.block || '').trim();
    return (elements || []).filter(el => {
      if (cat && el.category !== cat) return false;
      if (block && el.block !== block) return false;
      if (!q) return true;
      return (
        String(el.z) === q ||
        el.symbol.toLowerCase().includes(q) ||
        el.name_en.toLowerCase().includes(q) ||
        el.name_th.toLowerCase().includes(q) ||
        el.uses_th.toLowerCase().includes(q)
      );
    });
  }

  const BOX_EDGES = [
    [0, 1], [1, 3], [3, 2], [2, 0],
    [4, 5], [5, 7], [7, 6], [6, 4],
    [0, 4], [1, 5], [2, 6], [3, 7]
  ];
  const cubeCorners = (sx = 1, sy = 1, sz = 1) => ([
    [-sx, -sy, -sz], [sx, -sy, -sz], [-sx, sy, -sz], [sx, sy, -sz],
    [-sx, -sy, sz], [sx, -sy, sz], [-sx, sy, sz], [sx, sy, sz]
  ]);

  function getCrystalLatticeSpec(crystalType) {
    const t = String(crystalType || 'Unknown').trim();
    if (t === 'SC') {
      return { type: 'SC', label_th: 'ลูกบาศก์อย่างง่าย (Simple Cubic)', box: cubeCorners(1, 1, 1), atoms: cubeCorners(1, 1, 1).map(p => ({ pos: p, role: 'corner' })), edges: BOX_EDGES };
    }
    if (t === 'BCC') {
      const atoms = cubeCorners(1, 1, 1).map(p => ({ pos: p, role: 'corner' }));
      atoms.push({ pos: [0, 0, 0], role: 'center' });
      const bonds = cubeCorners(1, 1, 1).map((_, i) => [i, 8]);
      return { type: 'BCC', label_th: 'ลูกบาศก์กลางตัว (Body-Centered Cubic)', box: cubeCorners(1, 1, 1), atoms, edges: BOX_EDGES, bonds };
    }
    if (t === 'FCC') {
      const atoms = cubeCorners(1, 1, 1).map(p => ({ pos: p, role: 'corner' }));
      const faces = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
      faces.forEach(p => atoms.push({ pos: p, role: 'face' }));
      return { type: 'FCC', label_th: 'ลูกบาศก์กลางหน้า (Face-Centered Cubic)', box: cubeCorners(1, 1, 1), atoms, edges: BOX_EDGES };
    }
    if (t === 'HCP' || t === 'Hexagonal') {
      const r = 1.2;
      const h = 1.05;
      const atoms = [];
      const edges = [];
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        atoms.push({ pos: [r * Math.cos(a), -h, r * Math.sin(a)], role: 'corner' });
      }
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        atoms.push({ pos: [r * Math.cos(a), h, r * Math.sin(a)], role: 'corner' });
      }
      atoms.push({ pos: [0, -h, 0], role: 'face' }, { pos: [0, h, 0], role: 'face' });
      for (let i = 0; i < 3; i++) {
        const a = (i * 2 * Math.PI) / 3 + Math.PI / 6;
        atoms.push({ pos: [r * 0.577 * Math.cos(a), 0, r * 0.577 * Math.sin(a)], role: 'center' });
      }
      for (let i = 0; i < 6; i++) {
        edges.push([i, (i + 1) % 6], [6 + i, 6 + ((i + 1) % 6)], [i, 6 + i]);
      }
      return { type: t, label_th: t === 'HCP' ? 'หกเหลี่ยมจัดเรียงชิด (HCP)' : 'ผลึกหกเหลี่ยม (Hexagonal)', box: null, atoms, edges };
    }
    if (t === 'Diamond') {
      const s = 1.05;
      const atoms = cubeCorners(s, s, s).map(p => ({ pos: p, role: 'corner' }));
      [[s, 0, 0], [-s, 0, 0], [0, s, 0], [0, -s, 0], [0, 0, s], [0, 0, -s]].forEach(p => atoms.push({ pos: p, role: 'face' }));
      const inner = [[-0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, 0.5, 0.5]].map(p => [p[0] * s, p[1] * s, p[2] * s]);
      inner.forEach(p => atoms.push({ pos: p, role: 'center' }));
      const bonds = [[14, 0], [14, 9], [14, 11], [14, 13], [15, 3], [15, 8], [15, 10], [15, 13], [16, 5], [16, 8], [16, 11], [16, 12], [17, 6], [17, 9], [17, 10], [17, 12]];
      return { type: 'Diamond', label_th: 'โครงสร้างเพชร (Diamond Cubic)', box: cubeCorners(s, s, s), atoms, edges: BOX_EDGES, bonds };
    }
    if (t === 'Tetragonal') {
      const box = cubeCorners(0.9, 1.35, 0.9);
      const atoms = box.map(p => ({ pos: p, role: 'corner' }));
      atoms.push({ pos: [0, 0, 0], role: 'center' });
      return { type: 'Tetragonal', label_th: 'ผลึกเตตระโกนัล (Tetragonal)', box, atoms, edges: BOX_EDGES };
    }
    if (t === 'Orthorhombic') {
      const box = cubeCorners(0.8, 1.1, 1.35);
      const atoms = box.map(p => ({ pos: p, role: 'corner' }));
      atoms.push({ pos: [0, 0, 0], role: 'center' });
      return { type: 'Orthorhombic', label_th: 'ผลึกออร์โทรอมบิก (Orthorhombic)', box, atoms, edges: BOX_EDGES };
    }
    if (t === 'Monoclinic') {
      const skew = 0.35;
      const box = [
        [-0.9, -1.0, -1.1], [0.9, -1.0, -1.1], [-0.9 + skew, 1.0, -1.1], [0.9 + skew, 1.0, -1.1],
        [-0.9, -1.0, 1.1], [0.9, -1.0, 1.1], [-0.9 + skew, 1.0, 1.1], [0.9 + skew, 1.0, 1.1]
      ];
      return { type: 'Monoclinic', label_th: 'ผลึกโมโนคลินิก (Monoclinic)', box, atoms: box.map(p => ({ pos: p, role: 'corner' })), edges: BOX_EDGES };
    }
    if (t === 'Rhombohedral') {
      const sh = 0.38;
      const box = [
        [-0.9, -0.9, -0.9], [0.9, -0.9, -0.9 + sh], [-0.9 + sh, 0.9, -0.9], [0.9 + sh, 0.9, -0.9 + sh],
        [-0.9, -0.9 + sh, 0.9], [0.9, -0.9 + sh, 0.9 + sh], [-0.9 + sh, 0.9 + sh, 0.9], [0.9 + sh, 0.9 + sh, 0.9 + sh]
      ];
      return { type: 'Rhombohedral', label_th: 'ผลึกรอมโบฮีดรัล (Rhombohedral)', box, atoms: box.map(p => ({ pos: p, role: 'corner' })), edges: BOX_EDGES };
    }
    return { type: 'Unknown', label_th: 'ไม่ทราบโครงสร้างผลึกที่แน่ชัด (ธาตุสังเคราะห์/อายุสั้น)', box: null, atoms: [], edges: [] };
  }

  function getOrbitalVisualSpec(outerOrbital) {
    const n = outerOrbital?.n || 1;
    const l = outerOrbital?.l || 's';
    const subshell = outerOrbital?.subshell || `${n}${l}`;
    if (l === 's') {
      return {
        n, l: 's', subshell,
        label_th: `ออร์บิทัล ${subshell} (ทรงกลมสมมาตร)`,
        lobes: [{ pos: [0, 0, 0], scale: [1.15, 1.15, 1.15], phase: 1 }]
      };
    }
    if (l === 'p') {
      return {
        n, l: 'p', subshell,
        label_th: `ออร์บิทัล ${subshell} (รูปดัมเบลล์ 2 ขั้ว)`,
        lobes: [
          { pos: [0, 0.85, 0], scale: [0.68, 0.95, 0.68], phase: 1 },
          { pos: [0, -0.85, 0], scale: [0.68, 0.95, 0.68], phase: -1 }
        ]
      };
    }
    if (l === 'd') {
      return {
        n, l: 'd', subshell,
        label_th: `ออร์บิทัล ${subshell} (รูปใบโคลเวอร์ 4 แฉก)`,
        lobes: [
          { pos: [0.85, 0.85, 0], scale: [0.58, 0.58, 0.58], phase: 1 },
          { pos: [-0.85, -0.85, 0], scale: [0.58, 0.58, 0.58], phase: 1 },
          { pos: [-0.85, 0.85, 0], scale: [0.58, 0.58, 0.58], phase: -1 },
          { pos: [0.85, -0.85, 0], scale: [0.58, 0.58, 0.58], phase: -1 }
        ]
      };
    }
    const lobes = [];
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        for (const sz of [-1, 1]) {
          lobes.push({
            pos: [sx * 0.72, sy * 0.72, sz * 0.72],
            scale: [0.46, 0.46, 0.46],
            phase: sx * sy * sz
          });
        }
      }
    }
    return {
      n, l: 'f', subshell,
      label_th: `ออร์บิทัล ${subshell} (8 กลีบสมมาตร 3 มิติ)`,
      lobes
    };
  }

  function makeRng(seed) {
    let s = (Number(seed) || Date.now()) >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0x100000000;
    };
  }

  function createPeriodicQuiz(elements, opts = {}) {
    const mode = ['property_guess', 'electron_config', 'trend_compare'].includes(opts.mode) ? opts.mode : 'property_guess';
    const rng = makeRng(opts.seed || 2026);
    const pool = (elements || []).filter(e => e.z <= 86);
    let answered = 0;
    let correct = 0;
    let streak = 0;
    let bestStreak = 0;
    let current = null;

    const pick = arr => arr[Math.floor(rng() * arr.length)];
    const shuffle = arr => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };
    const stats = () => ({
      mode,
      answered,
      correct,
      accuracy: answered > 0 ? Math.round((correct / answered) * 100) : 0,
      streak,
      bestStreak
    });

    function buildOptions(target) {
      const chosen = [target];
      let guard = 0;
      while (chosen.length < 4 && guard++ < 80) {
        const c = pick(pool);
        if (!chosen.some(x => x.z === c.z)) chosen.push(c);
      }
      return shuffle(chosen).map(el => ({ id: el.symbol, label: `${el.symbol} - ${el.name_th} (Z=${el.z})` }));
    }

    function nextQuestion() {
      if (mode === 'trend_compare') {
        const prop = pick([
          { key: 'radius_pm', label: 'รัศมีอะตอมใหญ่กว่า' },
          { key: 'ie1_kj', label: 'พลังงานไอออไนเซชันลำดับที่ 1 (IE1) สูงกว่า' },
          { key: 'en_pauling', label: 'ค่าอิเล็กโทรเนกาติวิตี (EN) สูงกว่า' }
        ]);
        const valid = pool.filter(e => Number.isFinite(e[prop.key]));
        const a = pick(valid);
        let b = pick(valid);
        let guard = 0;
        while ((b.z === a.z || b[prop.key] === a[prop.key]) && guard++ < 60) b = pick(valid);
        const winner = a[prop.key] > b[prop.key] ? a : b;
        current = {
          mode,
          prompt: `ระหว่าง ${a.symbol} (${a.name_th}) กับ ${b.symbol} (${b.name_th}) ธาตุใดมี${prop.label}?`,
          answerId: winner.symbol,
          explanation: `${a.symbol} = ${a[prop.key]}, ${b.symbol} = ${b[prop.key]} -> คำตอบคือ ${winner.symbol} (${winner.name_th})`,
          options: [
            { id: a.symbol, label: `${a.symbol} - ${a.name_th}` },
            { id: b.symbol, label: `${b.symbol} - ${b.name_th}` }
          ]
        };
        return current;
      }

      const target = pick(pool);
      if (mode === 'electron_config') {
        current = {
          mode,
          prompt: `ธาตุใดมีการจัดเรียงอิเล็กตรอน ${target.config} (ระดับพลังงาน ${target.shells.join(', ')})?`,
          answerId: target.symbol,
          explanation: `${target.symbol} (${target.name_th}, Z=${target.z}) จัดเรียงอิเล็กตรอนเป็น ${target.config}`,
          options: buildOptions(target)
        };
        return current;
      }

      const catLabel = CATEGORIES[target.category]?.label_th || target.category;
      current = {
        mode: 'property_guess',
        prompt: `ธาตุในกลุ่ม${catLabel} คาบ ${target.period} หมู่ ${target.group} มีสมบัติ/การใช้งาน: "${target.uses_th}" คือธาตุใด?`,
        answerId: target.symbol,
        explanation: `คำตอบคือ ${target.symbol} (${target.name_th}, ${target.name_en}, Z=${target.z})`,
        options: buildOptions(target)
      };
      return current;
    }

    function submitAnswer(answerId) {
      if (!current) return { isCorrect: false, explanation: '', stats: stats() };
      answered++;
      const isCorrect = answerId === current.answerId;
      if (isCorrect) {
        correct++;
        streak++;
        if (streak > bestStreak) bestStreak = streak;
      } else {
        streak = 0;
      }
      const explanation = current.explanation;
      return { isCorrect, explanation, answerId: current.answerId, stats: stats() };
    }

    return { nextQuestion, submitAnswer, getStats: stats };
  }

  const api = {
    CATEGORIES,
    HEATMAP_MODES,
    getPhaseAtTemperature,
    computeHeatmapScale,
    getElementHeatColor,
    filterElements,
    getCrystalLatticeSpec,
    getOrbitalVisualSpec,
    createPeriodicQuiz
  };
  host.StemPeriodicLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
