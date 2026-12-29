(function (host) {
  'use strict';

  const SUBJECT_LABELS = {
    math: 'คณิตศาสตร์',
    physics: 'ฟิสิกส์',
    chemistry: 'เคมี',
    biology: 'ชีววิทยา',
    social: 'สังคมศึกษา / รัฐศาสตร์',
    economics: 'เศรษฐศาสตร์',
    geography: 'ภูมิศาสตร์ / โลกศาสตร์',
    astronomy: 'ดาราศาสตร์',
    english: 'ภาษาอังกฤษ (Speaking & Audio)'
  };

  function buildPeriodicTableSpec(title = '3D Periodic Table (118 Elements)') {
    const html = `<!doctype html>
<html lang="th"><head><meta charset="utf-8"></head>
<body>
<div id="pt-root"></div>
<script src="/sandbox-libs/tools/periodic-table-data.js?v=phase51"></script>
<script src="/sandbox-libs/tools/periodic-table-logic.js?v=phase51"></script>
<script src="/sandbox-libs/tools/periodic-table-app.js?v=phase51"></script>
<script type="module">
  window.StemPeriodicApp?.mount(document.getElementById('pt-root'));
</script>
</body></html>`;
    return {
      title,
      html,
      libs: ['three', 'stem3d'],
      height: 1280,
      summary: 'ตารางธาตุ 3 มิติ ครบ 118 ธาตุ พร้อม Trends Heatmap, อุณหภูมิ 0-6,000 K, มุมมอง Bohr/Orbital/Crystal 3D และ Quiz Mode'
    };
  }

  function buildPathwayToolSpec(pathwayData, title = 'Interactive Pathway Engine') {
    const html = `<!doctype html>
<html lang="th"><head><meta charset="utf-8"></head>
<body>
<div id="pw-root"></div>
<script src="/sandbox-libs/tools/pathway-engine-logic.js"></script>
<script src="/sandbox-libs/tools/pathway-engine-app.js"></script>
<script>
  window.StemPathwayApp?.mount(document.getElementById('pw-root'));
</script>
</body></html>`;
    return {
      title: pathwayData?.title || title,
      html,
      libs: [],
      height: 620,
      inline_asset: {
        assetKind: 'json',
        data: pathwayData || {}
      },
      summary: pathwayData?.subtitle || 'แผนผังกระบวนการแบบโต้ตอบ สลับระดับความลึก L1-L4 และทดสอบเหตุการณ์ What-If'
    };
  }

  function buildEconLabSpec(title = 'Demand-Supply & Market Equilibrium Lab') {
    const html = `<!doctype html>
<html lang="th"><head><meta charset="utf-8"></head>
<body>
<div id="ec-root"></div>
<script src="/sandbox-libs/tools/econ-market-logic.js"></script>
<script src="/sandbox-libs/tools/econ-market-app.js"></script>
<script>
  window.StemEconApp?.mount(document.getElementById('ec-root'));
</script>
</body></html>`;
    return {
      title,
      html,
      libs: [],
      height: 540,
      summary: 'ลาก shift เส้นอุปสงค์-อุปทาน ปรับภาษี/เพดานราคา/ราคาขั้นต่ำ พร้อมคำนวณ CS, PS, DWL และความยืดหยุ่นแบบเรียลไทม์'
    };
  }

  const getStarters = () => {
    if (host.StemPathwayStarters) return host.StemPathwayStarters;
    if (typeof require === 'function') {
      try {
        return require('../../sandbox/tools/pathway-starters.js');
      } catch {
        return null;
      }
    }
    return null;
  };

  function buildGeoEarthSpec(title = '3D Earth Relief & Tectonics Globe') {
    const html = `<!doctype html>
<html lang="th"><head><meta charset="utf-8"></head>
<body>
<div id="geo-root"></div>
<script src="/sandbox-libs/tools/geo-earth-logic.js?v=phase52"></script>
<script src="/sandbox-libs/tools/geo-earth-app.js?v=phase52"></script>
<script type="module">
  window.StemGeoEarthApp?.mount(document.getElementById('geo-root'));
</script>
</body></html>`;
    return {
      title,
      html,
      libs: ['three', 'stem3d'],
      height: 560,
      summary: 'ลูกโลก 3 มิติแสดงแผ่นเปลือกโลก เขตภูมิอากาศ ความสูงภูมิประเทศ และจุดสำคัญระดับ L1-L4'
    };
  }

  function buildAstroSkySpec(title = '3D Celestial Sphere & Star Map') {
    const html = `<!doctype html>
<html lang="th"><head><meta charset="utf-8"></head>
<body>
<div id="astro-root"></div>
<script src="/sandbox-libs/tools/astro-sky-logic.js?v=phase52"></script>
<script src="/sandbox-libs/tools/astro-sky-app.js?v=phase52"></script>
<script type="module">
  window.StemAstroSkyApp?.mount(document.getElementById('astro-root'));
</script>
</body></html>`;
    return {
      title,
      html,
      libs: ['three', 'stem3d'],
      height: 580,
      summary: 'ทรงกลมท้องฟ้า 3 มิติ 8 กลุ่มดาวหลัก เส้นสุริยวิถี สไลเดอร์ละติจูด/LST และโหมด Quiz ทายกลุ่มดาว'
    };
  }

  const TOOLS = [
    {
      id: 'tool-periodic-table-3d',
      resource_kind: 'interactive_tool',
      depth_level: 'L2_HS',
      subject_id: 'chemistry',
      subject_name_th: SUBJECT_LABELS.chemistry,
      chapter_id: 'chemistry.structure',
      title: 'ตารางธาตุ 3 มิติ 118 ธาตุ (3D Periodic Table)',
      summary_th: 'สำรวจสมบัติ 118 ธาตุ, Trends Heatmap, ตัวเลื่อนอุณหภูมิ 0-6,000 K, เวที 3D Bohr/Orbital/Crystal และ Quiz Mode',
      tags: ['periodic-table', 'chemistry', '3d', 'quiz'],
      buildSpec: () => buildPeriodicTableSpec('ตารางธาตุ 3 มิติ 118 ธาตุ')
    },
    {
      id: 'tool-pathway-bio-respiration',
      resource_kind: 'interactive_tool',
      depth_level: 'L2_HS',
      subject_id: 'biology',
      subject_name_th: SUBJECT_LABELS.biology,
      chapter_id: 'biology.cell',
      title: 'Cellular Respiration Pathway (L1-L4 + What-If)',
      summary_th: 'ติดตาม Glycolysis -> Pyruvate Oxidation -> Krebs -> ETC พร้อมตัวนับ ATP/NADH/FADH2 และทดสอบภาวะขาด O2',
      tags: ['biology', 'pathway', 'atp', 'what-if'],
      buildSpec: () => buildPathwayToolSpec(getStarters()?.BIO_CELLULAR_RESPIRATION, 'Cellular Respiration Pathway')
    },
    {
      id: 'tool-pathway-civics-checks',
      resource_kind: 'interactive_tool',
      depth_level: 'L2_HS',
      subject_id: 'social',
      subject_name_th: SUBJECT_LABELS.social,
      chapter_id: '',
      title: 'โครงสร้างและการถ่วงดุลอำนาจรัฐธรรมนูญ (Checks & Balances)',
      summary_th: 'แผนผังนิติบัญญัติ บริหาร ตุลาการ และองค์กรอิสระ สลับความลึก L1-L4 พร้อมจำลองอภิปรายไม่ไว้วางใจ/ยุบสภา/คำวินิจฉัยศาล',
      tags: ['civics', 'constitution', 'pathway', 'what-if'],
      buildSpec: () => buildPathwayToolSpec(getStarters()?.CIVICS_CONSTITUTIONAL_CHECKS, 'โครงสร้างและการถ่วงดุลอำนาจรัฐธรรมนูญ')
    },
    {
      id: 'tool-econ-market-lab',
      resource_kind: 'interactive_tool',
      depth_level: 'L2_HS',
      subject_id: 'economics',
      subject_name_th: SUBJECT_LABELS.economics,
      chapter_id: '',
      title: 'Demand-Supply & Market Equilibrium Lab',
      summary_th: 'ลากเส้นอุปสงค์-อุปทาน ทดสอบภาษี เพดานราคา ราคาขั้นต่ำ และดูพื้นที่ CS, PS, Deadweight Loss แบบเรียลไทม์',
      tags: ['economics', 'demand-supply', 'equilibrium', 'dwl'],
      buildSpec: () => buildEconLabSpec('Demand-Supply & Market Equilibrium Lab')
    },
    {
      id: 'tool-geo-earth-3d',
      resource_kind: 'interactive_tool',
      depth_level: 'L2_HS',
      subject_id: 'geography',
      subject_name_th: SUBJECT_LABELS.geography,
      chapter_id: '',
      title: 'ลูกโลก 3 มิติ & แผ่นเปลือกโลก (3D Earth Relief & Tectonics)',
      summary_th: 'สำรวจเส้นรุ้ง-แวง แนวแผ่นเปลือกโลก เขตภูมิอากาศ และ 8 จุดสำคัญพร้อมคำอธิบาย L1-L4',
      tags: ['geography', 'earth', 'tectonics', '3d'],
      buildSpec: () => buildGeoEarthSpec('3D Earth Relief & Tectonics Globe')
    },
    {
      id: 'tool-astro-sky-3d',
      resource_kind: 'interactive_tool',
      depth_level: 'L2_HS',
      subject_id: 'astronomy',
      subject_name_th: SUBJECT_LABELS.astronomy,
      chapter_id: '',
      title: 'ทรงกลมท้องฟ้า 3 มิติ & แผนที่ดาว (3D Celestial Sphere)',
      summary_th: 'สำรวจ 8 กลุ่มดาวหลัก เส้นศูนย์สูตรฟ้า เส้นสุริยวิถี ปรับละติจูด/LST และโหมด Quiz ทายกลุ่มดาว',
      tags: ['astronomy', 'constellations', 'celestial-sphere', '3d', 'quiz'],
      buildSpec: () => buildAstroSkySpec('3D Celestial Sphere & Star Map')
    },
    {
      id: 'tool-english-audio-lab',
      resource_kind: 'interactive_tool',
      depth_level: 'L2_HS',
      subject_id: 'english',
      subject_name_th: SUBJECT_LABELS.english,
      chapter_id: '',
      title: 'English Audio & Speaking Lab (US / UK / AU + Shadowing)',
      summary_th: 'ฝึกฟังแยกสำเนียง US/UK/AU ปรับความเร็ว 0.75x-1.25x ดู IPA/จุดสังเกต และฝึก Shadowing พร้อมอัดเสียงเทียบ',
      tags: ['english', 'audio', 'accent', 'shadowing', 'ipa'],
      hostModule: 'StemEnglishAudioLab',
      buildSpec: () => ({
        title: 'English Audio & Speaking Lab',
        html: '',
        libs: [],
        height: 520,
        summary: 'Host-side audio lab (MediaRecorder + Web Speech fallback + content-hash cache)'
      })
    }
  ];

  function findById(id) {
    return TOOLS.find(t => t.id === id) || null;
  }

  const api = {
    TOOLS,
    SUBJECT_LABELS,
    buildPeriodicTableSpec,
    buildPathwayToolSpec,
    buildEconLabSpec,
    buildGeoEarthSpec,
    buildAstroSkySpec,
    findById
  };
  host.StemFlagshipTools = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
