(function (host) {
  'use strict';

  const DEG2RAD = Math.PI / 180;

  function raDecToVec3(raHours, decDeg, radius = 1) {
    const ra = Number(raHours) * 15 * DEG2RAD;
    const dec = Number(decDeg) * DEG2RAD;
    const cosDec = Math.cos(dec);
    return {
      x: radius * cosDec * Math.cos(ra),
      y: radius * Math.sin(dec),
      z: -radius * cosDec * Math.sin(ra)
    };
  }

  function lstLatitudeToHorizonNormal(lstHours, latDeg) {
    return raDecToVec3(lstHours, latDeg, 1);
  }

  function isStarAboveHorizon(star, lstHours = 0, latDeg = 13.75) {
    const s = raDecToVec3(star.raHours, star.decDeg, 1);
    const n = lstLatitudeToHorizonNormal(lstHours, latDeg);
    return (s.x * n.x + s.y * n.y + s.z * n.z) >= 0;
  }

  const CONSTELLATIONS = [
    {
      id: 'orion',
      name: 'Orion',
      name_th: 'กลุ่มดาวนายพราน (Orion)',
      season_th: 'ฤดูหนาว (ธ.ค.-มี.ค.)',
      stars: [
        { name: 'Betelgeuse', raHours: 5.92, decDeg: 7.41, mag: 0.5 },
        { name: 'Bellatrix', raHours: 5.42, decDeg: 6.35, mag: 1.6 },
        { name: 'Alnitak', raHours: 5.68, decDeg: -1.94, mag: 1.7 },
        { name: 'Alnilam', raHours: 5.60, decDeg: -1.20, mag: 1.7 },
        { name: 'Mintaka', raHours: 5.53, decDeg: -0.30, mag: 2.2 },
        { name: 'Saiph', raHours: 5.80, decDeg: -9.67, mag: 2.1 },
        { name: 'Rigel', raHours: 5.24, decDeg: -8.20, mag: 0.1 }
      ],
      edges: [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [5, 6]],
      notes: {
        L1_BASIC: 'สังเกตง่ายจากเข็มขัดนายพราน 3 ดวงเรียงเป็นเส้นตรง',
        L2_HS: 'พาดผ่านเส้นศูนย์สูตรฟ้า (Dec ~0°) จึงมองเห็นได้ทั้งซีกโลกเหนือและใต้',
        L3_OLYMPIAD: 'ดาว Betelgeuse เป็นดาวยักษ์ใหญ่สีแดง ส่วน Rigel เป็นดาวยักษ์ใหญ่สีน้ำเงิน แสดงความสัมพันธ์อุณหภูมิผิวกับสเปกตรัม M vs B',
        L4_UNI: 'บริเวณใต้เข็มขัดคือเนบิวลานายพราน (M42) แหล่งก่อกำเนิดดาว H II region สำคัญในแขนเกลียว Orion Arm'
      }
    },
    {
      id: 'ursa-major',
      name: 'Ursa Major',
      name_th: 'กลุ่มดาวหมีใหญ่ / กระบวยใหญ่',
      season_th: 'ฤดูใบไม้ผลิ (มี.ค.-มิ.ย.)',
      stars: [
        { name: 'Dubhe', raHours: 11.06, decDeg: 61.75, mag: 1.8 },
        { name: 'Merak', raHours: 11.03, decDeg: 56.38, mag: 2.4 },
        { name: 'Phecda', raHours: 11.90, decDeg: 53.69, mag: 2.4 },
        { name: 'Megrez', raHours: 12.26, decDeg: 57.03, mag: 3.3 },
        { name: 'Alioth', raHours: 12.90, decDeg: 55.96, mag: 1.8 },
        { name: 'Mizar', raHours: 13.40, decDeg: 54.93, mag: 2.2 },
        { name: 'Alkaid', raHours: 13.79, decDeg: 49.31, mag: 1.9 }
      ],
      edges: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]],
      notes: {
        L1_BASIC: 'ลากเส้นจาก Merak ผ่าน Dubhe ขึ้นไปราว 5 เท่าจะพบดาวเหนือ (Polaris)',
        L2_HS: 'ดาวในกระบวยใหญ่เป็นดาวรอบขั้วฟ้าเหนือ (Circumpolar) สำหรับผู้สังเกตละติจูดเหนือสูงกว่า ~35°N',
        L3_OLYMPIAD: 'ดาว 5 ดวงตรงกลางเป็น Ursa Major Moving Group ที่มีความเร็วและอายุใกล้เคียงกัน',
        L4_UNI: 'Mizar-Alcor เป็นระบบดาวหลายดวง (Multiple Star System) คู่แรกที่ตรวจพบการแยกสเปกตรัม'
      }
    },
    {
      id: 'scorpius',
      name: 'Scorpius',
      name_th: 'กลุ่มดาวแมงป่อง',
      season_th: 'ฤดูร้อน (มิ.ย.-ก.ย.)',
      stars: [
        { name: 'Graffias', raHours: 16.09, decDeg: -19.80, mag: 2.6 },
        { name: 'Dschubba', raHours: 16.00, decDeg: -22.62, mag: 2.3 },
        { name: 'Antares', raHours: 16.49, decDeg: -26.43, mag: 1.0 },
        { name: 'Larawag', raHours: 16.84, decDeg: -34.29, mag: 2.3 },
        { name: 'Sargas', raHours: 17.62, decDeg: -43.00, mag: 1.9 },
        { name: 'Shaula', raHours: 17.56, decDeg: -37.10, mag: 1.6 }
      ],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]],
      notes: {
        L1_BASIC: 'มีหัวใจแมงป่องสีแดงส้มชื่อ Antares และหางโค้งคล้ายตะขอ',
        L2_HS: 'อยู่ในกลุ่มดาวจักรราศี พาดผ่านใกล้แนวสุริยวิถี (Ecliptic) ในซีกฟ้าใต้',
        L3_OLYMPIAD: 'Antares ตรงข้ามกับ Orion บนทรงกลมฟ้า จึงแทบไม่ขึ้นพร้อมกันบนท้องฟ้าเดียวกัน',
        L4_UNI: 'ปลายหางใกล้ใจกลางทางช้างเผือก (Galactic Center) อุดมด้วยกระจุกดาวเปิด M6 และ M7'
      }
    },
    {
      id: 'crux',
      name: 'Crux',
      name_th: 'กลุ่มดาวกางเขนใต้ (Crux)',
      season_th: 'ซีกฟ้าใต้ (เด่นใน ก.พ.-มิ.ย.)',
      stars: [
        { name: 'Acrux', raHours: 12.44, decDeg: -63.10, mag: 0.8 },
        { name: 'Gacrux', raHours: 12.52, decDeg: -57.11, mag: 1.6 },
        { name: 'Mimosa', raHours: 12.80, decDeg: -59.69, mag: 1.3 },
        { name: 'Imai', raHours: 12.25, decDeg: -58.75, mag: 2.8 }
      ],
      edges: [[0, 1], [2, 3]],
      notes: {
        L1_BASIC: 'ใช้ลากแขนยาวชี้ลงเพื่อหาทิศใต้บนซีกโลกใต้',
        L2_HS: 'ในประเทศไทย (~13.75°N) จะเห็นกลุ่มดาวกางเขนใต้อยู่ต่ำเหนือขอบฟ้าทิศใต้',
        L3_OLYMPIAD: 'หากผู้สังเกตอยู่ละติจูดใต้กว่า -33°S กลุ่มดาวกางเขนใต้จะเป็น Circumpolar ตลอดทั้งปี',
        L4_UNI: 'ติดกับ Coalsack Dark Nebula ซึ่งเป็นเมฆโมเลกุลดูดกลืนแสงที่ชัดเจนในทางช้างเผือกใต้'
      }
    },
    {
      id: 'cassiopeia',
      name: 'Cassiopeia',
      name_th: 'กลุ่มดาวค้างคาว / ราชินี (Cassiopeia)',
      season_th: 'ฤดูใบไม้ร่วง (ก.ย.-ธ.ค.)',
      stars: [
        { name: 'Caph', raHours: 0.15, decDeg: 59.15, mag: 2.3 },
        { name: 'Schedar', raHours: 0.67, decDeg: 56.54, mag: 2.2 },
        { name: 'Gamma Cas', raHours: 0.95, decDeg: 60.72, mag: 2.5 },
        { name: 'Ruchbah', raHours: 1.43, decDeg: 60.24, mag: 2.7 },
        { name: 'Segin', raHours: 1.91, decDeg: 63.67, mag: 3.4 }
      ],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4]],
      notes: {
        L1_BASIC: 'มีรูปร่างคล้ายตัว W หรือ M อยู่ตรงข้ามกลุ่มดาวหมีใหญ่รอบดาวเหนือ',
        L2_HS: 'ใช้ช่วยหาดาวเหนือได้เมื่อกลุ่มดาวหมีใหญ่ตกลับขอบฟ้า',
        L3_OLYMPIAD: 'อยู่ในแนวระนาบทางช้างเผือกเหนือ พาดผ่านละติจูดเดคลิเนชัน ~56°N ถึง 64°N',
        L4_UNI: 'เป็นที่ตั้งของซากซูเปอร์โนวา Cassiopeia A ซึ่งเป็นแหล่งกำเนิดคลื่นวิทยุที่สว่างมาก'
      }
    },
    {
      id: 'leo',
      name: 'Leo',
      name_th: 'กลุ่มดาวสิงโต (Leo)',
      season_th: 'ฤดูใบไม้ผลิ (มี.ค.-มิ.ย.)',
      stars: [
        { name: 'Regulus', raHours: 10.14, decDeg: 11.97, mag: 1.4 },
        { name: 'Algieba', raHours: 10.33, decDeg: 19.84, mag: 2.0 },
        { name: 'Zosma', raHours: 11.24, decDeg: 20.52, mag: 2.6 },
        { name: 'Denebola', raHours: 11.82, decDeg: 14.57, mag: 2.1 }
      ],
      edges: [[0, 1], [1, 2], [2, 3], [3, 0]],
      notes: {
        L1_BASIC: 'เด่นด้วยหัวสิงโตทรงเคียวและดาว Regulus ที่สว่างที่สุดในกลุ่ม',
        L2_HS: 'เป็นกลุ่มดาวจักรราศีที่เส้นสุริยวิถีพาดใกล้ดาว Regulus มาก',
        L3_OLYMPIAD: 'Regulus หมุนรอบตัวเองเร็วมากจนรูปร่างแบนที่ขั้ว (Oblate Spheroid)',
        L4_UNI: 'บริเวณ Leo Triplet เป็นกลุ่มดาราจักรเกลียวที่เหมาะแก่การศึกษาการรบกวนแรงโน้มถ่วง'
      }
    },
    {
      id: 'cygnus',
      name: 'Cygnus',
      name_th: 'กลุ่มดาวหงส์ (Cygnus)',
      season_th: 'ฤดูร้อน (มิ.ย.-ก.ย.)',
      stars: [
        { name: 'Deneb', raHours: 20.69, decDeg: 45.28, mag: 1.3 },
        { name: 'Sadr', raHours: 20.37, decDeg: 40.26, mag: 2.2 },
        { name: 'Albireo', raHours: 19.51, decDeg: 27.96, mag: 3.1 },
        { name: 'Gienah', raHours: 20.77, decDeg: 33.97, mag: 2.5 },
        { name: 'Fawaris', raHours: 19.75, decDeg: 45.13, mag: 2.9 }
      ],
      edges: [[0, 1], [1, 2], [3, 1], [1, 4]],
      notes: {
        L1_BASIC: 'รูปกางเขนขนาดใหญ่กลางทางช้างเผือก มีดาว Deneb เป็นส่วนหาง',
        L2_HS: 'ดาว Deneb เป็นหนึ่งในสามเหลี่ยมฤดูร้อน (Summer Triangle)',
        L3_OLYMPIAD: 'Deneb มีกำลังส่องสว่างสัมบูรณ์สูงมาก (~-8.4) แม้จะอยู่ไกลหลายพันปีแสง',
        L4_UNI: 'เป็นที่ตั้งของ Cygnus X-1 ระบบดาวคู่รังสีเอกซ์ที่เป็นผู้สมัครหลุมดำแห่งแรกๆ ของโลก'
      }
    },
    {
      id: 'taurus',
      name: 'Taurus',
      name_th: 'กลุ่มดาววัว (Taurus)',
      season_th: 'ฤดูหนาว (พ.ย.-มี.ค.)',
      stars: [
        { name: 'Aldebaran', raHours: 4.60, decDeg: 16.51, mag: 0.9 },
        { name: 'Elnath', raHours: 5.44, decDeg: 28.61, mag: 1.7 },
        { name: 'Tianguan', raHours: 5.63, decDeg: 21.14, mag: 3.0 },
        { name: 'Prima Hyadum', raHours: 4.33, decDeg: 15.63, mag: 3.6 }
      ],
      edges: [[3, 0], [0, 2], [3, 1]],
      notes: {
        L1_BASIC: 'โดดเด่นด้วยดาวตาวัวสีแดง Aldebaran และกระจุกดาวลูกไก่ (Pleiades)',
        L2_HS: 'กระจุกดาวลูกไก่ (M45) และ Hyades เป็นกระจุกดาวเปิดใกล้โลก',
        L3_OLYMPIAD: 'เส้นสุริยวิถีพาดผ่านกลางกลุ่มดาววัว จึงเกิดดาวเคราะห์บังดวงจันทร์และดาวสว่างได้บ่อย',
        L4_UNI: 'เนบิวลาปู (M1) เป็นซากซูเปอร์โนวาปี ค.ศ. 1054 ที่มีพัลซาร์หมุนเร็วอยู่ใจกลาง'
      }
    }
  ];

  function createConstellationQuiz(list = CONSTELLATIONS, opts = {}) {
    let seed = Number(opts.seed || 17) >>> 0;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    let current = null;
    let total = 0;
    let correct = 0;
    let streak = 0;

    function next() {
      const idx = Math.floor(rand() * list.length);
      const target = list[idx];
      const pool = list.filter(c => c.id !== target.id);
      const options = [target];
      while (options.length < Math.min(4, list.length) && pool.length) {
        const pick = Math.floor(rand() * pool.length);
        options.push(pool.splice(pick, 1)[0]);
      }
      options.sort(() => rand() - 0.5);
      current = { target, options };
      return current;
    }

    function answer(id) {
      if (!current) return null;
      total += 1;
      const isCorrect = id === current.target.id;
      if (isCorrect) {
        correct += 1;
        streak += 1;
      } else {
        streak = 0;
      }
      const accuracy = total ? Math.round((correct / total) * 100) : 0;
      return { isCorrect, correctId: current.target.id, total, correct, streak, accuracy };
    }

    return { next, answer, getStats: () => ({ total, correct, streak, accuracy: total ? Math.round((correct / total) * 100) : 0 }) };
  }

  const api = {
    raDecToVec3,
    lstLatitudeToHorizonNormal,
    isStarAboveHorizon,
    CONSTELLATIONS,
    createConstellationQuiz
  };
  host.StemAstroSkyLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
