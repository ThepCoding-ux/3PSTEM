(function (host) {
  'use strict';

  const BIO_CELLULAR_RESPIRATION = {
    schema_version: 1,
    title: 'Cellular Respiration Pathway',
    subtitle: 'การสลายกลูโคสระดับเซลล์เพื่อสร้างพลังงาน ATP พร้อมจำลองภาวะขาดออกซิเจนและการยับยั้งเอนไซม์',
    subject_label: 'ชีววิทยา',
    counters: [
      { id: 'atp', label: 'Net ATP', unit: 'ATP' },
      { id: 'nadh', label: 'NADH', unit: 'mol' },
      { id: 'fadh2', label: 'FADH2', unit: 'mol' },
      { id: 'co2', label: 'CO2', unit: 'mol' }
    ],
    nodes: [
      {
        id: 'glc', label: 'Glucose (6C)', group: 'Cytosol', x: 90, y: 185,
        depth: {
          L1_BASIC: 'น้ำตาลกลูโคส (คาร์บอน 6 อะตอม) เป็นเชื้อเพลิงหลักของเซลล์',
          L2_HS: 'C6H12O6 เข้าสู่เซลล์ผ่าน GLUT transporter แล้วถูกฟอสโฟรีเลตเป็น G6P เพื่อล็อกไว้ในเซลล์',
          L3_OLYMPIAD: 'Hexokinase (Km ต่ำ) และ Glucokinase ในตับ (Km สูง) ควบคุมการกักเก็บ G6P ก่อนเข้า Glycolysis',
          L4_UNI: 'Delta G รวมของการสลายกลูโคสแบบสมบูรณ์ประมาณ -2,870 kJ/mol หรือ -686 kcal/mol ในสภาวะมาตรฐาน'
        }
      },
      {
        id: 'gly', label: 'Glycolysis', group: 'Cytosol', x: 280, y: 185,
        depth: {
          L1_BASIC: 'แบ่งกลูโคสออกเป็น 2 โมเลกุลของ Pyruvate ได้พลังงานสุทธิ 2 ATP โดยไม่ต้องใช้ออกซิเจน',
          L2_HS: 'เกิดในไซโทพลาซึม ใช้ 2 ATP ช่วงลงทุน และสร้าง 4 ATP (สุทธิ 2 ATP) กับ 2 NADH ผ่าน Substrate-level phosphorylation',
          L3_OLYMPIAD: 'เอนไซม์ควบคุมสำคัญคือ PFK-1 ซึ่งถูกกระตุ้นด้วย AMP/F2,6BP และถูกยับยั้งด้วย ATP/Citrate',
          L4_UNI: '10 ปฏิกิริยาเอนไซม์ที่มีจุดเปลี่ยนพลังงานอิสระลบสูง 3 จุด ได้แก่ HK, PFK-1 และ Pyruvate Kinase'
        }
      },
      {
        id: 'ferm', label: 'Fermentation', group: 'Anaerobic', x: 280, y: 315,
        depth: {
          L1_BASIC: 'ทางเลือกรีไซเคิลเมื่อไม่มีออกซิเจน ทำให้เซลล์ยังได้ 2 ATP จาก Glycolysis ต่อไปได้',
          L2_HS: 'ในกล้ามเนื้อคนเปลี่ยน Pyruvate เป็น Lactic acid เพื่อคืน NAD+ กลับไปเลี้ยง Glycolysis',
          L3_OLYMPIAD: 'ยีสต์ใช้ Pyruvate decarboxylase และ Alcohol dehydrogenase สร้างเอทานอล + CO2',
          L4_UNI: 'การคืนรูป NAD+ ช่วยรักษาอัตราส่วน [NAD+]/[NADH] ให้ปฏิกิริยา GAPDH ดำเนินต่อได้แม้ ETC หยุด'
        }
      },
      {
        id: 'pfk_reg', label: 'High ATP / Citrate', group: 'Regulation', x: 280, y: 60,
        depth: {
          L1_BASIC: 'เมื่อเซลล์มีพลังงานพอแล้ว จะส่งสัญญาณชะลอการเผาผลาญน้ำตาล',
          L2_HS: 'Allosteric feedback inhibition ยับยั้งเอนไซม์ PFK-1 เพื่อลดอัตราการเกิด Glycolysis',
          L3_OLYMPIAD: 'Citrate ที่ล้นออกจากไมโทคอนเดรียจับกับ regulatory site ของ PFK-1 และลดความไวต่อ F6P',
          L4_UNI: 'การทำงานร่วมกันระหว่าง Energy Charge และ Fructose-2,6-bisphosphate ทำให้ตอบสนองต่อฮอร์โมนอินซูลิน/กลูคากอน'
        }
      },
      {
        id: 'pyr', label: 'Pyruvate Oxidation', group: 'Matrix', x: 480, y: 185,
        depth: {
          L1_BASIC: 'เปลี่ยน Pyruvate (3C) เป็น Acetyl-CoA (2C) ปล่อยก๊าซ CO2 ออกมา',
          L2_HS: 'เกิดขึ้นในเมทริกซ์ของไมโทคอนเดรีย ได้ 2 Acetyl-CoA, 2 NADH และ 2 CO2 ต่อ 1 กลูโคส',
          L3_OLYMPIAD: 'เร่งโดย Pyruvate Dehydrogenase Complex (PDH) ซึ่งต้องการโคเอนไซม์ 5 ชนิด (TPP, Lipoate, CoA, FAD, NAD+)',
          L4_UNI: 'PDH kinase ยับยั้งการทำงานเมื่อ [NADH]/[NAD+] หรือ [Acetyl-CoA]/[CoA] สูง'
        }
      },
      {
        id: 'krebs', label: 'Krebs Cycle', group: 'Matrix', x: 675, y: 120,
        depth: {
          L1_BASIC: 'วัฏจักรสลาย Acetyl-CoA อย่างสมบูรณ์ เก็บพลังงานไว้ในตัวพาอิเล็กตรอน',
          L2_HS: 'หมุน 2 รอบต่อ 1 กลูโคส ได้ 2 ATP (GTP), 6 NADH, 2 FADH2 และ 4 CO2',
          L3_OLYMPIAD: 'จุดควบคุมหลักอยู่ที่ Citrate synthase, Isocitrate dehydrogenase และ Alpha-ketoglutarate dehydrogenase',
          L4_UNI: 'ทำหน้าที่เป็น Amphibolic pathway เพราะสารมัธยันตร์ถูกดึงไปสังเคราะห์กรดอะมิโน พอร์ไฟริน และไขมันได้'
        }
      },
      {
        id: 'etc', label: 'Electron Transport Chain (ETC)', group: 'Cristae', x: 675, y: 265,
        depth: {
          L1_BASIC: 'ใช้ออกซิเจนและตัวพาอิเล็กตรอนสร้างพลังงาน ATP จำนวนมากที่สุด',
          L2_HS: 'Complex I-IV ปั๊ม H+ ไปที่ Intermembrane space แล้ว ATP synthase สร้าง ATP ประมาณ 26-28 โมเลกุล',
          L3_OLYMPIAD: 'NADH ผ่าน Complex I ให้ ~2.5 ATP ส่วน FADH2 ผ่าน Complex II ให้ ~1.5 ATP (รวม ~30-32 ATP ต่อกลูโคส)',
          L4_UNI: 'Proton-motive force (Delta p) ประกอบด้วยทั้งศักย์ไฟฟ้าเยื่อหุ้ม (Delta psi) และความต่าง pH'
        }
      }
    ],
    edges: [
      { id: 'e_glc_gly', from: 'glc', to: 'gly', kind: 'normal', label: 'HK / PFK' },
      { id: 'e_pfk_inh', from: 'pfk_reg', to: 'gly', kind: 'inhibit', label: 'inhibit PFK' },
      { id: 'e_gly_ferm', from: 'gly', to: 'ferm', kind: 'reversible', label: 'No O2' },
      { id: 'e_gly_pyr', from: 'gly', to: 'pyr', kind: 'activate', label: '2 Pyruvate' },
      { id: 'e_pyr_krebs', from: 'pyr', to: 'krebs', kind: 'normal', label: '2 Acetyl-CoA' },
      { id: 'e_krebs_etc', from: 'krebs', to: 'etc', kind: 'activate', label: 'NADH / FADH2' }
    ],
    steps: [
      {
        title: '1. Glycolysis (Cytosol)',
        activeNodes: ['glc', 'gly'],
        activeEdges: ['e_glc_gly'],
        counters: { atp: 2, nadh: 2, fadh2: 0, co2: 0 },
        depth: {
          L1_BASIC: 'ย่อยกลูโคสเป็น Pyruvate ได้พลังงาน 2 ATP และตัวพา 2 NADH',
          L2_HS: 'ผลผลิตสุทธิจาก Glycolysis: 2 Pyruvate + 2 ATP + 2 NADH (ยังไม่ปล่อย CO2)',
          L3_OLYMPIAD: 'ใช้ Phosphoglycerate kinase และ Pyruvate kinase สร้าง ATP แบบ substrate-level',
          L4_UNI: 'NADH จากไซโทพลาซึมต้องใช้ Malate-Aspartate หรือ Glycerol-3-P shuttle เข้าไมโทคอนเดรีย'
        }
      },
      {
        title: '2. Pyruvate Oxidation (Matrix)',
        activeNodes: ['gly', 'pyr'],
        activeEdges: ['e_gly_pyr'],
        counters: { atp: 0, nadh: 2, fadh2: 0, co2: 2 },
        depth: {
          L1_BASIC: 'ส่ง Pyruvate เข้าไมโทคอนเดรีย เปลี่ยนเป็น Acetyl-CoA และปล่อย 2 CO2',
          L2_HS: 'เกิด Oxidative decarboxylation ได้ 2 Acetyl-CoA + 2 NADH + 2 CO2',
          L3_OLYMPIAD: 'ปฏิกิริยานี้ย้อนกลับไม่ได้ในสัตว์ จึงไม่สามารถเปลี่ยนกรดไขมันกลับเป็นกลูโคสสุทธิได้',
          L4_UNI: 'พลังงานจากการ decarboxylation ถูกเก็บในพันธะ thioester พลังงานสูงของ Acetyl-CoA'
        }
      },
      {
        title: '3. Krebs Cycle (2 รอบ)',
        activeNodes: ['pyr', 'krebs'],
        activeEdges: ['e_pyr_krebs'],
        counters: { atp: 2, nadh: 6, fadh2: 2, co2: 4 },
        depth: {
          L1_BASIC: 'วัฏจักรเครบส์เก็บอิเล็กตรอนเพิ่มใน NADH/FADH2 และปล่อย CO2 เพิ่มอีก 4 โมเลกุล',
          L2_HS: 'รวม 2 รอบได้ 2 ATP, 6 NADH, 2 FADH2 และ 4 CO2 (รวมสะสม 6 CO2 ต่อกลูโคส)',
          L3_OLYMPIAD: 'Succinyl-CoA synthetase เป็นขั้นตอนเดียวในวัฏจักรที่สร้าง GTP/ATP โดยตรง',
          L4_UNI: 'สมดุลออกซิเดชันสมบูรณ์: คาร์บอนทั้ง 6 ของกลูโคสถูกออกซิไดซ์เป็น 6 CO2 เรียบร้อย'
        }
      },
      {
        title: '4. ETC & Chemiosmosis',
        activeNodes: ['krebs', 'etc'],
        activeEdges: ['e_krebs_etc'],
        counters: { atp: 28, nadh: 0, fadh2: 0, co2: 0 },
        depth: {
          L1_BASIC: 'สร้าง ATP ครั้งใหญ่ (~28 ATP) รวมทั้งหมดได้ประมาณ 32 ATP ต่อ 1 กลูโคส',
          L2_HS: 'ออกซิเจนเป็นตัวรับอิเล็กตรอนตัวสุดท้าย กลายเป็นน้ำ (H2O) และขับเคลื่อน ATP synthase',
          L3_OLYMPIAD: '10 NADH (~25 ATP) และ 2 FADH2 (~3 ATP) ให้ ~28 ATP บวก substrate-level 4 ATP = 32 ATP',
          L4_UNI: 'ประสิทธิภาพการเก็บพลังงานจริงประมาณ 34-38% ส่วนที่เหลือปล่อยเป็นพลังงานความร้อน'
        }
      }
    ],
    disruptions: [
      {
        id: 'block_complex_iv_o2',
        label: 'What-If: ยับยั้ง Complex IV / ขาด O2 (ไซยาไนด์)',
        blockNodes: ['etc'],
        blockEdges: ['e_krebs_etc', 'e_gly_pyr'],
        affectedNodes: ['pyr', 'krebs', 'ferm'],
        counterOverrides: { atp: 2, nadh: 0, fadh2: 0, co2: 0 },
        depth: {
          L1_BASIC: 'ขาดออกซิเจนทำให้ ETC หยุด เซลล์ต้องหันไปหมักและได้เพียง 2 ATP ต่อกลูโคส',
          L2_HS: 'ไซยาไนด์จับ Fe3+ ใน Cytochrome c oxidase (Complex IV) ทำให้อิเล็กตรอนค้าง NADH ไม่คืนเป็น NAD+ วัฏจักรเครบส์จึงหยุดตาม',
          L3_OLYMPIAD: 'Proton gradient สลายตัวลงทันที ATP synthase หยุดสังเคราะห์ และเซลล์พึ่งพา Substrate-level phosphorylation จาก Glycolysis เพียงอย่างเดียว (Net 2 ATP)',
          L4_UNI: 'เกิด Lactic acidosis อย่างรวดเร็วจาก Pasteur effect ที่เร่งอัตรา Glycolysis สูงขึ้นเพื่อชดเชยพลังงานที่หายไป'
        }
      },
      {
        id: 'pfk_feedback_inhibit',
        label: 'What-If: ATP / Citrate สูง (ยับยั้ง PFK)',
        blockNodes: ['gly'],
        blockEdges: ['e_glc_gly'],
        affectedNodes: ['pyr', 'krebs', 'etc'],
        counterOverrides: { atp: 0, nadh: 0, fadh2: 0, co2: 0 },
        depth: {
          L1_BASIC: 'พลังงานในเซลล์มีพอแล้ว จึงปิดวาล์วหลัก (PFK) เพื่อประหยัดกลูโคส',
          L2_HS: 'Negative feedback ชะลอทั้งสายการผลิตและเปลี่ยนกลูโคสไปสะสมเป็นไกลโคเจนแทน',
          L3_OLYMPIAD: 'อัตราการทำงานของ PFK-1 ลดลงอย่างมากในกราฟ Sigmoidal kinetics เมื่อความเข้มข้น ATP เพิ่มสูง',
          L4_UNI: 'กลไกนี้ป้องกันการสิ้นเปลืองเชื้อเพลิงและรักษาสมดุล Energy Charge ภายในเซลล์'
        }
      },
      {
        id: 'proton_uncoupler',
        label: 'What-If: Proton Leak / Uncoupler',
        blockNodes: ['etc'],
        blockEdges: ['e_krebs_etc'],
        affectedNodes: ['krebs'],
        counterOverrides: { atp: 4, nadh: 0, fadh2: 0, co2: 6 },
        depth: {
          L1_BASIC: 'โปรตอนรั่วผ่านเยื่อหุ้ม ทำให้สร้าง ATP น้อยมากแต่เกิดความร้อนสูง',
          L2_HS: 'พบในเซลล์ไขมันสีน้ำตาล (โปรตีน Thermogenin / UCP1) เพื่อสร้างความอบอุ่นให้ร่างกาย',
          L3_OLYMPIAD: 'การบริโภค O2 และอัตรา Krebs cycle พุ่งสูงขึ้นเพราะไม่มี proton gradient ต้านการปั๊ม แต่ได้ ATP เฉพาะ substrate-level (4 ATP)',
          L4_UNI: 'Uncoupler เช่น DNP แยกคู่ Oxidation ออกจาก Phosphorylation ทำให้ Delta p ลดลงอย่างเฉียบพลัน'
        }
      }
    ]
  };

  const CIVICS_CONSTITUTIONAL_CHECKS = {
    schema_version: 1,
    title: 'โครงสร้างและการถ่วงดุลอำนาจรัฐธรรมนูญ',
    subtitle: 'กลไก Checks & Balances ระหว่างประชาชน นิติบัญญัติ บริหาร ตุลาการ และองค์กรอิสระ',
    subject_label: 'สังคมศึกษา / รัฐศาสตร์',
    counters: [
      { id: 'checks', label: 'กลไกถ่วงดุลที่ทำงาน', unit: 'กลไก' },
      { id: 'stability', label: 'ดุลยภาพอำนาจ', unit: '%' }
    ],
    nodes: [
      {
        id: 'people', label: 'ประชาชน (อธิปไตย)', group: 'ต้นกำเนิดอำนาจ', x: 370, y: 55,
        depth: {
          L1_BASIC: 'อำนาจสูงสุดในการปกครองประเทศเป็นของประชาชนทุกคน',
          L2_HS: 'ประชาชนใช้อำนาจผ่านการเลือกตั้ง ส.ส. การออกเสียงประชามติ และการเข้าชื่อเสนอกฎหมาย',
          L3_OLYMPIAD: 'หลัก Popular Sovereignty ผสานกับหลักนิติธรรม (Rule of Law) เพื่อจำกัดอำนาจของเสียงข้างมาก',
          L4_UNI: 'แนวคิด Constituent Power แยกอำนาจสถาปนารัฐธรรมนูญออกจาก Constituted Powers ขององค์กรรัฐ'
        }
      },
      {
        id: 'legislative', label: 'ฝ่ายนิติบัญญัติ (รัฐสภา)', group: 'ออกกฎหมาย', x: 120, y: 190,
        depth: {
          L1_BASIC: 'มีหน้าที่ออกกฎหมาย อนุมัติงบประมาณ และตรวจสอบการทำงานของรัฐบาล',
          L2_HS: 'ควบคุมฝ่ายบริหารผ่านการตั้งกระทู้ถาม การเปิดอภิปรายไม่ไว้วางใจ และการพิจารณา พ.ร.บ. งบประมาณ',
          L3_OLYMPIAD: 'ระบบสองสภา (Bicameralism) ช่วยกลั่นกรองร่างกฎหมายและคานอำนาจทางการเมือง',
          L4_UNI: 'ในระบบรัฐสภา ฝ่ายบริหารต้องรักษาความไว้วางใจของเสียงข้างมากในสภาผู้แทนราษฎร (Responsible Government)'
        }
      },
      {
        id: 'executive', label: 'ฝ่ายบริหาร (ครม.)', group: 'บริหารประเทศ', x: 370, y: 190,
        depth: {
          L1_BASIC: 'นำกฎหมายไปบังคับใช้และบริหารงานราชการแผ่นดินเพื่อประชาชน',
          L2_HS: 'เสนอร่าง พ.ร.บ. ที่สำคัญ ตรากฎหมายลำดับรอง (พ.ร.ฎ./กฎกระทรวง) และมีอำนาจยุบสภาในระบบรัฐสภา',
          L3_OLYMPIAD: 'อำนาจยุบสภาเป็นกลไกคืนอำนาจตัดสินใจให้ประชาชนเมื่อเกิดทางตันระหว่างบริหารกับนิติบัญญัติ',
          L4_UNI: 'ความสัมพันธ์แบบ Fusion of Powers ในระบบรัฐสภาต่างจาก Separation of Powers แบบเข้มงวดในระบบประธานาธิบดี'
        }
      },
      {
        id: 'judicial', label: 'ฝ่ายตุลาการ (ศาล)', group: 'พิพากษา', x: 620, y: 190,
        depth: {
          L1_BASIC: 'พิจารณาคดีอย่างเป็นธรรมและตัดสินว่ากฎหมายหรือการกระทำขัดรัฐธรรมนูญหรือไม่',
          L2_HS: 'ประกอบด้วยศาลยุติธรรม ศาลปกครอง และศาลรัฐธรรมนูญที่ตรวจสอบกฎหมายและคำสั่งฝ่ายบริหาร',
          L3_OLYMPIAD: 'Judicial Review ป้องกันไม่ให้ฝ่ายนิติบัญญัติหรือบริหารใช้อำนาจเกินขอบเขตที่รัฐธรรมนูญกำหนด',
          L4_UNI: 'หลัก Proportionality Test และ Judicial Independence เป็นเสาหลักของการควบคุมความชอบด้วยรัฐธรรมนูญ'
        }
      },
      {
        id: 'independent', label: 'องค์กรอิสระ', group: 'ตรวจสอบพิเศษ', x: 370, y: 320,
        depth: {
          L1_BASIC: 'หน่วยงานกลางที่ช่วยตรวจสอบการเลือกตั้ง การใช้เงินรัฐ และป้องกันการทุจริต',
          L2_HS: 'เช่น กกต. ป.ป.ช. สตง. ผู้ตรวจการแผ่นดิน และ กสม. ทำหน้าที่ถ่วงดุลไม่ให้เกิดการใช้อำนาจโดยมิชอบ',
          L3_OLYMPIAD: 'ได้รับการรับรองความเป็นอิสระเชิงสถาบันและงบประมาณในรัฐธรรมนูญเพื่อกันการแทรกแซง',
          L4_UNI: 'ถูกจัดเป็น "Fourth Branch Institutions" หรือ Guarantor Institutions ในทฤษฎีรัฐธรรมนูญสมัยใหม่'
        }
      }
    ],
    edges: [
      { id: 'e_p_leg', from: 'people', to: 'legislative', kind: 'activate', label: 'เลือกตั้ง' },
      { id: 'e_leg_exec', from: 'legislative', to: 'executive', kind: 'reversible', label: 'ไว้วางใจ / ตรวจสอบ' },
      { id: 'e_exec_leg', from: 'executive', to: 'legislative', kind: 'normal', label: 'เสนอกฎหมาย / ยุบสภา' },
      { id: 'e_exec_jud', from: 'executive', to: 'judicial', kind: 'reversible', label: 'บังคับใช้ตามคำตัดสิน' },
      { id: 'e_jud_leg', from: 'judicial', to: 'legislative', kind: 'inhibit', label: 'ตรวจร่าง พ.ร.บ.' },
      { id: 'e_ind_exec', from: 'independent', to: 'executive', kind: 'inhibit', label: 'ชี้มูล / ตรวจสอบ' },
      { id: 'e_ind_leg', from: 'independent', to: 'legislative', kind: 'normal', label: 'รายงานสภา' }
    ],
    steps: [
      {
        title: '1. ประชาชนมอบอำนาจผ่านการเลือกตั้ง',
        activeNodes: ['people', 'legislative'],
        activeEdges: ['e_p_leg'],
        counters: { checks: 1, stability: 40 },
        depth: {
          L1_BASIC: 'ประชาชนเลือกผู้แทนเข้าสู่สภาเพื่อใช้อำนาจแทนตน',
          L2_HS: 'ความชอบธรรมทางประชาธิปไตย (Democratic Legitimacy) เริ่มต้นจากคูหาเลือกตั้ง',
          L3_OLYMPIAD: 'ระบบเลือกตั้งและสิทธิเสรีภาพทางการเมืองเป็นเงื่อนไขจำเป็นของการเป็นตัวแทนที่แท้จริง',
          L4_UNI: 'สัญญาประชาคมแปลงเจตจำนงทั่วไปให้กลายเป็นสถาบันการเมืองภายใต้รัฐธรรมนูญ'
        }
      },
      {
        title: '2. นิติบัญญัติ-บริหาร ถ่วงดุลซึ่งกันและกัน',
        activeNodes: ['legislative', 'executive'],
        activeEdges: ['e_leg_exec', 'e_exec_leg'],
        counters: { checks: 2, stability: 30 },
        depth: {
          L1_BASIC: 'สภาตรวจสอบรัฐบาล และรัฐบาลเสนอนโยบายกฎหมายให้สภาพิจารณา',
          L2_HS: 'ฝ่ายบริหารต้องได้รับความเห็นชอบจากสภา และถูกตรวจสอบผ่านอภิปรายไม่ไว้วางใจได้',
          L3_OLYMPIAD: 'ดุลยภาพระหว่าง "การอภิปรายไม่ไว้วางใจ" กับ "การยุบสภา" ป้องกันการผูกขาดอำนาจ',
          L4_UNI: 'การถ่วงดุลเชิงแนวนอนช่วยลดความเสี่ยงของ Executive Aggrandizement'
        }
      },
      {
        title: '3. ตุลาการและองค์กรอิสระคุมกรอบกฎหมาย',
        activeNodes: ['judicial', 'independent'],
        activeEdges: ['e_jud_leg', 'e_ind_exec', 'e_ind_leg'],
        counters: { checks: 3, stability: 30 },
        depth: {
          L1_BASIC: 'ศาลและองค์กรอิสระช่วยคุ้มครองสิทธิประชาชนและป้องกันการทุจริต',
          L2_HS: 'หากกฎหมายหรือคำสั่งรัฐขัดรัฐธรรมนูญ สามารถถูกเพิกถอนได้ผ่านกระบวนการศาล',
          L3_OLYMPIAD: 'กลไกการได้มาซึ่งผู้ดำรงตำแหน่งในองค์กรอิสระและศาลมีผลโดยตรงต่อความเป็นกลางเชิงสถาบัน',
          L4_UNI: 'ปัญหา "Who guards the guardians?" ต้องอาศัยความโปร่งใสและการตรวจสอบจากภาคประชาชนร่วมด้วย'
        }
      }
    ],
    disruptions: [
      {
        id: 'no_confidence',
        label: 'What-If: อภิปรายไม่ไว้วางใจฝ่ายบริหาร',
        blockNodes: ['executive'],
        blockEdges: ['e_exec_leg'],
        affectedNodes: ['legislative', 'independent'],
        counterOverrides: { checks: 4, stability: 65 },
        depth: {
          L1_BASIC: 'หากสภาลงมติไม่ไว้วางใจ คณะรัฐมนตรีต้องพ้นจากตำแหน่งและเลือกนายกฯ ใหม่',
          L2_HS: 'เป็นเครื่องมือสำคัญที่สุดของฝ่ายค้านในการตรวจสอบนโยบายและจริยธรรมของฝ่ายบริหาร',
          L3_OLYMPIAD: 'กลไกนี้ทำให้ฝ่ายบริหารต้องรับผิดชอบทางการเมือง (Political Accountability) ต่อสภาตลอดเวลา',
          L4_UNI: 'ในบางประเทศใช้ Constructive Vote of No Confidence (ต้องเสนอชื่อนายกฯ คนใหม่พร้อมกัน) เพื่อรักษาเสถียรภาพ'
        }
      },
      {
        id: 'dissolve_house',
        label: 'What-If: ยุบสภาผู้แทนราษฎร',
        blockNodes: ['legislative'],
        blockEdges: ['e_leg_exec'],
        affectedNodes: ['people', 'executive'],
        counterOverrides: { checks: 4, stability: 55 },
        depth: {
          L1_BASIC: 'คืนอำนาจให้ประชาชนเลือกตั้งใหม่ภายในระยะเวลาที่รัฐธรรมนูญกำหนด',
          L2_HS: 'ระหว่างรอรัฐบาลใหม่ คณะรัฐมนตรีเดิมทำหน้าที่รักษาการด้วยอำนาจที่จำกัด',
          L3_OLYMPIAD: 'ช่วยคลี่คลายทางตันทางการเมืองเมื่อฝ่ายบริหารไม่สามารถผ่านกฎหมายสำคัญได้',
          L4_UNI: 'กฎหมายป้องกันการใช้อำนาจยุบสภาเพื่อผลประโยชน์ส่วนตนผ่านข้อห้ามอนุมัติงบผูกพันระยะยาวช่วงรักษาการ'
        }
      },
      {
        id: 'unconstitutional_bill',
        label: 'What-If: ศาลรัฐธรรมนูญชี้ร่าง พ.ร.บ. ขัดรัฐธรรมนูญ',
        blockEdges: ['e_jud_leg'],
        affectedNodes: ['legislative', 'executive'],
        counterOverrides: { checks: 5, stability: 85 },
        depth: {
          L1_BASIC: 'ร่างกฎหมายนั้นไม่สามารถบังคับใช้ได้ ต้องแก้ไขหรือยกเลิก',
          L2_HS: 'เป็นการทำงานของหลักนิติรัฐ ที่แม้แต่กฎหมายจากสภาก็ต้องอยู่ภายใต้รัฐธรรมนูญ',
          L3_OLYMPIAD: 'ป้องกัน "Tyranny of the Majority" ที่อาจละเมิดสิทธิขั้นพื้นฐานของชนกลุ่มน้อย',
          L4_UNI: 'ก่อให้เกิดข้อถกเถียงเชิงปรัชญากฎหมายเรื่อง Counter-Majoritarian Difficulty ของอำนาจตุลาการ'
        }
      },
      {
        id: 'corruption_ruling',
        label: 'What-If: องค์กรอิสระชี้มูลความผิดทุจริต',
        blockEdges: ['e_ind_exec'],
        affectedNodes: ['executive', 'judicial'],
        counterOverrides: { checks: 5, stability: 80 },
        depth: {
          L1_BASIC: 'ส่งเรื่องให้ศาลดำเนินคดีและสั่งหยุดปฏิบัติหน้าที่ตามกฎหมาย',
          L2_HS: 'องค์กรอิสระอย่าง ป.ป.ช. ทำงานร่วมกับศาลฎีกาแผนกคดีอาญาของผู้ดำรงตำแหน่งทางการเมือง',
          L3_OLYMPIAD: 'แยกขั้นตอนการไต่สวนข้อเท็จจริงออกจากการพิพากษา เพื่อความเป็นธรรมและตรวจสอบได้',
          L4_UNI: 'สะท้อนหลัก Horizontal Accountability ที่เข้มแข็งเมื่อปราศจากการแทรกแซงทางงบประมาณและบุคลากร'
        }
      }
    ]
  };

  const api = { BIO_CELLULAR_RESPIRATION, CIVICS_CONSTITUTIONAL_CHECKS };
  host.StemPathwayStarters = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
