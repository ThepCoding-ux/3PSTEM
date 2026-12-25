/* Tier 2 Curated PhET & GeoGebra Interactive Simulation Catalog */
((host) => {
  const CATALOG = [
    // --- Physics: Mechanics (5) ---
    { id: 'phet-projectile-motion', renderer: 'phet', subject_id: 'physics', chapter_id: 'physics.mechanics', title: 'การเคลื่อนที่แบบโพรเจกไทล์ (Projectile Motion)', summary: 'ปรับมุมยิง ความเร็วต้น มวล และแรงต้านอากาศเพื่อดูวิถีและเวกเตอร์', url: 'https://phet.colorado.edu/sims/html/projectile-motion/latest/projectile-motion_all.html' },
    { id: 'phet-forces-motion', renderer: 'phet', subject_id: 'physics', chapter_id: 'physics.mechanics', title: 'แรงและการเคลื่อนที่ (Forces & Motion: Basics)', summary: 'ทดลองกฎข้อที่ 1–2 ของนิวตัน แรงเสียดทาน และแรงลัพธ์', url: 'https://phet.colorado.edu/sims/html/forces-and-motion-basics/latest/forces-and-motion-basics_all.html' },
    { id: 'phet-energy-skate', renderer: 'phet', subject_id: 'physics', chapter_id: 'physics.mechanics', title: 'อนุรักษ์พลังงาน (Energy Skate Park)', summary: 'สังเกตการเปลี่ยนพลังงานจลน์ พลังงานศักย์ และพลังงานความร้อน', url: 'https://phet.colorado.edu/sims/html/energy-skate-park/latest/energy-skate-park_all.html' },
    { id: 'phet-pendulum', renderer: 'phet', subject_id: 'physics', chapter_id: 'physics.mechanics', title: 'ลูกตุ้มอย่างง่าย (Pendulum Lab)', summary: 'วัดคาบการแกว่งเทียบกับความยาวเชือก มุมเริ่มต้น และค่า g', url: 'https://phet.colorado.edu/sims/html/pendulum-lab/latest/pendulum-lab_all.html' },
    { id: 'phet-springs', renderer: 'phet', subject_id: 'physics', chapter_id: 'physics.mechanics', title: 'มวลและสปริง (Masses and Springs)', summary: 'ศึกษากฎของฮุก การสั่น SHM และสมดุลของสปริง', url: 'https://phet.colorado.edu/sims/html/masses-and-springs/latest/masses-and-springs_all.html' },

    // --- Physics: Waves & Optics (3) ---
    { id: 'phet-wave-interference', renderer: 'phet', subject_id: 'physics', chapter_id: 'physics.waves', title: 'การแทรกสอดและเลี้ยวเบนของคลื่น (Wave Interference)', summary: 'จำลองคลื่นน้ำ เสียง และแสงผ่านสลิตคู่และสลิตเดี่ยว', url: 'https://phet.colorado.edu/sims/html/wave-interference/latest/wave-interference_all.html' },
    { id: 'phet-geometric-optics', renderer: 'phet', subject_id: 'physics', chapter_id: 'physics.waves', title: 'ทัศนศาสตร์เชิงเรขาคณิต (Geometric Optics)', summary: 'เขียนแผนภาพรังสีแสงผ่านเลนส์นูน เลนส์เว้า และกระจกโค้ง', url: 'https://phet.colorado.edu/sims/html/geometric-optics/latest/geometric-optics_all.html' },
    { id: 'phet-bending-light', renderer: 'phet', subject_id: 'physics', chapter_id: 'physics.waves', title: 'การหักเหของแสง (Bending Light)', summary: 'ทดลองกฎของสเนลล์ การสะท้อนกลับหมด และปริซึม', url: 'https://phet.colorado.edu/sims/html/bending-light/latest/bending-light_all.html' },

    // --- Physics: Electricity & Magnetism (2) ---
    { id: 'phet-circuit-dc', renderer: 'phet', subject_id: 'physics', chapter_id: 'physics.electricity', title: 'ต่อวงจรไฟฟ้ากระแสตรง (Circuit Construction Kit: DC)', summary: 'ต่อถ่านไฟฉาย ตัวต้านทาน หลอดไฟ สวิตช์ และวัดด้วยแอมมิเตอร์/โวลต์มิเตอร์', url: 'https://phet.colorado.edu/sims/html/circuit-construction-kit-dc/latest/circuit-construction-kit-dc_all.html' },
    { id: 'phet-charges-fields', renderer: 'phet', subject_id: 'physics', chapter_id: 'physics.electricity', title: 'สนามไฟฟ้าและศักย์ไฟฟ้า (Charges and Fields)', summary: 'วางประจุบวก-ลบเพื่อดูเวกเตอร์สนามไฟฟ้าและเส้นสมศักย์', url: 'https://phet.colorado.edu/sims/html/charges-and-fields/latest/charges-and-fields_all.html' },

    // --- Physics: Thermo & Gas Laws (1) ---
    { id: 'phet-gas-properties', renderer: 'phet', subject_id: 'physics', chapter_id: 'physics.thermo', title: 'สมบัติของแก๊สและกฎแก๊สอุดมคติ (Gas Properties)', summary: 'ทดลองความสัมพันธ์ P, V, T, n และพลังงานจลน์โมเลกุล', url: 'https://phet.colorado.edu/sims/html/gas-properties/latest/gas-properties_all.html' },

    // --- Chemistry: Structure (2) ---
    { id: 'phet-molecule-shapes', renderer: 'phet', subject_id: 'chemistry', chapter_id: 'chemistry.structure', title: 'รูปร่างโมเลกุล 3 มิติ VSEPR (Molecule Shapes)', summary: 'หมุนดูมุมพันธะ คู่โดดเดี่ยว และเรขาคณิตโมเลกุลจริงเทียบทฤษฎี', url: 'https://phet.colorado.edu/sims/html/molecule-shapes/latest/molecule-shapes_all.html' },
    { id: 'phet-build-molecule', renderer: 'phet', subject_id: 'chemistry', chapter_id: 'chemistry.structure', title: 'ประกอบโมเลกุล (Build a Molecule)', summary: 'ฝึกต่ออะตอมเป็นโมเลกุลตามสูตรเคมีและดูแบบจำลอง 3 มิติ', url: 'https://phet.colorado.edu/sims/html/build-a-molecule/latest/build-a-molecule_all.html' },

    // --- Chemistry: Reactions (5) ---
    { id: 'phet-acid-base', renderer: 'phet', subject_id: 'chemistry', chapter_id: 'chemistry.reactions', title: 'สารละลายกรด-เบส (Acid-Base Solutions)', summary: 'เทียบกรดแก่/อ่อน เบสแก่/อ่อน ไอออนในสารละลาย และค่าการนำไฟฟ้า', url: 'https://phet.colorado.edu/sims/html/acid-base-solutions/latest/acid-base-solutions_all.html' },
    { id: 'phet-ph-scale', renderer: 'phet', subject_id: 'chemistry', chapter_id: 'chemistry.reactions', title: 'มาตรา pH (pH Scale)', summary: 'วัด pH และความเข้มข้น [H₃O⁺] / [OH⁻] ของสารละลายเจือจาง', url: 'https://phet.colorado.edu/sims/html/ph-scale/latest/ph-scale_all.html' },
    { id: 'phet-limiting-reagent', renderer: 'phet', subject_id: 'chemistry', chapter_id: 'chemistry.reactions', title: 'สารกำหนดปริมาณ (Reactants, Products and Leftovers)', summary: 'ฝึกหาปริมาณสัมพันธ์ สารกำหนดปริมาณ และสารที่เหลือหลังปฏิกิริยา', url: 'https://phet.colorado.edu/sims/html/reactants-products-and-leftovers/latest/reactants-products-and-leftovers_all.html' },
    { id: 'phet-balancing-eq', renderer: 'phet', subject_id: 'chemistry', chapter_id: 'chemistry.reactions', title: 'ดุลสมการเคมี (Balancing Chemical Equations)', summary: 'ฝึกดุลสมการเคมีพร้อมตาชั่งเปรียบเทียบจำนวนอะตอมสองฝั่ง', url: 'https://phet.colorado.edu/sims/html/balancing-chemical-equations/latest/balancing-chemical-equations_all.html' },
    { id: 'phet-molarity', renderer: 'phet', subject_id: 'chemistry', chapter_id: 'chemistry.reactions', title: 'ความเข้มข้นโมลาร์ (Molarity)', summary: 'ปรับจำนวนโมลและปริมาตรเพื่อสังเกตความเข้มข้นและจุดอิ่มตัว', url: 'https://phet.colorado.edu/sims/html/molarity/latest/molarity_all.html' },

    // --- Biology (3) ---
    { id: 'phet-gene-expression', renderer: 'phet', subject_id: 'biology', chapter_id: 'biology.genetics', title: 'การแสดงออกของยีน (Gene Expression Essentials)', summary: 'จำลองการถอดรหัส (Transcription) และแปลรหัส (Translation) สู่โปรตีน', url: 'https://phet.colorado.edu/sims/html/gene-expression-essentials/latest/gene-expression-essentials_all.html' },
    { id: 'phet-natural-selection', renderer: 'phet', subject_id: 'biology', chapter_id: 'biology.ecology', title: 'การคัดเลือกโดยธรรมชาติ (Natural Selection)', summary: 'จำลองประชากรกระต่ายภายใต้การกลายพันธุ์และปัจจัยคัดเลือก', url: 'https://phet.colorado.edu/sims/html/natural-selection/latest/natural-selection_all.html' },
    { id: 'phet-neuron', renderer: 'phet', subject_id: 'biology', chapter_id: 'biology.physiology', title: 'เซลล์ประสาทและศักย์ไฟฟ้าทำงาน (Neuron)', summary: 'สังเกตการเปิด-ปิดช่อง Na⁺/K⁺ ระหว่างเกิด Action Potential', url: 'https://phet.colorado.edu/sims/html/neuron/latest/neuron_all.html' },

    // --- Math: PhET (4) ---
    { id: 'phet-quadratics', renderer: 'phet', subject_id: 'math', chapter_id: 'math.algebra', title: 'กราฟสมการกำลังสอง (Graphing Quadratics)', summary: 'สำรวจจุดยอด แกนสมมาตร โฟกัส และไดเรกตริกซ์ของพาราโบลา', url: 'https://phet.colorado.edu/sims/html/graphing-quadratics/latest/graphing-quadratics_all.html' },
    { id: 'phet-vector-addition', renderer: 'phet', subject_id: 'math', chapter_id: 'math.algebra', title: 'การบวกเวกเตอร์ (Vector Addition)', summary: 'ลากเวกเตอร์ดูผลบวก ผลต่าง และองค์ประกอบแกน x–y', url: 'https://phet.colorado.edu/sims/html/vector-addition/latest/vector-addition_all.html' },
    { id: 'phet-calculus-grapher', renderer: 'phet', subject_id: 'math', chapter_id: 'math.calculus', title: 'กราฟอนุพันธ์และปริพันธ์ (Calculus Grapher)', summary: 'ดัดเส้นกราฟ f(x) แล้วดู f′(x) และ ∫f(x)dx เปลี่ยนตามทันที', url: 'https://phet.colorado.edu/sims/html/calculus-grapher/latest/calculus-grapher_all.html' },
    { id: 'phet-plinko-prob', renderer: 'phet', subject_id: 'math', chapter_id: 'math.combinatorics', title: 'ความน่าจะเป็นและการแจกแจงทวินาม (Plinko Probability)', summary: 'ทดลองปล่อยลูกบอลดูการแจกแจงทวินามเทียบกับทฤษฎี', url: 'https://phet.colorado.edu/sims/html/plinko-probability/latest/plinko-probability_all.html' },

    // --- Math: Verified GeoGebra Embeds (3) ---
    { id: 'ggb-circle-theorems', renderer: 'geogebra', subject_id: 'math', chapter_id: 'math.geometry', title: 'ทฤษฎีบทวงกลม (Interactive Circle Theorems)', summary: 'ลากจุดบนวงกลมเพื่อพิสูจน์มุมที่จุดศูนย์กลาง สี่เหลี่ยมแนบใน และเส้นสัมผัส', url: 'https://www.geogebra.org/material/iframe/id/EzaeAWNH' },
    { id: 'ggb-unit-circle', renderer: 'geogebra', subject_id: 'math', chapter_id: 'math.algebra', title: 'วงกลมหนึ่งหน่วย (Interactive Unit Circle)', summary: 'สำรวจค่า sin, cos, tan และเรเดียนบนวงกลมหนึ่งหน่วย', url: 'https://www.geogebra.org/material/iframe/id/nv9vex3X' },
    { id: 'ggb-tangent-derivative', renderer: 'geogebra', subject_id: 'math', chapter_id: 'math.calculus', title: 'เส้นสัมผัสและอนุพันธ์บนวงกลมหนึ่งหน่วย', summary: 'เชื่อมโยงความชันเส้นสัมผัสกับฟังก์ชันตรีโกณมิติและอนุพันธ์', url: 'https://www.geogebra.org/material/iframe/id/ZJgHPufe' }
  ];

  function list() {
    return CATALOG.slice();
  }

  function bySubject(subjectId) {
    return subjectId ? CATALOG.filter(item => item.subject_id === subjectId) : CATALOG.slice();
  }

  function byChapter(chapterId) {
    return chapterId ? CATALOG.filter(item => item.chapter_id === chapterId) : [];
  }

  function search({ subject_id = '', chapter_id = '', q = '', renderer = '' } = {}) {
    const term = String(q || '').trim().toLowerCase();
    return CATALOG.filter(item => {
      if (subject_id && item.subject_id !== subject_id) return false;
      if (chapter_id && item.chapter_id !== chapter_id) return false;
      if (renderer && item.renderer !== renderer) return false;
      if (term) {
        const hay = `${item.title} ${item.summary} ${item.subject_id} ${item.chapter_id} ${item.renderer}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }

  const api = { CATALOG, list, bySubject, byChapter, search };
  host.StemPhetCatalog = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
