((host) => {
  const add = (parent, tag, text, className) => {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    parent.append(el);
    return el;
  };
  const scale = (v, s) => v.map(value => value * s);
  const vAdd = (u, v) => [u[0] + v[0], u[1] + v[1], u[2] + v[2]];
  const vSub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
  const dot = (u, v) => u.reduce((sum, value, i) => sum + value * v[i], 0);
  const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const len = v => Math.hypot(v[0], v[1], v[2]);
  const unit = v => scale(v, 1 / (len(v) || 1));
  const origin = [0, 0, 0];

  const ELEMENT_INFO = {
    H:  { name_th: 'ไฮโดรเจน', z: 1,  en: 2.20, radius: 0.25, color: '#e8eef7' },
    B:  { name_th: 'โบรอน',     z: 5,  en: 2.04, radius: 0.36, color: '#ffb5b5' },
    C:  { name_th: 'คาร์บอน',   z: 6,  en: 2.55, radius: 0.40, color: '#526480' },
    N:  { name_th: 'ไนโตรเจน',  z: 7,  en: 3.04, radius: 0.38, color: '#5b8dff' },
    O:  { name_th: 'ออกซิเจน',  z: 8,  en: 3.44, radius: 0.36, color: '#ef5b65' },
    F:  { name_th: 'ฟลูออรีน',  z: 9,  en: 3.98, radius: 0.32, color: '#7ee081' },
    Na: { name_th: 'โซเดียม',   z: 11, en: 0.93, radius: 0.50, color: '#ab5cf2' },
    Mg: { name_th: 'แมกนีเซียม',z: 12, en: 1.31, radius: 0.46, color: '#8aff00' },
    Si: { name_th: 'ซิลิคอน',   z: 14, en: 1.90, radius: 0.46, color: '#f0c8a0' },
    P:  { name_th: 'ฟอสฟอรัส',  z: 15, en: 2.19, radius: 0.43, color: '#ff8a3d' },
    S:  { name_th: 'กำมะถัน',   z: 16, en: 2.58, radius: 0.43, color: '#f5c74b' },
    Cl: { name_th: 'คลอรีน',    z: 17, en: 3.16, radius: 0.41, color: '#39d353' },
    K:  { name_th: 'โพแทสเซียม',z: 19, en: 0.82, radius: 0.54, color: '#8f40d4' },
    Ca: { name_th: 'แคลเซียม',  z: 20, en: 1.00, radius: 0.50, color: '#3dff00' },
    Fe: { name_th: 'เหล็ก',     z: 26, en: 1.83, radius: 0.46, color: '#e06633' },
    Cu: { name_th: 'ทองแดง',    z: 29, en: 1.90, radius: 0.45, color: '#c88033' },
    Zn: { name_th: 'สังกะสี',   z: 30, en: 1.65, radius: 0.45, color: '#7d80b0' },
    Br: { name_th: 'โบรมีน',    z: 35, en: 2.96, radius: 0.45, color: '#a62929' },
    I:  { name_th: 'ไอโอดีน',   z: 53, en: 2.66, radius: 0.48, color: '#940094' },
    Xe: { name_th: 'ซีนอน',     z: 54, en: 2.60, radius: 0.49, color: '#429eb0' }
  };
  const CPK_COLORS = Object.fromEntries(Object.entries(ELEMENT_INFO).map(([el, info]) => [el, info.color]));

  const angleCoords = degrees => {
    const rad = degrees * Math.PI / 360;
    return [[Math.sin(rad), -Math.cos(rad), 0], [-Math.sin(rad), -Math.cos(rad), 0]];
  };
  const molecules = {
    CH4: { formula: 'CH₄', centre: 'C', atom: 'H', shape: 'ทรงสี่หน้า', angle: '109.47°', dirs: [[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]], lone: [] },
    NH3: { formula: 'NH₃', centre: 'N', atom: 'H', shape: 'พีระมิดฐานสามเหลี่ยม', angle: 'ประมาณ 107°', dirs: Array.from({length:3}, (_,i) => [.93*Math.cos(i*2*Math.PI/3),-.372,.93*Math.sin(i*2*Math.PI/3)]), lone: [[0,1,0]], polar: true },
    H2O: { formula: 'H₂O', centre: 'O', atom: 'H', shape: 'รูปงอ', angle: 'ประมาณ 104.5°', dirs: angleCoords(104.5), lone: [[0,.8,.6],[0,.8,-.6]], polar: true },
    CO2: { formula: 'CO₂', centre: 'C', atom: 'O', shape: 'เส้นตรง', angle: '180°', dirs: [[-1,0,0],[1,0,0]], lone: [], order: 2 },
    SF6: { formula: 'SF₆', centre: 'S', atom: 'F', shape: 'ทรงแปดหน้า', angle: '90° และ 180°', dirs: [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]], lone: [] }
  };
  const organelles = [
    ['นิวเคลียส', 'เก็บ DNA และควบคุมการแสดงออกของยีน', [.55,.55,.45], .53, '#c68ef4'],
    ['ไมโทคอนเดรีย', 'สร้าง ATP จากการหายใจระดับเซลล์', [-1,-.65,.66], .36, '#f39157', [1.42,.65,.7]],
    ['กอลจิแอพพาราตัส', 'ปรับแต่งและคัดแยกโปรตีนกับลิพิดก่อนส่งต่อ', [1.23,-.65,.35], .36, '#f6cc72', [1.2,.44,1]],
    ['เอนโดพลาสมิกเรติคูลัม', 'สร้างโปรตีนหรือไขมันตามชนิดของร่างแห', [-.55,.88,.4], .42, '#71c7f1', [1.48,.42,1]],
    ['แวคิวโอลกลาง', 'กักเก็บน้ำและช่วยรักษาแรงดันเต่งของเซลล์พืช', [.1,-.05,-.4], .86, '#43b6dd', [1.1,1.22,.7], true],
    ['คลอโรพลาสต์', 'สังเคราะห์ด้วยแสงและสร้างน้ำตาล', [-1.38,.35,.25], .34, '#9dd66a', [1.25,.62,.9], true]
  ];

  function perpUnit(dir) {
    const ref = Math.abs(dir[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0];
    return unit(cross(dir, ref));
  }

  function bondOffsets(order) {
    if (order === 3) return [[-0.11, 0.036, 1], [0, 0.036, 1], [0.11, 0.036, 1]];
    if (order === 2) return [[-0.085, 0.044, 1], [0.085, 0.044, 1]];
    if (order === 1.5) return [[-0.075, 0.052, 1], [0.075, 0.042, 0.55]];
    return [[0, 0.065, 1]];
  }

  function describeCustomMolecule(spec = {}) {
    const rawAtoms = Array.isArray(spec.atoms) ? spec.atoms : [];
    const atoms = rawAtoms.map((a, index) => {
      const element = String(a?.element || 'C').trim();
      const info = ELEMENT_INFO[element] || { name_th: element, z: null, en: null, radius: 0.38, color: '#94a3b8' };
      const p = a?.pos ?? a?.position ?? [0, 0, 0];
      const pos = [Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0];
      return {
        index,
        element,
        name_th: info.name_th,
        z: info.z,
        en: info.en,
        color: info.color,
        radius: info.radius,
        pos,
        label: a?.label ? String(a.label).trim() : `${element}${index + 1}`,
        charge: typeof a?.charge === 'number' && Number.isFinite(a.charge) ? a.charge : null,
        neighbors: []
      };
    });

    const rawBonds = Array.isArray(spec.bonds) ? spec.bonds : [];
    const bonds = [];
    for (const b of rawBonds) {
      const from = Array.isArray(b) ? b[0] : b?.from;
      const to = Array.isArray(b) ? b[1] : b?.to;
      const orderRaw = Array.isArray(b) ? b[2] : b?.order;
      const order = [1, 1.5, 2, 3].includes(Number(orderRaw)) ? Number(orderRaw) : 1;
      if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= atoms.length || to >= atoms.length || from === to) continue;
      const dist = len(vSub(atoms[to].pos, atoms[from].pos));
      bonds.push({ from, to, order, length: Number(dist.toFixed(3)) });
      atoms[from].neighbors.push({ index: to, element: atoms[to].element, label: atoms[to].label, order, length: Number(dist.toFixed(3)) });
      atoms[to].neighbors.push({ index: from, element: atoms[from].element, label: atoms[from].label, order, length: Number(dist.toFixed(3)) });
    }

    const rawLone = Array.isArray(spec.lone_pairs) ? spec.lone_pairs : [];
    const lonePairs = [];
    for (const lp of rawLone) {
      if (Array.isArray(lp) && lp.length === 3) {
        const dir = unit(lp.map(Number));
        lonePairs.push({ atom: null, pos: scale(dir, 1.0), dir });
      } else if (lp && typeof lp === 'object' && Number.isInteger(lp.atom) && lp.atom >= 0 && lp.atom < atoms.length && Array.isArray(lp.dir) && lp.dir.length === 3) {
        const dir = unit(lp.dir.map(Number));
        const anchor = atoms[lp.atom];
        lonePairs.push({ atom: lp.atom, pos: vAdd(anchor.pos, scale(dir, anchor.radius + 0.56)), dir });
      }
    }

    const formula = spec.formula ? String(spec.formula).trim() : atoms.map(a => a.element).join('');
    const shape = spec.shape ? String(spec.shape).trim() : '';
    const bond_angle = spec.bond_angle !== undefined && spec.bond_angle !== '' ? String(spec.bond_angle).trim() : '';
    const notes = spec.notes ? String(spec.notes).trim() : '';
    const polar = typeof spec.polar === 'boolean' ? spec.polar : null;

    // Auto-compute bounding radius to frame camera nicely
    let maxExtent = 1.5;
    for (const a of atoms) maxExtent = Math.max(maxExtent, len(a.pos) + a.radius);
    return { atoms, bonds, lonePairs, formula, shape, bond_angle, notes, polar, maxExtent };
  }

  function mount(target, spec = {}) {
    const wrap = document.createElement('section');
    wrap.className = 'spatial-lab';
    target.replaceChildren(wrap);
    const stage = add(wrap, 'div', '', 'spatial-stage');
    const hint = add(stage, 'span', 'กำลังเตรียมมุมมอง 3 มิติ…', 'spatial-overlay');
    hint.setAttribute('role', 'status');
    const controls = add(wrap, 'div', '', 'spatial-controls');
    const text = add(controls, 'p', '', 'spatial-reading');
    const detail = add(controls, 'p', '', 'hint spatial-atom-detail');
    const form = add(controls, 'div', '', 'spatial-form');
    text.setAttribute('aria-live', 'polite');
    const controller = new AbortController();
    const listen = (el, event, fn) => el.addEventListener(event, fn, { signal: controller.signal });
    let dead = false, paused = false, frame = 0, observer, renderer, orbit, camera, root, scene, fallback;
    const mode = ['vectors', 'molecules', 'cells'].includes(spec.scene) ? spec.scene : 'vectors';
    const hasCustomMolecule = mode === 'molecules' && Array.isArray(spec.atoms) && spec.atoms.length > 0;
    let a = [...(spec.a || [2, 2, 1])], b = [...(spec.b || [1, 0, 3])];
    let molecule = hasCustomMolecule ? '__custom__' : (molecules[spec.molecule] ? spec.molecule : 'CH4');
    let lone = true;
    let cell = spec.cell === 'animal' ? 'animal' : 'plant', selected = 0, selectedAtom = hasCustomMolecule ? 0 : -1;
    let activeDescription;

    function select(label, options, value, change) {
      const field = add(form, 'label', label);
      const control = add(field, 'select');
      options.forEach(([name, caption]) => control.add(new Option(caption, name)));
      control.value = value;
      listen(control, 'change', () => change(control.value));
      return control;
    }
    function vectorInputs(v, name) {
      const field = add(form, 'fieldset');
      add(field, 'legend', name);
      v.forEach((value, i) => {
        const label = add(field, 'label', 'xyz'[i]);
        const slider = add(label, 'input');
        slider.type = 'range'; slider.min = '-5'; slider.max = '5'; slider.step = '.25'; slider.value = value;
        const output = add(label, 'output', String(value));
        listen(slider, 'input', () => { v[i] = Number(slider.value); output.value = slider.value; refresh(); });
      });
    }

    let partControl, atomControl;
    const parts = () => organelles.map((part, i) => [part, i]).filter(([part]) => !part[6] || cell === 'plant');
    if (mode === 'vectors') {
      vectorInputs(a, 'เวกเตอร์ A');
      vectorInputs(b, 'เวกเตอร์ B');
    } else if (mode === 'molecules') {
      const options = [
        ...(hasCustomMolecule ? [['__custom__', (spec.formula || spec.title || 'โมเลกุลกำหนดเอง') + ' (กำหนดเอง)']] : []),
        ...Object.entries(molecules).map(([id, item]) => [id, item.formula])
      ];
      select('โมเลกุล', options, molecule, value => {
        molecule = value;
        selectedAtom = value === '__custom__' ? 0 : -1;
        updateAtomControl();
        refresh();
      });
      const field = add(form, 'label');
      const check = add(field, 'input');
      check.type = 'checkbox'; check.checked = lone;
      add(field, 'span', 'แสดงคู่โดดเดี่ยว');
      listen(check, 'change', () => { lone = check.checked; refresh(); });
      if (hasCustomMolecule) {
        atomControl = select('เลือกอะตอมเพื่อตรวจสอบ', [], '0', value => {
          selectedAtom = Number(value);
          refresh();
        });
        updateAtomControl();
      }
    } else {
      select('ชนิดเซลล์', [['plant', 'เซลล์พืช'], ['animal', 'เซลล์สัตว์']], cell, value => {
        cell = value; selected = 0; fillParts(); refresh();
      });
      partControl = select('ออร์แกเนลล์', [], String(selected), value => { selected = Number(value); refresh(); });
      fillParts();
    }

    function updateAtomControl() {
      if (!atomControl) return;
      atomControl.parentElement.hidden = molecule !== '__custom__';
      if (molecule !== '__custom__') return;
      const custom = describeCustomMolecule(spec);
      atomControl.replaceChildren(...custom.atoms.map(atom => new Option(`${atom.label} (${atom.element})`, String(atom.index))));
      atomControl.value = String(Math.max(0, Math.min(selectedAtom, custom.atoms.length - 1)));
    }
    function fillParts() {
      partControl.replaceChildren(...parts().map(([part, i]) => new Option(part[0], i)));
      partControl.value = String(selected);
    }
    const reset = add(controls, 'button', 'ตั้งมุมมองใหม่', 'btn-quiet');
    reset.type = 'button';
    listen(reset, 'click', () => { orbit?.reset(); requestDraw(); });

    function describe() {
      const marks = [], lines = [], arrows = [], loneMarkers = [];
      if (mode === 'vectors') {
        detail.textContent = '';
        const aa = dot(a, a), bb = dot(b, b), ab = dot(a, b);
        const projection = bb ? scale(b, ab / bb) : origin;
        const angle = aa && bb ? Math.acos(Math.min(1, Math.max(-1, ab / Math.sqrt(aa * bb)))) * 180 / Math.PI : null;
        text.textContent = 'A · B = ' + ab.toFixed(2) + '   |   มุม ' + (angle == null ? 'ไม่กำหนด' : angle.toFixed(1) + '°') +
          '   |   เส้นฉาย A บน B ' + (bb ? '(' + projection.map(x => x.toFixed(2)).join(', ') + ')' : 'ไม่กำหนด');
        arrows.push([origin, a, '#83a2ff'], [origin, b, '#60e6dc'], [origin, projection, '#ffc675']);
        if (bb) lines.push([a, projection, '#ffc675', 1]);
        return { marks, lines, arrows, loneMarkers, plane: [a, b] };
      }
      if (mode === 'molecules') {
        if (molecule === '__custom__') {
          const custom = describeCustomMolecule(spec);
          const headerParts = [custom.formula || spec.title || 'Custom Molecule'];
          if (custom.shape) headerParts.push(custom.shape);
          if (custom.bond_angle) headerParts.push('มุมพันธะ ' + custom.bond_angle);
          if (custom.polar !== null) headerParts.push(custom.polar ? 'โมเลกุลมีขั้ว' : 'โมเลกุลไม่มีขั้ว');
          if (custom.lonePairs.length) headerParts.push('คู่โดดเดี่ยว ' + custom.lonePairs.length + ' คู่');
          text.textContent = headerParts.join(' · ');

          for (const bond of custom.bonds) {
            lines.push([custom.atoms[bond.from].pos, custom.atoms[bond.to].pos, '#b1bdcf', bond.order]);
          }
          for (const atom of custom.atoms) {
            const isSelected = atom.index === selectedAtom;
            marks.push([atom.pos, atom.radius, atom.color, atom.label, null, atom.index, isSelected]);
          }
          if (lone) {
            for (const lp of custom.lonePairs) loneMarkers.push(lp.pos);
          }

          const picked = custom.atoms[selectedAtom];
          if (picked) {
            const nbrText = picked.neighbors.length
              ? picked.neighbors.map(n => `${n.label} (พันธะ ${n.order === 1.5 ? 'เรโซแนนซ์ 1.5' : n.order === 2 ? 'คู่' : n.order === 3 ? 'สาม' : 'เดี่ยว'}, ยาว ${n.length})`).join(', ')
              : 'ไม่มีพันธะที่ระบุ';
            const extras = [
              `${picked.label} — ${picked.name_th} (${picked.element})`,
              picked.z != null ? `Z=${picked.z}` : '',
              picked.en != null ? `EN=${picked.en}` : '',
              picked.charge != null ? `ประจุ ${picked.charge > 0 ? '+' : ''}${picked.charge}` : '',
              `พิกัด (${picked.pos.map(x => x.toFixed(2)).join(', ')})`,
              `ยึดเกาะกับ: ${nbrText}`
            ].filter(Boolean);
            detail.textContent = extras.join(' · ') + (custom.notes ? ` | หมายเหตุ: ${custom.notes}` : '');
          } else {
            detail.textContent = custom.notes || 'คลิกที่อะตอมในโมเดลเพื่อดูรายละเอียด';
          }
          return { marks, lines, arrows, loneMarkers, maxExtent: custom.maxExtent };
        }

        const model = molecules[molecule];
        const [centre, atom] = [model.centre, model.atom];
        const order = model.order || 1;
        text.textContent = model.formula + ' · ' + model.shape + ' · มุมพันธะ ' + model.angle + ' · ' + (model.polar ? 'โมเลกุลมีขั้ว' : 'โมเลกุลไม่มีขั้ว') + ' · คู่โดดเดี่ยวที่อะตอมกลาง ' + model.lone.length + ' คู่';
        const cInfo = ELEMENT_INFO[centre] || { color: '#94a3b8', radius: 0.45, name_th: centre };
        const aInfo = ELEMENT_INFO[atom] || { color: '#cbd5e1', radius: 0.28, name_th: atom };
        const presetAtoms = [{ element: centre, name_th: cInfo.name_th, pos: origin, z: cInfo.z, en: cInfo.en }];
        marks.push([origin, 0.47, CPK_COLORS[centre] || cInfo.color, centre, null, 0, selectedAtom === 0]);
        model.dirs.forEach((v, i) => {
          const pos = scale(unit(v), 1.65);
          lines.push([origin, pos, '#b1bdcf', order]);
          marks.push([pos, 0.28, CPK_COLORS[atom] || aInfo.color, atom, null, i + 1, selectedAtom === i + 1]);
          presetAtoms.push({ element: atom, name_th: aInfo.name_th, pos, z: aInfo.z, en: aInfo.en });
        });
        if (lone) for (const v of model.lone) loneMarkers.push(scale(unit(v), 0.98));
        if (model.polar) arrows.push([[0, -2.25, 0], [0, -0.82, 0], '#ffd16d']);
        const picked = selectedAtom >= 0 ? presetAtoms[selectedAtom] : null;
        detail.textContent = picked
          ? `อะตอมที่เลือก: ${picked.element} (${picked.name_th}) · Z=${picked.z ?? '-'} · EN=${picked.en ?? '-'}`
          : 'คลิกที่อะตอมในโมเดลเพื่อตรวจสอบธาตุและค่า EN';
        return { marks, lines, arrows, loneMarkers, maxExtent: 2.3 };
      }
      detail.textContent = '';
      const part = organelles[selected];
      text.textContent = part[0] + ' — ' + part[1];
      for (const [[label, , pos, size, color, stretch], i] of parts()) {
        marks.push([pos, size, i === selected ? '#fff1b3' : color, label, stretch, i, i === selected]);
      }
      return { marks, lines, arrows, loneMarkers, cell };
    }

    function release(group) {
      group?.traverse(item => {
        item.geometry?.dispose();
        for (const material of [].concat(item.material || [])) material.dispose();
      });
      group?.clear();
    }

    let three;
    function rebuild() {
      if (!root) return;
      const T = three;
      release(root);
      const { marks, lines, arrows, loneMarkers, plane, cell: cellType } = activeDescription;
      const vec = v => new T.Vector3(...v);
      for (const [start, end, color, order = 1] of lines) {
        if (mode === 'molecules') {
          const dirArr = vSub(end, start);
          const dLen = len(dirArr);
          if (dLen < 0.001) continue;
          const dUnit = unit(dirArr);
          const side = perpUnit(dUnit);
          const startV = vec(start), endV = vec(end), direction = endV.clone().sub(startV).normalize();
          for (const [offset, radius, opacity] of bondOffsets(order)) {
            const shift = vec(scale(side, offset));
            const bond = new T.Mesh(
              new T.CylinderGeometry(radius, radius, dLen, 10),
              new T.MeshStandardMaterial({ color, roughness: 0.45, ...(opacity < 1 ? { transparent: true, opacity } : {}) })
            );
            bond.position.copy(startV.clone().lerp(endV, 0.5).add(shift));
            bond.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction);
            root.add(bond);
          }
        } else {
          root.add(new T.Line(new T.BufferGeometry().setFromPoints([vec(start), vec(end)]), new T.LineBasicMaterial({ color })));
        }
      }
      for (const lpPos of (loneMarkers || [])) {
        const lobe = new T.Mesh(
          new T.SphereGeometry(0.22, 18, 12),
          new T.MeshStandardMaterial({ color: '#c28aff', transparent: true, opacity: 0.58, roughness: 0.25 })
        );
        lobe.position.set(...lpPos);
        root.add(lobe);
      }
      for (const [start, end, color] of arrows) {
        const direction = vec(end).sub(vec(start)), length = direction.length();
        if (length) root.add(new T.ArrowHelper(direction.normalize(), vec(start), length, color, Math.min(0.30, length * 0.3), 0.15));
      }
      for (const child of root.children) if (child.isArrowHelper || child.type === 'ArrowHelper') child.traverse(item => {
        if (item.geometry) item.geometry = item.geometry.clone();
      });
      for (const [pos, size, color, label, stretch, id, isSelected] of marks) {
        const mat = new T.MeshStandardMaterial({
          color,
          roughness: 0.42,
          ...(isSelected && mode === 'molecules' ? { emissive: '#2dd4bf', emissiveIntensity: 0.35 } : {})
        });
        const mesh = new T.Mesh(new T.SphereGeometry(size, 24, 16), mat);
        mesh.position.set(...pos);
        if (stretch) mesh.scale.set(...stretch);
        if (mode === 'molecules') mesh.userData.atomIndex = id;
        mesh.userData.part = id;
        mesh.name = label;
        root.add(mesh);
        if (isSelected && mode === 'molecules') {
          const halo = new T.Mesh(
            new T.SphereGeometry(size * 1.24, 18, 12),
            new T.MeshBasicMaterial({ color: '#2dd4bf', wireframe: true, transparent: true, opacity: 0.55 })
          );
          halo.position.set(...pos);
          root.add(halo);
        }
      }
      if (plane) {
        const [u, v] = plane.map(vec);
        if (u.clone().cross(v).length() > 0.001) {
          u.normalize().multiplyScalar(3.5); v.normalize().multiplyScalar(3.5);
          const corners = [u.clone().add(v), u.clone().sub(v), u.clone().negate().sub(v), v.clone().sub(u)];
          const geometry = new T.BufferGeometry().setFromPoints(corners);
          geometry.setIndex([0, 1, 2, 0, 2, 3]);
          root.add(new T.Mesh(geometry, new T.MeshBasicMaterial({ color: '#5683dd', opacity: 0.17, transparent: true, depthWrite: false, side: T.DoubleSide })));
        }
        root.add(new T.AxesHelper(5));
        const grid = new T.GridHelper(10, 10, 0x647c92, 0x34475d); grid.position.y = -0.01; root.add(grid);
      }
      if (cellType) {
        const shell = cellType === 'plant'
          ? new T.BoxGeometry(3.65, 2.95, 1.5)
          : new T.SphereGeometry(1, 36, 24, 0, Math.PI * 2, 0, Math.PI / 2);
        const membrane = new T.Mesh(shell, new T.MeshStandardMaterial({
          color: cellType === 'plant' ? '#58c49b' : '#69b4e5', opacity: 0.28, transparent: true, side: T.DoubleSide, depthWrite: false
        }));
        if (cellType === 'plant') { membrane.position.z = -0.74; }
        else { membrane.rotation.x = -Math.PI / 2; membrane.scale.set(1.85, 1.55, 1.45); }
        root.add(membrane);
      }
    }

    function drawFallback() {
      if (!fallback) return;
      const ctx = fallback.getContext('2d');
      if (!ctx) return;
      const width = fallback.width = 640, height = fallback.height = 360;
      const ext = activeDescription.maxExtent || 2.3;
      const factor = mode === 'vectors' ? 27 : Math.min(62, 130 / Math.max(1.2, ext));
      const pt = ([x, y, z]) => [width / 2 + (x - z * 0.45) * factor, height / 2 - (y + z * 0.33) * factor];
      const markLine = ([start, end, color, order = 1]) => {
        const [x1, y1] = pt(start), [x2, y2] = pt(end);
        const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy) || 1;
        const nx = -dy / d, ny = dx / d;
        const offsets = order === 3 ? [-5, 0, 5] : (order === 2 || order === 1.5) ? [-3.5, 3.5] : [0];
        ctx.strokeStyle = color; ctx.lineWidth = order === 3 ? 2 : 3;
        offsets.forEach((off, idx) => {
          ctx.save();
          if (order === 1.5 && idx === 1) ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(x1 + nx * off, y1 + ny * off);
          ctx.lineTo(x2 + nx * off, y2 + ny * off);
          ctx.stroke();
          ctx.restore();
        });
      };
      ctx.clearRect(0, 0, width, height);
      if (mode === 'cells') {
        ctx.strokeStyle = '#6db5a4'; ctx.lineWidth = 5; ctx.beginPath();
        if (cell === 'plant') ctx.roundRect(170, 65, 300, 230, 24); else ctx.ellipse(320, 180, 150, 103, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (activeDescription.plane) for (const v of [[5,0,0],[0,5,0],[0,0,5]]) markLine([scale(v,-1), v, '#587186', 1]);
      [...activeDescription.lines, ...activeDescription.arrows].forEach(markLine);
      for (const lp of (activeDescription.loneMarkers || [])) {
        const [x, y] = pt(lp);
        ctx.fillStyle = 'rgba(194,138,255,0.55)'; ctx.beginPath(); ctx.arc(x, y, 0.22 * factor, 0, Math.PI * 2); ctx.fill();
      }
      for (const [p, size, color, label, , , isSelected] of activeDescription.marks) {
        const [x, y] = pt(p);
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, size * factor, 0, Math.PI * 2); ctx.fill();
        if (isSelected && mode === 'molecules') {
          ctx.strokeStyle = '#2dd4bf'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, size * factor + 4, 0, Math.PI * 2); ctx.stroke();
        }
        if (label && mode === 'molecules') {
          ctx.font = 'bold 14px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#0f172a'; ctx.fillText(label, x, y + 5);
        }
      }
    }

    function requestDraw() {
      if (dead || paused || frame || !renderer) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!dead && !paused) renderer?.render(scene, camera);
      });
    }
    function refresh() {
      activeDescription = describe();
      rebuild(); drawFallback(); requestDraw();
    }
    function useFallback() {
      if (dead || fallback) return;
      observer?.disconnect();
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      release(root); root = null;
      orbit?.dispose(); orbit = null;
      renderer?.dispose(); renderer?.forceContextLoss(); renderer = null;
      reset.hidden = true;
      stage.querySelector('canvas')?.remove();
      hint.textContent = 'มุมมอง 2D · ยังปรับค่าและเลือกส่วนประกอบได้';
      fallback = add(stage, 'canvas');
      fallback.setAttribute('aria-label', 'ภาพฉายในสองมิติ');
      drawFallback();
    }

    refresh();
    Promise.all([import('/assets/three/three.module.min.js'), import('/assets/orbit-controls.js')]).then(([T, { OrbitControls }]) => {
      if (dead) return;
      three = T;
      const gl = add(stage, 'canvas');
      const context = gl.getContext('webgl2', { antialias: true, alpha: true });
      if (!context) { useFallback(); return; }
      renderer = new T.WebGLRenderer({ canvas: gl, context, antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
      scene = new T.Scene();
      root = new T.Group(); scene.add(root);
      scene.add(new T.HemisphereLight(0xe8f5ff, 0x557091, 2.5));
      const light = new T.DirectionalLight(0xfff2d7, 2.4); light.position.set(2, 5, 5); scene.add(light);
      const camDist = mode === 'vectors' ? [9, 7, 10] : [Math.max(4, (activeDescription.maxExtent || 2.3) * 1.9), Math.max(3, (activeDescription.maxExtent || 2.3) * 1.3), Math.max(5.5, (activeDescription.maxExtent || 2.3) * 2.5)];
      camera = new T.PerspectiveCamera(43, 1, 0.1, 120); camera.position.set(...camDist);
      orbit = new OrbitControls(camera, gl);
      orbit.minDistance = 2; orbit.maxDistance = 40; orbit.addEventListener('change', requestDraw);
      const resize = () => {
        const width = stage.clientWidth, height = stage.clientHeight;
        if (!width || !height || !renderer) return;
        renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix(); requestDraw();
      };
      observer = new ResizeObserver(resize); observer.observe(stage);
      let start = [0, 0];
      listen(gl, 'pointerdown', event => { start = [event.clientX, event.clientY]; });
      listen(gl, 'pointerup', event => {
        if ((mode !== 'cells' && mode !== 'molecules') || Math.hypot(start[0] - event.clientX, start[1] - event.clientY) > 5) return;
        const rect = gl.getBoundingClientRect();
        const ray = new T.Raycaster();
        ray.setFromCamera(new T.Vector2(2 * (event.clientX - rect.x) / rect.width - 1, 1 - 2 * (event.clientY - rect.y) / rect.height), camera);
        const hit = ray.intersectObjects(root.children).find(item => item.object.userData.part !== undefined);
        if (!hit) return;
        if (mode === 'cells') {
          selected = hit.object.userData.part;
          partControl.value = String(selected);
        } else if (mode === 'molecules') {
          selectedAtom = hit.object.userData.atomIndex;
          if (atomControl && !atomControl.parentElement.hidden) atomControl.value = String(selectedAtom);
        }
        refresh();
      });
      listen(gl, 'webglcontextlost', event => { event.preventDefault(); useFallback(); });
      hint.textContent = mode === 'molecules'
        ? 'ลากเพื่อหมุน · ซูมด้วยล้อเมาส์ · คลิกอะตอมเพื่อตรวจสอบธาตุ'
        : 'ลากเพื่อหมุน · ใช้ล้อเมาส์หรือจีบเพื่อซูม';
      rebuild(); resize();
    }).catch(useFallback);

    function dispose() {
      if (dead) return;
      dead = true; controller.abort();
      if (frame) cancelAnimationFrame(frame);
      observer?.disconnect(); orbit?.dispose(); release(root);
      renderer?.dispose(); renderer?.forceContextLoss();
    }
    return { dispose, destroy: dispose, setPaused(value) { paused = value; if (!paused) requestDraw(); } };
  }

  const api = { mount, CPK_COLORS, ELEMENT_INFO, describeCustomMolecule };
  host.StemSpatialLab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
