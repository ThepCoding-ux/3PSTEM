/* Interactive Chemistry Lab Engine (Tier 1B) — 4 modes: titration, mixing, equilibrium, kinetics */
((host) => {
  const MODES = ['titration', 'mixing', 'equilibrium', 'kinetics'];
  const MODE_LABELS = {
    titration: 'ไทเทรตกรด-เบส',
    mixing: 'ผสมสาร / ปริมาณสัมพันธ์',
    equilibrium: 'สมดุลเคมี (Le Chatelier)',
    kinetics: 'อัตราปฏิกิริยา & พลังงานก่อกัมมันต์'
  };

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function indicatorColorForPh(ph, indicator = 'phenolphthalein') {
    const p = Number(ph);
    if (indicator === 'methyl_orange') {
      if (p <= 3.1) return '#ef4444';
      if (p >= 4.4) return '#facc15';
      return '#f97316';
    }
    if (indicator === 'bromothymol_blue') {
      if (p <= 6.0) return '#eab308';
      if (p >= 7.6) return '#2563eb';
      return '#22c55e';
    }
    if (indicator === 'universal') {
      if (p < 3) return '#dc2626';
      if (p < 5) return '#f97316';
      if (p < 6.5) return '#eab308';
      if (p < 7.5) return '#22c55e';
      if (p < 9.5) return '#06b6d4';
      if (p < 11.5) return '#3b82f6';
      return '#7c3aed';
    }
    // phenolphthalein default
    if (p < 8.2) return '#cbd5e1';
    if (p < 10.0) return '#f472b6';
    return '#db2777';
  }

  function simulateTitration(params = {}) {
    const acidConc = clamp(Number(params.acidConc ?? 0.1), 0.01, 2.0);
    const acidVol = clamp(Number(params.acidVol ?? 25), 5, 100);
    const baseConc = clamp(Number(params.baseConc ?? 0.1), 0.01, 2.0);
    const titrantVol = clamp(Number(params.titrantVol ?? 0), 0, 100);
    const weakAcid = params.weakAcid !== false;
    const pKa = clamp(Number(params.pKa ?? 4.76), 1.5, 12);
    const indicator = ['phenolphthalein', 'methyl_orange', 'bromothymol_blue', 'universal'].includes(params.indicator)
      ? params.indicator
      : 'phenolphthalein';

    const Ka = Math.pow(10, -pKa);
    const Kw = 1e-14;
    const eqVol = (acidConc * acidVol) / baseConc;

    function phAt(vBase) {
      const nAcid = acidConc * acidVol * 1e-3;
      const nBase = baseConc * vBase * 1e-3;
      const totalV = (acidVol + vBase) * 1e-3;
      if (!weakAcid) {
        const diff = nAcid - nBase;
        if (Math.abs(diff) < 1e-12) return 7.0;
        if (diff > 0) return clamp(-Math.log10(diff / totalV), 0, 14);
        return clamp(14 + Math.log10((-diff) / totalV), 0, 14);
      }
      if (vBase <= 1e-9) {
        // Exact quadratic for [H+] in weak acid: [H+]^2 + Ka[H+] - Ka*Ca = 0
        const ca = nAcid / totalV;
        const h = (-Ka + Math.sqrt(Ka * Ka + 4 * Ka * ca)) / 2;
        return clamp(-Math.log10(Math.max(h, 1e-14)), 0, 14);
      }
      if (nBase < nAcid - 1e-12) {
        const ha = nAcid - nBase;
        const aMinus = nBase;
        return clamp(pKa + Math.log10(Math.max(aMinus, 1e-12) / Math.max(ha, 1e-12)), 0, 14);
      }
      if (Math.abs(nBase - nAcid) <= 1e-9) {
        const cSalt = nAcid / totalV;
        const Kb = Kw / Ka;
        const oh = (-Kb + Math.sqrt(Kb * Kb + 4 * Kb * cSalt)) / 2;
        return clamp(14 + Math.log10(Math.max(oh, 1e-14)), 0, 14);
      }
      const excessOh = (nBase - nAcid) / totalV;
      return clamp(14 + Math.log10(Math.max(excessOh, 1e-14)), 0, 14);
    }

    const maxVol = Math.max(40, Math.ceil(eqVol * 1.8 / 5) * 5);
    const curve = [];
    for (let i = 0; i <= 100; i++) {
      const v = (maxVol * i) / 100;
      curve.push({ v: Number(v.toFixed(2)), ph: Number(phAt(v).toFixed(3)) });
    }
    const currentPh = Number(phAt(titrantVol).toFixed(2));
    const eqPh = Number(phAt(eqVol).toFixed(2));
    return {
      mode: 'titration',
      acidConc, acidVol, baseConc, titrantVol, weakAcid, pKa, indicator,
      eqVol: Number(eqVol.toFixed(2)),
      halfEqVol: Number((eqVol / 2).toFixed(2)),
      eqPh,
      currentPh,
      maxVol,
      color: indicatorColorForPh(currentPh, indicator),
      curve
    };
  }

  const MIXING_PRESETS = {
    precipitation: {
      label: 'ตกตะกอน: AgNO₃ + NaCl → AgCl↓ + NaNO₃',
      aName: 'AgNO₃', bName: 'NaCl', product: 'AgCl(s)', stoichA: 1, stoichB: 1, stoichP: 1,
      effect: 'precipitate', precipColor: '#f8fafc', deltaH: -65.5
    },
    neutralization: {
      label: 'สะเทิน: HCl + NaOH → NaCl + H₂O',
      aName: 'HCl', bName: 'NaOH', product: 'NaCl(aq)', stoichA: 1, stoichB: 1, stoichP: 1,
      effect: 'heat', precipColor: '#7dd3fc', deltaH: -57.3
    },
    gas: {
      label: 'เกิดแก๊ส: Na₂CO₃ + 2HCl → 2NaCl + CO₂↑ + H₂O',
      aName: 'Na₂CO₃', bName: 'HCl', product: 'CO₂(g)', stoichA: 1, stoichB: 2, stoichP: 1,
      effect: 'gas', precipColor: '#38bdf8', deltaH: -22.0
    }
  };

  function simulateMixing(params = {}) {
    const presetKey = MIXING_PRESETS[params.preset] ? params.preset : 'precipitation';
    const rx = MIXING_PRESETS[presetKey];
    const concA = clamp(Number(params.concA ?? 0.4), 0.05, 3.0);
    const volA = clamp(Number(params.volA ?? 50), 5, 250);
    const concB = clamp(Number(params.concB ?? 0.5), 0.05, 3.0);
    const volB = clamp(Number(params.volB ?? 50), 5, 250);

    const molesA = concA * volA * 1e-3;
    const molesB = concB * volB * 1e-3;
    const extentA = molesA / rx.stoichA;
    const extentB = molesB / rx.stoichB;
    const extent = Math.min(extentA, extentB);
    const limiting = Math.abs(extentA - extentB) < 1e-9 ? 'สมมูลกันพอดี' : (extentA < extentB ? rx.aName : rx.bName);
    const excessA = Math.max(0, molesA - extent * rx.stoichA);
    const excessB = Math.max(0, molesB - extent * rx.stoichB);
    const productMoles = extent * rx.stoichP;
    const totalVol = volA + volB;
    const heatJ = -rx.deltaH * 1000 * extent;
    const deltaT = heatJ / (totalVol * 4.184);

    return {
      mode: 'mixing',
      preset: presetKey,
      reaction: rx,
      concA, volA, concB, volB, totalVol,
      molesA: Number(molesA.toFixed(4)),
      molesB: Number(molesB.toFixed(4)),
      limiting,
      excessA: Number(excessA.toFixed(4)),
      excessB: Number(excessB.toFixed(4)),
      productMoles: Number(productMoles.toFixed(4)),
      deltaT: Number(deltaT.toFixed(2))
    };
  }

  function simulateEquilibrium(params = {}) {
    // Reaction: aA + bB <-> cC + dD (defaults N2 + 3H2 <-> 2NH3 or A + B <-> 2C)
    const stoichA = clamp(Math.round(Number(params.stoichA ?? 1)), 1, 4);
    const stoichB = clamp(Math.round(Number(params.stoichB ?? 1)), 1, 4);
    const stoichC = clamp(Math.round(Number(params.stoichC ?? 2)), 1, 4);
    const kcRef = clamp(Number(params.kc ?? 4.0), 0.05, 100);
    const deltaH = clamp(Number(params.deltaH ?? -45), -150, 150); // kJ/mol
    const tempC = clamp(Number(params.tempC ?? 25), 0, 200);
    const pressure = clamp(Number(params.pressure ?? 1), 0.5, 5);
    const concA = clamp(Number(params.concA ?? 0.5), 0.01, 5);
    const concB = clamp(Number(params.concB ?? 0.5), 0.01, 5);
    const concC = clamp(Number(params.concC ?? 0.5), 0.01, 5);

    const R = 8.314e-3; // kJ/(mol·K)
    const tRef = 298.15;
    const tNow = tempC + 273.15;
    // van 't Hoff: ln(K2/K1) = -(ΔH/R)(1/T2 - 1/T1)
    const exponent = clamp(-(deltaH / R) * (1 / tNow - 1 / tRef), -6, 6);
    const kc = kcRef * Math.exp(exponent);

    // Apply pressure compression factor to molar concentrations
    const pFactor = pressure;
    const a0 = concA * pFactor;
    const b0 = concB * pFactor;
    const c0 = concC * pFactor;
    const qc = Math.pow(c0, stoichC) / (Math.pow(a0, stoichA) * Math.pow(b0, stoichB));

    let shift = 'equilibrium';
    let shiftLabel = 'อยู่ในสมดุล (Q = K)';
    if (qc < kc * 0.96) {
      shift = 'forward';
      shiftLabel = 'เลื่อนไปข้างหน้า → (สร้างผลิตภัณฑ์เพิ่ม)';
    } else if (qc > kc * 1.04) {
      shift = 'reverse';
      shiftLabel = 'เลื่อนย้อนกลับ ← (สร้างสารตั้งต้นเพิ่ม)';
    }

    // Relaxation trajectory using bisection on reaction extent x
    const fQ = x => {
      const a = a0 - stoichA * x;
      const b = b0 - stoichB * x;
      const c = c0 + stoichC * x;
      if (a <= 1e-9 || b <= 1e-9) return 1e12;
      if (c <= 1e-9) return 0;
      return Math.pow(c, stoichC) / (Math.pow(a, stoichA) * Math.pow(b, stoichB));
    };
    const xMin = -c0 / stoichC + 1e-5;
    const xMax = Math.min(a0 / stoichA, b0 / stoichB) - 1e-5;
    let lo = xMin, hi = xMax;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (fQ(mid) < kc) lo = mid; else hi = mid;
    }
    const xEq = (lo + hi) / 2;
    const curve = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const frac = 1 - Math.exp(-4.2 * t);
      const x = xEq * frac;
      curve.push({
        t: Number((t * 10).toFixed(2)),
        A: Number(Math.max(0, a0 - stoichA * x).toFixed(3)),
        B: Number(Math.max(0, b0 - stoichB * x).toFixed(3)),
        C: Number(Math.max(0, c0 + stoichC * x).toFixed(3))
      });
    }

    return {
      mode: 'equilibrium',
      stoichA, stoichB, stoichC, deltaH, tempC, pressure,
      kc: Number(kc.toFixed(3)),
      qc: Number(qc.toFixed(3)),
      shift,
      shiftLabel,
      eqExtent: Number(xEq.toFixed(4)),
      curve
    };
  }

  function simulateKinetics(params = {}) {
    const order = [0, 1, 2].includes(Number(params.order)) ? Number(params.order) : 1;
    const concA0 = clamp(Number(params.concA0 ?? 1.0), 0.1, 3.0);
    const tempC = clamp(Number(params.tempC ?? 25), 0, 120);
    const eaKj = clamp(Number(params.eaKj ?? 52), 15, 110);
    const catalyzed = Boolean(params.catalyzed);
    const effectiveEa = catalyzed ? Math.max(10, eaKj * 0.62) : eaKj;

    const R = 8.314e-3;
    const T = tempC + 273.15;
    const Tref = 298.15;
    const kBase = order === 0 ? 0.08 : order === 1 ? 0.16 : 0.25;
    const k = kBase * Math.exp(-(effectiveEa / R) * (1 / T - 1 / Tref));
    const kUncat = kBase * Math.exp(-(eaKj / R) * (1 / T - 1 / Tref));

    const halfLife = order === 0
      ? concA0 / (2 * Math.max(k, 1e-6))
      : order === 1
        ? Math.LN2 / Math.max(k, 1e-6)
        : 1 / (Math.max(k, 1e-6) * concA0);

    const tMax = clamp(halfLife * 4, 8, 60);
    const curve = [];
    for (let i = 0; i <= 50; i++) {
      const t = (tMax * i) / 50;
      let aVal;
      if (order === 0) aVal = Math.max(0, concA0 - k * t);
      else if (order === 1) aVal = concA0 * Math.exp(-k * t);
      else aVal = concA0 / (1 + k * concA0 * t);
      curve.push({ t: Number(t.toFixed(2)), A: Number(aVal.toFixed(4)), P: Number((concA0 - aVal).toFixed(4)) });
    }

    return {
      mode: 'kinetics',
      order, concA0, tempC, eaKj, effectiveEa: Number(effectiveEa.toFixed(1)), catalyzed,
      k: Number(k.toFixed(4)),
      kUncat: Number(kUncat.toFixed(4)),
      halfLife: Number(halfLife.toFixed(2)),
      tMax: Number(tMax.toFixed(1)),
      curve
    };
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function htmlEl(tag, cls = '', text = '') {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== '') el.textContent = text;
    return el;
  }

  function mount(container, spec = {}) {
    const ac = new AbortController();
    const signal = ac.signal;
    let mode = MODES.includes(spec.mode) ? spec.mode : 'titration';
    let state = { ...(spec.params || {}) };
    if (spec.preset && !state.preset) state.preset = spec.preset;

    const wrap = htmlEl('section', 'chem-lab lab-workbench');
    const stage = htmlEl('div', 'lab-stage chem-lab-stage');
    const panel = htmlEl('aside', 'lab-inspector chem-lab-panel');

    const modeTabs = htmlEl('div', 'chem-lab-tabs');
    modeTabs.setAttribute('role', 'tablist');
    const tabBtns = MODES.map(m => {
      const b = htmlEl('button', 'chip-btn', MODE_LABELS[m]);
      b.type = 'button';
      b.dataset.chemMode = m;
      b.addEventListener('click', () => {
        mode = m;
        renderAll();
      }, { signal });
      modeTabs.append(b);
      return b;
    });

    const visHost = htmlEl('div', 'chem-lab-visual');
    const readout = htmlEl('div', 'chem-lab-readout');
    const ctrlHost = htmlEl('div', 'chem-lab-controls');
    panel.append(readout, ctrlHost);
    if (spec.caption || spec.notes) {
      panel.append(htmlEl('p', 'hint', spec.caption || spec.notes));
    }

    const headWrap = htmlEl('div', 'chem-lab-main');
    headWrap.append(modeTabs, visHost);
    wrap.append(headWrap, panel);
    container.replaceChildren(wrap);

    function addSlider(label, key, min, max, step, fallbackVal, unit = '') {
      const row = htmlEl('label', 'chem-slider-row');
      const val = Number(state[key] ?? fallbackVal);
      const top = htmlEl('span', 'chem-slider-label', `${label}: ${val}${unit}`);
      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(val);
      input.addEventListener('input', () => {
        state[key] = Number(input.value);
        top.textContent = `${label}: ${state[key]}${unit}`;
        renderVisual();
      }, { signal });
      row.append(top, input);
      ctrlHost.append(row);
    }

    function renderControls() {
      ctrlHost.replaceChildren();
      if (mode === 'titration') {
        const indSel = document.createElement('select');
        [['phenolphthalein', 'Phenolphthalein (8.2–10.0)'], ['methyl_orange', 'Methyl Orange (3.1–4.4)'], ['bromothymol_blue', 'Bromothymol Blue (6.0–7.6)'], ['universal', 'Universal Indicator']].forEach(([v, t]) => indSel.add(new Option(t, v)));
        indSel.value = state.indicator || 'phenolphthalein';
        indSel.addEventListener('change', () => { state.indicator = indSel.value; renderVisual(); }, { signal });
        const indWrap = htmlEl('label', 'chem-slider-row', 'อินดิเคเตอร์');
        indWrap.append(indSel);
        const typeRow = htmlEl('label', 'chem-check-row');
        const weakChk = document.createElement('input');
        weakChk.type = 'checkbox';
        weakChk.checked = state.weakAcid !== false;
        weakChk.addEventListener('change', () => { state.weakAcid = weakChk.checked; renderAll(); }, { signal });
        typeRow.append(weakChk, document.createTextNode('กรดอ่อน (ใช้ค่า pKa)'));
        ctrlHost.append(indWrap, typeRow);
        addSlider('ปริมาตรเบสที่เติม (V)', 'titrantVol', 0, 60, 0.5, 0, ' mL');
        addSlider('ความเข้มข้นกรด [HA]', 'acidConc', 0.05, 1.0, 0.05, 0.1, ' M');
        addSlider('ปริมาตรกรด', 'acidVol', 10, 50, 5, 25, ' mL');
        addSlider('ความเข้มข้นเบส [NaOH]', 'baseConc', 0.05, 1.0, 0.05, 0.1, ' M');
        if (state.weakAcid !== false) addSlider('pKa ของกรด', 'pKa', 2.0, 10.0, 0.1, 4.76);
        const btns = htmlEl('div', 'tools');
        const dropBtn = htmlEl('button', '', '+0.5 mL'); dropBtn.type = 'button';
        dropBtn.addEventListener('click', () => { state.titrantVol = clamp(Number(state.titrantVol || 0) + 0.5, 0, 60); renderAll(); }, { signal });
        const eqBtn = htmlEl('button', 'primary', 'ไปจุดสมมูล'); eqBtn.type = 'button';
        eqBtn.addEventListener('click', () => { const sim = simulateTitration(state); state.titrantVol = sim.eqVol; renderAll(); }, { signal });
        const rstBtn = htmlEl('button', 'btn-quiet', 'รีเซ็ต'); rstBtn.type = 'button';
        rstBtn.addEventListener('click', () => { state.titrantVol = 0; renderAll(); }, { signal });
        btns.append(dropBtn, eqBtn, rstBtn);
        ctrlHost.append(btns);
      } else if (mode === 'mixing') {
        const preSel = document.createElement('select');
        Object.entries(MIXING_PRESETS).forEach(([k, v]) => preSel.add(new Option(v.label, k)));
        preSel.value = state.preset && MIXING_PRESETS[state.preset] ? state.preset : 'precipitation';
        preSel.addEventListener('change', () => { state.preset = preSel.value; renderVisual(); }, { signal });
        const preWrap = htmlEl('label', 'chem-slider-row', 'ปฏิกิริยา');
        preWrap.append(preSel);
        ctrlHost.append(preWrap);
        const rx = MIXING_PRESETS[preSel.value];
        addSlider(`[${rx.aName}]`, 'concA', 0.1, 2.0, 0.05, 0.4, ' M');
        addSlider(`ปริมาตร ${rx.aName}`, 'volA', 10, 150, 5, 50, ' mL');
        addSlider(`[${rx.bName}]`, 'concB', 0.1, 2.0, 0.05, 0.5, ' M');
        addSlider(`ปริมาตร ${rx.bName}`, 'volB', 10, 150, 5, 50, ' mL');
      } else if (mode === 'equilibrium') {
        addSlider('อุณหภูมิ (T)', 'tempC', 0, 180, 5, 25, ' °C');
        addSlider('ความดัน (P)', 'pressure', 0.5, 4.0, 0.25, 1, ' atm');
        addSlider('[A] เริ่มต้น', 'concA', 0.1, 3.0, 0.1, 0.5, ' M');
        addSlider('[B] เริ่มต้น', 'concB', 0.1, 3.0, 0.1, 0.5, ' M');
        addSlider('[C] ผลิตภัณฑ์เริ่มต้น', 'concC', 0.1, 3.0, 0.1, 0.5, ' M');
        addSlider('ΔH (kJ/mol)', 'deltaH', -120, 120, 5, -45);
        const btns = htmlEl('div', 'tools');
        const addA = htmlEl('button', '', '+เติมสารตั้งต้น A'); addA.type = 'button';
        addA.addEventListener('click', () => { state.concA = clamp(Number(state.concA ?? 0.5) + 0.4, 0.1, 3.0); renderAll(); }, { signal });
        const addC = htmlEl('button', '', '+เติมผลิตภัณฑ์ C'); addC.type = 'button';
        addC.addEventListener('click', () => { state.concC = clamp(Number(state.concC ?? 0.5) + 0.5, 0.1, 3.0); renderAll(); }, { signal });
        btns.append(addA, addC);
        ctrlHost.append(btns);
      } else {
        const ordSel = document.createElement('select');
        [['0', 'อันดับ 0 (Rate = k)'], ['1', 'อันดับ 1 (Rate = k[A])'], ['2', 'อันดับ 2 (Rate = k[A]²)']].forEach(([v, t]) => ordSel.add(new Option(t, v)));
        ordSel.value = String(state.order ?? 1);
        ordSel.addEventListener('change', () => { state.order = Number(ordSel.value); renderVisual(); }, { signal });
        const ordWrap = htmlEl('label', 'chem-slider-row', 'อันดับปฏิกิริยา');
        ordWrap.append(ordSel);
        const catRow = htmlEl('label', 'chem-check-row');
        const catChk = document.createElement('input');
        catChk.type = 'checkbox';
        catChk.checked = Boolean(state.catalyzed);
        catChk.addEventListener('change', () => { state.catalyzed = catChk.checked; renderVisual(); }, { signal });
        catRow.append(catChk, document.createTextNode('เติมตัวเร่งปฏิกิริยา (ลด Ea)'));
        ctrlHost.append(ordWrap, catRow);
        addSlider('[A]₀ เริ่มต้น', 'concA0', 0.2, 2.5, 0.1, 1.0, ' M');
        addSlider('อุณหภูมิ (T)', 'tempC', 5, 100, 5, 25, ' °C');
        addSlider('พลังงานก่อกัมมันต์ (Ea)', 'eaKj', 20, 100, 2, 52, ' kJ/mol');
      }
    }

    function renderVisual() {
      tabBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.chemMode === mode)));
      const svg = svgEl('svg', { viewBox: '0 0 680 300', class: 'chem-svg', role: 'img', 'aria-label': MODE_LABELS[mode] });

      if (mode === 'titration') {
        const sim = simulateTitration(state);
        readout.replaceChildren(
          htmlEl('div', 'chem-kpi', `pH = ${sim.currentPh}`),
          htmlEl('p', 'hint', `จุดสมมูล V_eq = ${sim.eqVol} mL (pH ${sim.eqPh}) · ครึ่งสมมูล = ${sim.halfEqVol} mL`)
        );
        // Flask + burette schematic on left
        svg.append(svgEl('rect', { x: 64, y: 18, width: 18, height: 118, rx: 4, fill: 'none', stroke: '#94a3b8', 'stroke-width': 2 }));
        const levelH = Math.max(8, 105 * (1 - sim.titrantVol / Math.max(sim.maxVol, 1)));
        svg.append(svgEl('rect', { x: 66, y: 134 - levelH, width: 14, height: levelH, fill: '#38bdf8', opacity: 0.55 }));
        svg.append(svgEl('line', { x1: 73, y1: 136, x2: 73, y2: 162, stroke: '#94a3b8', 'stroke-width': 2 }));
        svg.append(svgEl('circle', { cx: 73, cy: 174, r: 3.5, fill: '#38bdf8' }));
        // Erlenmeyer flask
        svg.append(svgEl('path', { d: 'M58 175 L88 175 L122 262 L24 262 Z', fill: 'none', stroke: '#cbd5e1', 'stroke-width': 2.2 }));
        svg.append(svgEl('path', { d: 'M40 218 L106 218 L120 260 L26 260 Z', fill: sim.color, opacity: 0.78 }));
        const lbl = svgEl('text', { x: 73, y: 245, 'text-anchor': 'middle', fill: '#0f172a', 'font-size': 13, 'font-weight': 'bold' });
        lbl.textContent = `pH ${sim.currentPh}`;
        svg.append(lbl);

        // Titration curve on right
        const gx = 190, gy = 30, gw = 460, gh = 220;
        const mapX = v => gx + (v / sim.maxVol) * gw;
        const mapY = ph => gy + gh - (ph / 14) * gh;
        svg.append(svgEl('rect', { x: gx, y: gy, width: gw, height: gh, fill: 'rgba(15,23,42,0.28)', stroke: 'rgba(148,163,184,0.35)' }));
        [4, 7, 10].forEach(p => {
          svg.append(svgEl('line', { x1: gx, y1: mapY(p), x2: gx + gw, y2: mapY(p), stroke: 'rgba(148,163,184,0.22)', 'stroke-dasharray': p === 7 ? '4,4' : '2,4' }));
          const t = svgEl('text', { x: gx - 8, y: mapY(p) + 4, 'text-anchor': 'end', fill: '#94a3b8', 'font-size': 11 });
          t.textContent = String(p); svg.append(t);
        });
        svg.append(svgEl('line', { x1: mapX(sim.eqVol), y1: gy, x2: mapX(sim.eqVol), y2: gy + gh, stroke: '#f59e0b', 'stroke-dasharray': '5,4', 'stroke-width': 1.5 }));
        const pts = sim.curve.map(pt => `${mapX(pt.v).toFixed(1)},${mapY(pt.ph).toFixed(1)}`).join(' ');
        svg.append(svgEl('polyline', { points: pts, fill: 'none', stroke: '#2dd4bf', 'stroke-width': 2.5 }));
        svg.append(svgEl('circle', { cx: mapX(sim.eqVol), cy: mapY(sim.eqPh), r: 5, fill: '#f59e0b' }));
        svg.append(svgEl('circle', { cx: mapX(sim.titrantVol), cy: mapY(sim.currentPh), r: 6.5, fill: sim.color, stroke: '#ffffff', 'stroke-width': 2 }));
        const xTitle = svgEl('text', { x: gx + gw / 2, y: 278, 'text-anchor': 'middle', fill: '#94a3b8', 'font-size': 12 });
        xTitle.textContent = `ปริมาตรเบสที่เติม (mL) · จุดสมมูล ${sim.eqVol} mL`;
        svg.append(xTitle);
      } else if (mode === 'mixing') {
        const sim = simulateMixing(state);
        readout.replaceChildren(
          htmlEl('div', 'chem-kpi', `สารกำหนดปริมาณ: ${sim.limiting}`),
          htmlEl('p', 'hint', `${sim.reaction.product} เกิดขึ้น ${sim.productMoles} mol · ΔT ≈ ${sim.deltaT > 0 ? '+' : ''}${sim.deltaT} °C · ปริมาตรรวม ${sim.totalVol} mL`)
        );
        // Animated beaker on left
        svg.append(svgEl('path', { d: 'M36 60 L36 250 L196 250 L196 60', fill: 'none', stroke: '#cbd5e1', 'stroke-width': 3 }));
        const fillH = clamp(sim.totalVol * 0.55, 45, 165);
        svg.append(svgEl('rect', { x: 40, y: 247 - fillH, width: 152, height: fillH, fill: '#38bdf8', opacity: 0.35 }));
        if (sim.reaction.effect === 'precipitate') {
          const count = Math.min(28, Math.max(4, Math.round(sim.productMoles * 600)));
          for (let i = 0; i < count; i++) {
            svg.append(svgEl('circle', { cx: 48 + ((i * 23) % 136), cy: 242 - ((i % 3) * 6), r: 3.5, fill: sim.reaction.precipColor }));
          }
        } else if (sim.reaction.effect === 'gas') {
          for (let i = 0; i < 14; i++) {
            svg.append(svgEl('circle', { cx: 52 + ((i * 19) % 128), cy: 230 - ((i * 27) % Math.max(40, fillH)), r: 3 + (i % 3), fill: 'none', stroke: '#e0f2fe', 'stroke-width': 1.5 }));
          }
        }
        // Bar chart of moles on right
        const bars = [
          [sim.reaction.aName, sim.molesA, '#38bdf8'],
          [sim.reaction.bName, sim.molesB, '#a78bfa'],
          [sim.reaction.product, sim.productMoles, '#2dd4bf'],
          ['เหลือ A', sim.excessA, '#f59e0b'],
          ['เหลือ B', sim.excessB, '#fb7185']
        ];
        const maxMol = Math.max(0.01, ...bars.map(b => b[1]));
        bars.forEach(([lbl, val, col], idx) => {
          const bx = 260 + idx * 78;
          const bh = (val / maxMol) * 185;
          svg.append(svgEl('rect', { x: bx, y: 235 - bh, width: 52, height: Math.max(2, bh), rx: 4, fill: col }));
          const t1 = svgEl('text', { x: bx + 26, y: 255, 'text-anchor': 'middle', fill: '#cbd5e1', 'font-size': 11 });
          t1.textContent = lbl; svg.append(t1);
          const t2 = svgEl('text', { x: bx + 26, y: 229 - bh, 'text-anchor': 'middle', fill: '#e2e8f0', 'font-size': 10 });
          t2.textContent = val.toFixed(3); svg.append(t2);
        });
      } else if (mode === 'equilibrium') {
        const sim = simulateEquilibrium(state);
        readout.replaceChildren(
          htmlEl('div', 'chem-kpi', `Q = ${sim.qc}  vs  K = ${sim.kc}`),
          htmlEl('p', 'hint', sim.shiftLabel)
        );
        // Q vs K log gauge bar
        svg.append(svgEl('rect', { x: 40, y: 26, width: 600, height: 18, rx: 9, fill: 'rgba(148,163,184,0.22)' }));
        const logPos = v => 40 + clamp((Math.log10(Math.max(v, 1e-3)) + 2) / 4, 0, 1) * 600;
        svg.append(svgEl('line', { x1: logPos(sim.kc), y1: 18, x2: logPos(sim.kc), y2: 52, stroke: '#f59e0b', 'stroke-width': 3 }));
        svg.append(svgEl('circle', { cx: logPos(sim.qc), cy: 35, r: 7, fill: sim.shift === 'forward' ? '#2dd4bf' : (sim.shift === 'reverse' ? '#f43f5e' : '#eab308') }));
        const gLbl = svgEl('text', { x: 340, y: 66, 'text-anchor': 'middle', fill: '#cbd5e1', 'font-size': 12 });
        gLbl.textContent = `จุดสี = Q (${sim.qc}) · เส้นส้ม = K (${sim.kc}) · ${sim.shiftLabel}`;
        svg.append(gLbl);
        // Concentration relaxation plot
        const gx = 60, gy = 86, gw = 580, gh = 175;
        const maxC = Math.max(0.5, ...sim.curve.flatMap(p => [p.A, p.B, p.C]));
        svg.append(svgEl('rect', { x: gx, y: gy, width: gw, height: gh, fill: 'rgba(15,23,42,0.28)', stroke: 'rgba(148,163,184,0.3)' }));
        [['A', '#38bdf8'], ['B', '#a78bfa'], ['C', '#2dd4bf']].forEach(([key, color], i) => {
          const pts = sim.curve.map(p => `${(gx + (p.t / 10) * gw).toFixed(1)},${(gy + gh - (p[key] / maxC) * gh).toFixed(1)}`).join(' ');
          svg.append(svgEl('polyline', { points: pts, fill: 'none', stroke: color, 'stroke-width': 2.4 }));
          const lt = svgEl('text', { x: gx + gw - 16 - i * 48, y: gy + 18, fill: color, 'font-size': 12, 'font-weight': 'bold' });
          lt.textContent = `[${key}]`; svg.append(lt);
        });
      } else {
        const sim = simulateKinetics(state);
        readout.replaceChildren(
          htmlEl('div', 'chem-kpi', `k = ${sim.k} · t₁/₂ = ${sim.halfLife} s`),
          htmlEl('p', 'hint', `อันดับ ${sim.order} · Ea = ${sim.effectiveEa} kJ/mol${sim.catalyzed ? ` (ลดจาก ${sim.eaKj})` : ''}`)
        );
        // Left: concentration vs time
        const gx = 48, gy = 30, gw = 320, gh = 220;
        svg.append(svgEl('rect', { x: gx, y: gy, width: gw, height: gh, fill: 'rgba(15,23,42,0.28)', stroke: 'rgba(148,163,184,0.3)' }));
        const mapX = t => gx + (t / sim.tMax) * gw;
        const mapY = c => gy + gh - (c / sim.concA0) * gh;
        svg.append(svgEl('polyline', { points: sim.curve.map(p => `${mapX(p.t).toFixed(1)},${mapY(p.A).toFixed(1)}`).join(' '), fill: 'none', stroke: '#38bdf8', 'stroke-width': 2.5 }));
        svg.append(svgEl('polyline', { points: sim.curve.map(p => `${mapX(p.t).toFixed(1)},${mapY(p.P).toFixed(1)}`).join(' '), fill: 'none', stroke: '#2dd4bf', 'stroke-width': 2.5 }));
        if (sim.halfLife <= sim.tMax) {
          svg.append(svgEl('line', { x1: mapX(sim.halfLife), y1: gy, x2: mapX(sim.halfLife), y2: gy + gh, stroke: '#f59e0b', 'stroke-dasharray': '4,4' }));
          const hl = svgEl('text', { x: mapX(sim.halfLife) + 4, y: gy + 16, fill: '#f59e0b', 'font-size': 11 });
          hl.textContent = `t½=${sim.halfLife}s`; svg.append(hl);
        }
        // Right: Activation energy curve
        const ex = 408, ey = 30, ew = 240, eh = 220;
        svg.append(svgEl('rect', { x: ex, y: ey, width: ew, height: eh, fill: 'rgba(15,23,42,0.28)', stroke: 'rgba(148,163,184,0.3)' }));
        const peakUncat = ey + 20 + (1 - sim.eaKj / 110) * 110;
        const peakCat = ey + 20 + (1 - sim.effectiveEa / 110) * 110;
        svg.append(svgEl('path', { d: `M${ex + 16},${ey + 160} Q${ex + 120},${peakUncat - 50} ${ex + 224},${ey + 190}`, fill: 'none', stroke: '#fb7185', 'stroke-width': 2, 'stroke-dasharray': sim.catalyzed ? '5,4' : 'none' }));
        if (sim.catalyzed) {
          svg.append(svgEl('path', { d: `M${ex + 16},${ey + 160} Q${ex + 120},${peakCat - 35} ${ex + 224},${ey + 190}`, fill: 'none', stroke: '#2dd4bf', 'stroke-width': 2.6 }));
        }
        const eaLbl = svgEl('text', { x: ex + ew / 2, y: 274, 'text-anchor': 'middle', fill: '#94a3b8', 'font-size': 11 });
        eaLbl.textContent = `Ea = ${sim.effectiveEa} kJ/mol`;
        svg.append(eaLbl);
      }

      visHost.replaceChildren(svg);
    }

    function renderAll() {
      renderControls();
      renderVisual();
    }

    renderAll();
    return {
      dispose() { ac.abort(); },
      destroy() { ac.abort(); },
      setPaused() {}
    };
  }

  const api = {
    mount, MODES, MODE_LABELS, MIXING_PRESETS,
    simulateTitration, simulateMixing, simulateEquilibrium, simulateKinetics, indicatorColorForPh
  };
  host.StemChemLab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
