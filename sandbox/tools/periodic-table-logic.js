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

  const AUFBAU_ORDER = [
    ['1s', 1, 0, 's', 2],
    ['2s', 2, 0, 's', 2],
    ['2p', 2, 1, 'p', 6],
    ['3s', 3, 0, 's', 2],
    ['3p', 3, 1, 'p', 6],
    ['4s', 4, 0, 's', 2],
    ['3d', 3, 2, 'd', 10],
    ['4p', 4, 1, 'p', 6],
    ['5s', 5, 0, 's', 2],
    ['4d', 4, 2, 'd', 10],
    ['5p', 5, 1, 'p', 6],
    ['6s', 6, 0, 's', 2],
    ['4f', 4, 3, 'f', 14],
    ['5d', 5, 2, 'd', 10],
    ['6p', 6, 1, 'p', 6],
    ['7s', 7, 0, 's', 2],
    ['5f', 5, 3, 'f', 14],
    ['6d', 6, 2, 'd', 10],
    ['7p', 7, 1, 'p', 6]
  ];

  const NOBLE_CORES = {
    He: ['1s2'],
    Ne: ['1s2', '2s2', '2p6'],
    Ar: ['1s2', '2s2', '2p6', '3s2', '3p6'],
    Kr: ['1s2', '2s2', '2p6', '3s2', '3p6', '4s2', '3d10', '4p6'],
    Xe: ['1s2', '2s2', '2p6', '3s2', '3p6', '4s2', '3d10', '4p6', '5s2', '4d10', '5p6'],
    Rn: ['1s2', '2s2', '2p6', '3s2', '3p6', '4s2', '3d10', '4p6', '5s2', '4d10', '5p6', '6s2', '4f14', '5d10', '6p6']
  };

  const AUFBAU_EXCEPTIONS = {
    24: 'Cr จัดเรียงเป็น 3d5 4s1 (บรรจุครึ่งใน 3d เสถียรกว่า 3d4 4s2)',
    29: 'Cu จัดเรียงเป็น 3d10 4s1 (บรรจุเต็มใน 3d เสถียรกว่า 3d9 4s2)',
    41: 'Nb จัดเรียงเป็น 4d4 5s1 จากพลังงานแลกเปลี่ยนของ 4d/5s',
    42: 'Mo จัดเรียงเป็น 4d5 5s1 (บรรจุครึ่งใน 4d เสถียรกว่า)',
    44: 'Ru จัดเรียงเป็น 4d7 5s1 จากผลต่างพลังงาน 4d-5s ที่แคบมาก',
    45: 'Rh จัดเรียงเป็น 4d8 5s1 จากผลต่างพลังงาน 4d-5s',
    46: 'Pd จัดเรียงเป็น 4d10 5s0 (ย้าย 5s ทั้ง 2 ตัวเข้า 4d บรรจุเต็ม)',
    47: 'Ag จัดเรียงเป็น 4d10 5s1 (บรรจุเต็มใน 4d เสถียรกว่า)',
    57: 'La บรรจุ 5d1 ก่อนเริ่ม 4f',
    58: 'Ce บรรจุ 4f1 5d1 6s2 จากระดับพลังงาน 4f และ 5d ที่ใกล้เคียงกัน',
    64: 'Gd จัดเรียงเป็น 4f7 5d1 6s2 (รักษา 4f บรรจุครึ่งที่เสถียร)',
    78: 'Pt จัดเรียงเป็น 4f14 5d9 6s1 จากผลสัมพัทธภาพของ 6s และ 5d',
    79: 'Au จัดเรียงเป็น 4f14 5d10 6s1 (บรรจุเต็มใน 5d + ผลสัมพัทธภาพ)',
    89: 'Ac บรรจุ 6d1 ก่อนเริ่ม 5f',
    90: 'Th จัดเรียงเป็น 6d2 7s2 (ยังไม่มีอิเล็กตรอนใน 5f)',
    91: 'Pa จัดเรียงเป็น 5f2 6d1 7s2',
    92: 'U จัดเรียงเป็น 5f3 6d1 7s2',
    93: 'Np จัดเรียงเป็น 5f4 6d1 7s2',
    96: 'Cm จัดเรียงเป็น 5f7 6d1 7s2 (รักษา 5f บรรจุครึ่งที่เสถียร)',
    103: 'Lr จัดเรียงเป็น 5f14 7s2 7p1 จากผลสัมพัทธภาพทำให้ 7p ต่ำกว่า 6d'
  };

  function formatOxidationState(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return '0';
    if (n > 0) return '+' + n;
    return String(n);
  }

  function getOxidationDisplay(el) {
    const all = Array.isArray(el?.oxidation_states) ? el.oxidation_states : [0];
    const common = Array.isArray(el?.common_oxidation_states) && el.common_oxidation_states.length
      ? el.common_oxidation_states
      : all;
    const commonSet = new Set(common);
    const entries = all.map(value => ({
      value,
      label: formatOxidationState(value),
      isCommon: commonSet.has(value)
    }));
    const compactCommon = entries.filter(e => e.isCommon).map(e => e.label).join(', ');
    return {
      all: [...all],
      common: [...common],
      entries,
      compactText: compactCommon || entries.map(e => e.label).join(', ')
    };
  }

  function expandElectronConfig(configStr) {
    const raw = String(configStr || '').trim();
    if (!raw) return {};
    const tokens = raw.split(/\s+/);
    const expanded = [];
    for (const tok of tokens) {
      const coreMatch = tok.match(/^\[(He|Ne|Ar|Kr|Xe|Rn)\]$/);
      if (coreMatch) {
        expanded.push(...NOBLE_CORES[coreMatch[1]]);
      } else {
        expanded.push(tok);
      }
    }
    const counts = {};
    for (const tok of expanded) {
      const m = tok.match(/^([1-7][spdf])(\d{1,2})$/);
      if (m) {
        counts[m[1]] = (counts[m[1]] || 0) + Number.parseInt(m[2], 10);
      }
    }
    return counts;
  }

  function computeSpinOrbitalDiagram(el) {
    const counts = expandElectronConfig(el?.config || '');
    const subshells = [];
    let totalElectrons = 0;
    let unpairedCount = 0;
    let maxN = 1;
    for (const [subshell, n] of AUFBAU_ORDER) {
      if ((counts[subshell] || 0) > 0 && n > maxN) maxN = n;
    }

    let lastPopulatedIdx = -1;
    AUFBAU_ORDER.forEach(([subshell], idx) => {
      if ((counts[subshell] || 0) > 0) lastPopulatedIdx = idx;
    });

    let lastElectron = { n: 1, l: 0, l_symbol: 's', m: 0, s: 0.5 };

    for (let idx = 0; idx <= lastPopulatedIdx; idx++) {
      const [subshell, n, l, l_symbol, capacity] = AUFBAU_ORDER[idx];
      const count = Math.max(0, Math.min(capacity, Number(counts[subshell] || 0)));
      const boxCount = 2 * l + 1;
      const boxes = [];
      for (let b = 0; b < boxCount; b++) {
        boxes.push({ m: -l + b, spins: [] });
      }
      // Hund's rule pass 1: fill spin-up across all degenerate m boxes first
      let rem = count;
      for (let b = 0; b < boxCount && rem > 0; b++) {
        boxes[b].spins.push('up');
        rem--;
      }
      // Pauli exclusion pass 2: pair with opposite spin-down
      for (let b = 0; b < boxCount && rem > 0; b++) {
        boxes[b].spins.push('down');
        rem--;
      }
      let subUnpaired = 0;
      for (const box of boxes) {
        if (box.spins.length === 1) subUnpaired++;
      }
      unpairedCount += subUnpaired;
      totalElectrons += count;

      const isValence = n === maxN || (count > 0 && count < capacity) || idx >= lastPopulatedIdx - 1;
      subshells.push({
        subshell,
        n,
        l,
        l_symbol,
        capacity,
        count,
        boxes,
        isValence
      });
    }

    // Determine distinguishing electron (n, l, m, s) from outer_orbital or last non-empty subshell
    const outerSubName = el?.outer_orbital?.subshell || '';
    const targetSub = subshells.find(s => s.subshell === outerSubName && s.count > 0)
      || [...subshells].reverse().find(s => s.count > 0);
    if (targetSub) {
      const half = targetSub.boxes.length;
      const isSecondPass = targetSub.count > half;
      const boxIdx = isSecondPass ? (targetSub.count - half - 1) : (targetSub.count - 1);
      const safeBox = targetSub.boxes[Math.max(0, Math.min(half - 1, boxIdx))];
      lastElectron = {
        n: targetSub.n,
        l: targetSub.l,
        l_symbol: targetSub.l_symbol,
        m: safeBox ? safeBox.m : 0,
        s: isSecondPass ? -0.5 : 0.5
      };
    }

    const exceptionReason = AUFBAU_EXCEPTIONS[el?.z] || '';
    return {
      totalElectrons,
      subshells,
      isAufbauException: Boolean(exceptionReason),
      exceptionReason_th: exceptionReason,
      unpairedCount,
      magneticType: unpairedCount > 0 ? 'paramagnetic' : 'diamagnetic',
      lastElectron
    };
  }

  function getOrbitalVisualSpec(outerOrbital, mOverride = null, theme = 'dark') {
    const n = outerOrbital?.n || 1;
    const lSym = outerOrbital?.l || 's';
    const lNum = { s: 0, p: 1, d: 2, f: 3 }[lSym] ?? 0;
    const subshell = outerOrbital?.subshell || `${n}${lSym}`;
    const rawM = mOverride === null || mOverride === undefined ? 0 : Number(mOverride);
    const m = Number.isInteger(rawM) ? Math.max(-lNum, Math.min(lNum, rawM)) : 0;
    const isCream = theme === 'cream' || theme === 'light';
    const phaseColors = isCream
      ? { pos: '#0f766e', neg: '#b9562f' }
      : { pos: '#2dd4bf', neg: '#e0804f' };

    if (lSym === 's') {
      return {
        n, l: 's', subshell,
        quantum: { n, l: 0, l_symbol: 's', m: 0, orbital_name: `${n}s` },
        phaseColors,
        torus: null,
        label_th: `ออร์บิทัล ${n}s (n=${n}, l=0, m=0 · ทรงกลมสมมาตร)`,
        lobes: [{ pos: [0, 0, 0], scale: [1.15, 1.15, 1.15], phase: 1 }]
      };
    }
    if (lSym === 'p') {
      const pMap = {
        '-1': { axis: 'y', name: `${n}p_y`, lobes: [{ pos: [0, 0.9, 0], scale: [0.64, 0.96, 0.64], phase: 1 }, { pos: [0, -0.9, 0], scale: [0.64, 0.96, 0.64], phase: -1 }] },
        '0':  { axis: 'z', name: `${n}p_z`, lobes: [{ pos: [0, 0, 0.9], scale: [0.64, 0.64, 0.96], phase: 1 }, { pos: [0, 0, -0.9], scale: [0.64, 0.64, 0.96], phase: -1 }] },
        '1':  { axis: 'x', name: `${n}p_x`, lobes: [{ pos: [0.9, 0, 0], scale: [0.96, 0.64, 0.64], phase: 1 }, { pos: [-0.9, 0, 0], scale: [0.96, 0.64, 0.64], phase: -1 }] }
      };
      const cfg = pMap[String(m)] || pMap['0'];
      return {
        n, l: 'p', subshell,
        quantum: { n, l: 1, l_symbol: 'p', m, orbital_name: cfg.name },
        phaseColors,
        torus: null,
        label_th: `ออร์บิทัล ${cfg.name} (n=${n}, l=1, m=${m} · ดัมเบลล์ตามแกน ${cfg.axis})`,
        lobes: cfg.lobes
      };
    }
    if (lSym === 'd') {
      if (m === 0) {
        return {
          n, l: 'd', subshell,
          quantum: { n, l: 2, l_symbol: 'd', m: 0, orbital_name: `${n}d_z2` },
          phaseColors,
          torus: { radius: 0.78, tube: 0.22, phase: -1 },
          label_th: `ออร์บิทัล ${n}d_z2 (n=${n}, l=2, m=0 · ดัมเบลล์แกน z พร้อมวงแหวนเอว)`,
          lobes: [
            { pos: [0, 1.05, 0], scale: [0.56, 0.95, 0.56], phase: 1 },
            { pos: [0, -1.05, 0], scale: [0.56, 0.95, 0.56], phase: 1 }
          ]
        };
      }
      const dConfigs = {
        '-2': {
          name: `${n}d_xy`,
          lobes: [
            { pos: [0.85, 0, 0.85], scale: [0.56, 0.48, 0.56], phase: 1 },
            { pos: [-0.85, 0, -0.85], scale: [0.56, 0.48, 0.56], phase: 1 },
            { pos: [-0.85, 0, 0.85], scale: [0.56, 0.48, 0.56], phase: -1 },
            { pos: [0.85, 0, -0.85], scale: [0.56, 0.48, 0.56], phase: -1 }
          ]
        },
        '-1': {
          name: `${n}d_yz`,
          lobes: [
            { pos: [0, 0.85, 0.85], scale: [0.48, 0.56, 0.56], phase: 1 },
            { pos: [0, -0.85, -0.85], scale: [0.48, 0.56, 0.56], phase: 1 },
            { pos: [0, 0.85, -0.85], scale: [0.48, 0.56, 0.56], phase: -1 },
            { pos: [0, -0.85, 0.85], scale: [0.48, 0.56, 0.56], phase: -1 }
          ]
        },
        '1': {
          name: `${n}d_xz`,
          lobes: [
            { pos: [0.85, 0.85, 0], scale: [0.56, 0.56, 0.48], phase: 1 },
            { pos: [-0.85, -0.85, 0], scale: [0.56, 0.56, 0.48], phase: 1 },
            { pos: [-0.85, 0.85, 0], scale: [0.56, 0.56, 0.48], phase: -1 },
            { pos: [0.85, -0.85, 0], scale: [0.56, 0.56, 0.48], phase: -1 }
          ]
        },
        '2': {
          name: `${n}d_x2-y2`,
          lobes: [
            { pos: [1.05, 0, 0], scale: [0.68, 0.48, 0.48], phase: 1 },
            { pos: [-1.05, 0, 0], scale: [0.68, 0.48, 0.48], phase: 1 },
            { pos: [0, 0, 1.05], scale: [0.48, 0.48, 0.68], phase: -1 },
            { pos: [0, 0, -1.05], scale: [0.48, 0.48, 0.68], phase: -1 }
          ]
        }
      };
      const cfg = dConfigs[String(m)] || dConfigs['1'];
      return {
        n, l: 'd', subshell,
        quantum: { n, l: 2, l_symbol: 'd', m, orbital_name: cfg.name },
        phaseColors,
        torus: null,
        label_th: `ออร์บิทัล ${cfg.name} (n=${n}, l=2, m=${m} · ใบโคลเวอร์ 4 แฉก)`,
        lobes: cfg.lobes
      };
    }

    // f orbitals (l=3, m = -3..+3)
    const fNames = {
      '-3': `${n}f_y(3x2-y2)`,
      '-2': `${n}f_xyz`,
      '-1': `${n}f_yz2`,
      '0':  `${n}f_z3`,
      '1':  `${n}f_xz2`,
      '2':  `${n}f_z(x2-y2)`,
      '3':  `${n}f_x(x2-3y2)`
    };
    const lobes = [];
    if (m === 0) {
      lobes.push(
        { pos: [0, 1.25, 0], scale: [0.44, 0.72, 0.44], phase: 1 },
        { pos: [0, -1.25, 0], scale: [0.44, 0.72, 0.44], phase: -1 }
      );
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        lobes.push({ pos: [0.95 * Math.cos(a), 0.35, 0.95 * Math.sin(a)], scale: [0.36, 0.34, 0.36], phase: -1 });
        lobes.push({ pos: [0.95 * Math.cos(a), -0.35, 0.95 * Math.sin(a)], scale: [0.36, 0.34, 0.36], phase: 1 });
      }
    } else if (Math.abs(m) === 3) {
      const offset = m > 0 ? 0 : Math.PI / 6;
      for (let i = 0; i < 6; i++) {
        const a = offset + (i * Math.PI) / 3;
        lobes.push({ pos: [1.05 * Math.cos(a), 0, 1.05 * Math.sin(a)], scale: [0.44, 0.44, 0.44], phase: i % 2 === 0 ? 1 : -1 });
      }
    } else {
      const rot = m * 0.42;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const x0 = sx * 0.74;
            const z0 = sz * 0.74;
            lobes.push({
              pos: [x0 * cosR - z0 * sinR, sy * 0.74, x0 * sinR + z0 * cosR],
              scale: [0.44, 0.44, 0.44],
              phase: sx * sy * sz
            });
          }
        }
      }
    }
    const fName = fNames[String(m)] || `${n}f_xyz`;
    return {
      n, l: 'f', subshell,
      quantum: { n, l: 3, l_symbol: 'f', m, orbital_name: fName },
      phaseColors,
      torus: null,
      label_th: `ออร์บิทัล ${fName} (n=${n}, l=3, m=${m} · กลีบควอนตัม 3 มิติ)`,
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
    AUFBAU_ORDER,
    AUFBAU_EXCEPTIONS,
    getPhaseAtTemperature,
    computeHeatmapScale,
    getElementHeatColor,
    filterElements,
    getCrystalLatticeSpec,
    getOrbitalVisualSpec,
    formatOxidationState,
    getOxidationDisplay,
    expandElectronConfig,
    computeSpinOrbitalDiagram,
    createPeriodicQuiz
  };
  host.StemPeriodicLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
