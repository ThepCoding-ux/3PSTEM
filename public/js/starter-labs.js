(function (host) {
  const LABS = [
    { id:'showcase-vectors', subject_id:'math', chapter_id:'math.geometry', renderer:'threejs',
      spec:{ scene:'vectors', title:'เวกเตอร์และระนาบในสามมิติ' } },
    { id:'showcase-molecules', subject_id:'chemistry', chapter_id:'chemistry.structure', renderer:'threejs',
      spec:{ scene:'molecules', title:'รูปร่างโมเลกุล VSEPR' } },
    { id:'showcase-cells', subject_id:'biology', chapter_id:'biology.cell', renderer:'threejs',
      spec:{ scene:'cells', title:'เซลล์พืชและเซลล์สัตว์' } },

    {
      id: 'starter-calculus-3d',
      subject_id: 'math',
      chapter_id: 'math.calculus',
      renderer: 'surface_3d',
      visibility: 'always',
      question_title: 'พื้นผิว 3 มิติและเกรเดียนต์ของฟังก์ชันหลายตัวแปร',
      spec: {
        title: 'Saddle, Paraboloid และ Multivariable Surface',
        expr: 'sin(x)*cos(y) + 0.12*(x^2 - y^2)',
        range: [-4, 4],
        zScale: 1.15,
        probe: [0.8, -0.6],
        caption: 'ลากเพื่อหมุนมุมมอง 3 มิติ ปรับจุดสำรวจ P(x0, y0) เพื่อดูความชันย่อยและระนาบสัมผัสแบบเรียลไทม์'
      }
    },
    {
      id: 'starter-calculus-2d',
      subject_id: 'math',
      chapter_id: 'math.calculus',
      renderer: 'graph_2d',
      visibility: 'always',
      question_title: 'อนุพันธ์ เส้นสัมผัส และปริพันธ์จำกัดเขต',
      spec: {
        title: 'อนุพันธ์และพื้นที่ใต้กราฟ',
        functions: [
          { expr: 'a*sin(k*x) + 0.25*x^2', label: 'f(x)', color: '#2dd4bf' },
          { expr: 'a*k*cos(k*x) + 0.5*x', label: "f'(x)", color: '#38bdf8' }
        ],
        params: [
          { name: 'a', min: -3, max: 3, step: 0.1, value: 1.5, label: 'แอมพลิจูด a' },
          { name: 'k', min: 0.4, max: 4, step: 0.1, value: 1.2, label: 'ความถี่ k' }
        ],
        xDomain: [-5, 5],
        yDomain: [-4, 6],
        tangentAt: 1.0,
        integral: [-1.5, 2.0]
      }
    },
    {
      id: 'starter-geometry-circle',
      subject_id: 'math',
      chapter_id: 'math.geometry',
      renderer: 'jsxgraph',
      visibility: 'always',
      question_title: 'เรขาคณิตวิเคราะห์และรูปหลายเหลี่ยม',
      spec: {
        title: 'สามเหลี่ยมและจุดศูนย์กลางมวลเบื้องต้น',
        points: [
          { xy: [0, 0], label: 'A' },
          { xy: [6, 0], label: 'B' },
          { xy: [2.2, 4.5], label: 'C' },
          { xy: [3, 0], label: 'Ma' },
          { xy: [2.73, 1.5], label: 'G' }
        ],
        edges: [[0, 1], [1, 2], [2, 0], [2, 3], [0, 4], [1, 4]]
      }
    },
    {
      id: 'starter-algebra-waves',
      subject_id: 'math',
      chapter_id: 'math.algebra',
      renderer: 'graph_2d',
      visibility: 'always',
      question_title: 'พารามิเตอร์ของฟังก์ชันพหุนามและตรีโกณมิติ',
      spec: {
        title: 'การแปลงกราฟ f(x) = a sin(bx) + c',
        functions: [
          { expr: 'a*sin(b*x) + c', label: 'f(x)', color: '#2dd4bf' },
          { expr: '0.2*x^2 + c', label: 'พาราโบลาอ้างอิง', color: '#e5a84b' }
        ],
        params: [
          { name: 'a', min: 0.2, max: 3.5, step: 0.1, value: 1.6, label: 'a' },
          { name: 'b', min: 0.5, max: 4, step: 0.1, value: 1.4, label: 'b' },
          { name: 'c', min: -3, max: 3, step: 0.2, value: 0, label: 'c' }
        ],
        xDomain: [-6, 6],
        yDomain: [-5, 5],
        tangentAt: 0.5
      }
    },
    {
      id: 'starter-combinatorics-tree',
      subject_id: 'math',
      chapter_id: 'math.combinatorics',
      renderer: 'mermaid',
      visibility: 'always',
      question_title: 'แผนภาพต้นไม้และหลักการนับ',
      spec: {
        title: 'การแยกกรณีจัดหมู่ไม่ให้เกิดซ้ำ',
        nodes: ['เริ่มวิเคราะห์โจทย์', 'เงื่อนไขเรียงลำดับ', 'ใช้ P(n,r) แยกกรณี', 'ใช้ C(n,r) เลือกกลุ่ม', 'ตรวจเคสซ้ำและสมมาตร'],
        edges: [[0, 1], [1, 2], [1, 3], [2, 4], [3, 4]]
      }
    },
    {
      id: 'starter-physics-waves',
      subject_id: 'physics',
      chapter_id: 'physics.waves',
      renderer: 'optics_wave',
      visibility: 'always',
      question_title: 'การแทรกสอดของคลื่น 2 แหล่งอาพันธ์',
      spec: {
        title: 'Two-Source Wave Interference',
        mode: 'wave_interference',
        params: { wavelength: 1.4, separation: 3.2, frequency: 1.5, phaseShift: 0 }
      }
    },
    {
      id: 'starter-physics-optics',
      subject_id: 'physics',
      chapter_id: 'physics.waves',
      renderer: 'optics_wave',
      visibility: 'always',
      question_title: 'ทางเดินแสงผ่านเลนส์นูนและเลนส์เว้า',
      spec: {
        title: 'Thin Lens Ray Tracing',
        mode: 'ray_optics',
        params: { focalLength: 1.8, objectDist: 3.4, objectHeight: 1.2 }
      }
    },
    {
      id: 'starter-physics-projectile',
      subject_id: 'physics',
      chapter_id: 'physics.mechanics',
      renderer: 'optics_wave',
      visibility: 'always',
      question_title: 'การเคลื่อนที่แบบโพรเจกไทล์',
      spec: {
        title: 'Projectile Trajectory and Velocity Vector',
        mode: 'projectile',
        params: { v0: 22, angleDeg: 48, gravity: 9.8, height0: 0 }
      }
    },
    {
      id: 'starter-physics-shm',
      subject_id: 'physics',
      chapter_id: 'physics.mechanics',
      renderer: 'optics_wave',
      visibility: 'always',
      question_title: 'การสั่นแบบฮาร์มอนิกอย่างง่ายและเฟส',
      spec: {
        title: 'SHM Oscillator and Phase Circle',
        mode: 'shm',
        params: { amplitude: 2.2, omega: 2.4, phase0: 0, damping: 0.04 }
      }
    },
    {
      id: 'starter-physics-circuit',
      subject_id: 'physics',
      chapter_id: 'physics.electricity',
      renderer: 'circuit_sim',
      visibility: 'always',
      question_title: 'วงจรแบ่งแรงดันและกระแสตรง (Interactive Simulator)',
      spec: {
        title: 'DC Voltage Divider Starter Board',
        grid: { cols: 14, rows: 9 },
        components: [
          { id: 'v1', type: 'battery', x: 2, y: 4, rotation: 270, value: 12, unit: 'V', label: '12V' },
          { id: 'sw1', type: 'switch', x: 5, y: 2, rotation: 0, closed: true, label: 'S1' },
          { id: 'r1', type: 'resistor', x: 8, y: 2, rotation: 0, value: 100, unit: 'ohm', label: 'R1' },
          { id: 'b1', type: 'bulb', x: 11, y: 4, rotation: 90, value: 200, unit: 'ohm', label: 'L1' },
          { id: 'a1', type: 'ammeter', x: 6, y: 7, rotation: 180, label: 'A' },
          { id: 'gnd1', type: 'ground', x: 2, y: 7 }
        ],
        wires: [
          { from: [2, 3], to: [2, 2] },
          { from: [2, 2], to: [4, 2] },
          { from: [6, 2], to: [7, 2] },
          { from: [9, 2], to: [11, 2] },
          { from: [11, 2], to: [11, 3] },
          { from: [11, 5], to: [11, 7] },
          { from: [11, 7], to: [7, 7] },
          { from: [5, 7], to: [2, 7] },
          { from: [2, 7], to: [2, 5] }
        ],
        instructions: 'ต่อวงจรหรือสลับสวิตช์ S1 แล้วกดจำลองวงจร (Run) เพื่ออ่านค่ากระแสในแอมมิเตอร์และกำลังของหลอดไฟ'
      }
    },
    {
      id: 'starter-physics-thermo',
      subject_id: 'physics',
      chapter_id: 'physics.thermo',
      renderer: 'graph_2d',
      visibility: 'always',
      question_title: 'กราฟ P-V ของก๊าซอุดมคติและกระบวนการไอโซเทอร์มอล',
      spec: {
        title: 'Isothermal Curve P = nRT / V',
        functions: [
          { expr: 'a / max(0.2, x)', label: 'P(V) = k / V', color: '#38bdf8' },
          { expr: 'b / pow(max(0.2, x), 1.4)', label: 'Adiabatic', color: '#e5a84b' }
        ],
        params: [
          { name: 'a', min: 1, max: 12, step: 0.5, value: 6, label: 'nRT' },
          { name: 'b', min: 1, max: 14, step: 0.5, value: 8, label: 'k_ad' }
        ],
        xDomain: [0.4, 8],
        yDomain: [0, 10],
        integral: [1.5, 5.0]
      }
    },
    {
      id: 'starter-chem-titration',
      subject_id: 'chemistry',
      chapter_id: 'chemistry.reactions',
      renderer: 'chem_lab',
      visibility: 'always',
      question_title: 'เส้นโค้งไทเทรตกรดอ่อน-เบสแก่',
      spec: {
        title: 'Acid-Base Titration Lab',
        mode: 'titration',
        params: { acidConc: 0.1, acidVol: 25, baseConc: 0.1, titrantVol: 12.5, pKa: 4.76, weakAcid: true, indicator: 'phenolphthalein' },
        caption: 'ปรับปริมาตรเบสและ pKa เพื่อสังเกตจุดสมมูล โซนบัฟเฟอร์ และสีอินดิเคเตอร์'
      }
    },
    {
      id: 'starter-chem-equilibrium',
      subject_id: 'chemistry',
      chapter_id: 'chemistry.reactions',
      renderer: 'chem_lab',
      visibility: 'always',
      question_title: 'สมดุลเคมีและหลักของเลอชาเตอลิเยร์',
      spec: {
        title: 'Le Chatelier Equilibrium Lab',
        mode: 'equilibrium',
        params: { kc: 4.0, deltaH: -45, tempC: 25, pressure: 1, concA: 0.5, concB: 0.5, concC: 0.5 },
        caption: 'ลองปรับอุณหภูมิ ความดัน หรือเติมสารตั้งต้น/ผลิตภัณฑ์ แล้วสังเกตการเลื่อนของสมดุล (Q vs K)'
      }
    },
    {
      id: 'starter-chem-kinetics',
      subject_id: 'chemistry',
      chapter_id: 'chemistry.reactions',
      renderer: 'chem_lab',
      visibility: 'always',
      question_title: 'อัตราการเกิดปฏิกิริยาและตัวเร่งปฏิกิริยา',
      spec: {
        title: 'Reaction Kinetics and Activation Energy Lab',
        mode: 'kinetics',
        params: { order: 1, concA0: 1.0, tempC: 25, eaKj: 52, catalyzed: false },
        caption: 'เปรียบเทียบอันดับปฏิกิริยา 0/1/2 ครึ่งชีวิต t½ และผลของตัวเร่งปฏิกิริยาต่อพลังงานก่อกัมมันต์ Ea'
      }
    },
    {
      id: 'starter-chem-structure',
      subject_id: 'chemistry',
      chapter_id: 'chemistry.structure',
      renderer: 'surface_3d',
      visibility: 'always',
      question_title: 'พื้นผิวความหนาแน่นอิเล็กตรอนและศักย์โมเลกุล 3 มิติ',
      spec: {
        title: 'Orbital Amplitude Density Slice',
        expr: '2.2*(x^2 - y^2)*exp(-0.45*(x^2 + y^2))',
        range: [-3.5, 3.5],
        zScale: 1.4,
        probe: [1.1, 0.0],
        caption: 'จำลองรูปทรงออร์บิทัล 3d_{x^2-y^2} ในระนาบ 3 มิติ พร้อมจุดสำรวจค่าแอมพลิจูด',
        presets: [
          { label: '3d(x^2-y^2)', expr: '2.2*(x^2 - y^2)*exp(-0.45*(x^2 + y^2))' },
          { label: '2p Nodal Wave', expr: '2.5*x*exp(-0.4*(x^2 + y^2))' },
          { label: 'Bonding Sigma', expr: 'exp(-0.7*((x-1)^2 + y^2)) + exp(-0.7*((x+1)^2 + y^2))' }
        ]
      }
    },
    {
      id: 'starter-bio-cell',
      subject_id: 'biology',
      chapter_id: 'biology.cell',
      renderer: 'pathway_canvas',
      visibility: 'always',
      question_title: 'แผนผังวิถีการหายใจระดับเซลล์',
      spec: {
        title: 'Cellular Respiration Pathway',
        nodes: [
          { id: 'glc', label: 'Glucose (6C)', x: 80, y: 160, group: 'Cytosol', formula: '\\ce{C6H12O6}', detail: 'สารตั้งต้นคาร์บอน 6 อะตอมเข้าสู่กระบวนการไกลโคไลซิส' },
          { id: 'gly', label: 'Glycolysis', x: 250, y: 160, group: 'Cytosol', formula: '2\\text{ ATP} + 2\\text{ NADH}', detail: 'สลายกลูโคสได้ Pyruvate 2 โมเลกุลโดยไม่ใช้ออกซิเจน' },
          { id: 'pyr', label: 'Pyruvate Oxidation', x: 440, y: 160, group: 'Mitochondria', formula: '2\\text{ Acetyl-CoA}', detail: 'เปลี่ยน Pyruvate เป็น Acetyl-CoA ปลดปล่อย CO2' },
          { id: 'krebs', label: 'Krebs Cycle', x: 630, y: 90, group: 'Matrix', formula: '6\\text{ NADH} + 2\\text{ FADH}_2', detail: 'วัฏจักรกรดซิตริกสร้างตัวพาอิเล็กตรอนพลังงานสูง' },
          { id: 'etc', label: 'Oxidative Phosphorylation', x: 630, y: 240, group: 'Cristae', formula: '\\approx 28\\text{–}32\\text{ ATP}', detail: 'ลูกโซ่ขนส่งอิเล็กตรอนและคีโมออสโมซิสที่เยื่อชั้นในไมโทคอนเดรีย' },
          { id: 'atp_high', label: 'High ATP / Citrate', x: 250, y: 55, group: 'Regulation', detail: 'ยับยั้งเอนไซม์ PFK แบบ feedback inhibition เมื่อพลังงานเพียงพอ' }
        ],
        edges: [
          { from: 'glc', to: 'gly', kind: 'normal', label: 'PFK' },
          { from: 'gly', to: 'pyr', kind: 'activate', label: '2 Pyruvate' },
          { from: 'pyr', to: 'krebs', kind: 'normal', label: 'Acetyl-CoA' },
          { from: 'krebs', to: 'etc', kind: 'activate', label: 'NADH / FADH2' },
          { from: 'atp_high', to: 'gly', kind: 'inhibit', label: 'inhibit PFK' }
        ]
      }
    },
    {
      id: 'starter-bio-genetics',
      subject_id: 'biology',
      chapter_id: 'biology.genetics',
      renderer: 'pathway_canvas',
      visibility: 'always',
      question_title: 'Central Dogma และ Lac Operon Control',
      spec: {
        title: 'Gene Expression and Regulation',
        nodes: [
          { id: 'dna', label: 'DNA Template', x: 90, y: 140, group: 'Nucleus', formula: '3\'\\to 5\'\\text{ strand}', detail: 'สายต้นแบบสำหรับ RNA polymerase ยึดเกาะที่ promoter' },
          { id: 'mrna', label: 'Pre-mRNA & Splicing', x: 300, y: 140, group: 'Nucleus', detail: 'ตัด intron และต่อ exon ก่อนส่งออกผ่าน nuclear pore' },
          { id: 'ribo', label: 'Ribosome Translation', x: 520, y: 140, group: 'Cytoplasm', detail: 'แปลรหัส codon ทีละ 3 เบสเป็นสายพอลิเพปไทด์' },
          { id: 'rep', label: 'Repressor Protein', x: 300, y: 260, group: 'Regulation', detail: 'จับกับ operator เพื่อยับยั้งการถอดรหัสเมื่อไม่มีตัวกระตุ้น' }
        ],
        edges: [
          { from: 'dna', to: 'mrna', kind: 'normal', label: 'Transcription' },
          { from: 'mrna', to: 'ribo', kind: 'activate', label: 'mRNA Export' },
          { from: 'rep', to: 'dna', kind: 'inhibit', label: 'Block Operator' }
        ]
      }
    },
    {
      id: 'starter-bio-physiology',
      subject_id: 'biology',
      chapter_id: 'biology.physiology',
      renderer: 'pathway_canvas',
      visibility: 'always',
      question_title: 'ระบบควบคุมสมดุลยภาพและกระแสประสาท',
      spec: {
        title: 'Homeostasis and Action Potential Feedback',
        nodes: [
          { id: 'stim', label: 'Stimulus / Depolarization', x: 80, y: 140, group: 'Sensory', formula: 'V_m > -55\\text{ mV}', detail: 'การเปลี่ยนแปลงศักย์เยื่อหุ้มเซลล์ถึงค่าขีดเริ่ม' },
          { id: 'na', label: 'Na+ Channel Opens', x: 290, y: 80, group: 'Axon', formula: '\\text{Na}^+\\text{ influx}', detail: 'โซเดียมไอออนไหลเข้าเซลล์อย่างรวดเร็ว (+30 mV)' },
          { id: 'k', label: 'K+ Channel Opens', x: 500, y: 80, group: 'Axon', formula: '\\text{K}^+\\text{ efflux}', detail: 'โพแทสเซียมไหลออกเพื่อลดศักย์ไฟฟ้า (Repolarization)' },
          { id: 'pump', label: 'Na+/K+ ATPase Pump', x: 500, y: 220, group: 'Recovery', formula: '3\\text{Na}^+\\text{ out} : 2\\text{K}^+\\text{ in}', detail: 'ฟื้นฟู Resting Potential ที่ -70 mV' }
        ],
        edges: [
          { from: 'stim', to: 'na', kind: 'activate', label: 'Threshold' },
          { from: 'na', to: 'k', kind: 'normal', label: '+30 mV peak' },
          { from: 'k', to: 'pump', kind: 'reversible', label: 'Restore -70 mV' },
          { from: 'pump', to: 'na', kind: 'inhibit', label: 'Refractory' }
        ]
      }
    },
    {
      id: 'starter-bio-ecology',
      subject_id: 'biology',
      chapter_id: 'biology.ecology',
      renderer: 'graph_2d',
      visibility: 'always',
      question_title: 'กราฟการเติบโตของประชากรแบบ Logistic Growth',
      spec: {
        title: 'Logistic Growth N(t) = K / (1 + a exp(-bt))',
        functions: [
          { expr: 'k / (1 + a*exp(-b*max(0, x)))', label: 'N(t) ประชากร', color: '#4cc38a' }
        ],
        params: [
          { name: 'k', min: 40, max: 200, step: 10, value: 120, label: 'Carrying capacity K' },
          { name: 'b', min: 0.2, max: 2.0, step: 0.1, value: 0.8, label: 'อัตราเพิ่ม r' },
          { name: 'a', min: 1, max: 20, step: 1, value: 9, label: 'อัตราส่วนเริ่มต้น' }
        ],
        xDomain: [0, 12],
        yDomain: [0, 180],
        tangentAt: 2.8
      }
    }
  ];

  function forSubject(subjectId) {
    return subjectId ? LABS.filter(item => item.subject_id === subjectId) : LABS;
  }

  function forChapter(chapterId) {
    return chapterId ? LABS.filter(item => item.chapter_id === chapterId) : [];
  }

  const api = { LABS, forSubject, forChapter };
  host.StemStarterLabs = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
