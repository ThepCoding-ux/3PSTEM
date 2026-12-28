(function (host) {
  'use strict';

  const DEG2RAD = Math.PI / 180;

  function latLonToVec3(latDeg, lonDeg, radius = 1) {
    const lat = Number(latDeg) * DEG2RAD;
    const lon = Number(lonDeg) * DEG2RAD;
    const cosLat = Math.cos(lat);
    return {
      x: radius * cosLat * Math.cos(lon),
      y: radius * Math.sin(lat),
      z: -radius * cosLat * Math.sin(lon)
    };
  }

  const CLIMATE_BANDS = [
    { id: 'tropical', label_th: 'เขตร้อน (Tropical)', minLat: 0, maxLat: 23.5, color: '#2dd4bf' },
    { id: 'dry', label_th: 'เขตกึ่งร้อน/แห้งแล้ง (Subtropical/Dry)', minLat: 23.5, maxLat: 35, color: '#f59e0b' },
    { id: 'temperate', label_th: 'เขตอบอุ่น (Temperate)', minLat: 35, maxLat: 60, color: '#4cc38a' },
    { id: 'polar', label_th: 'เขตหนาว/ขั้วโลก (Polar)', minLat: 60, maxLat: 90, color: '#38bdf8' }
  ];

  function classifyClimateZone(latDeg) {
    const absLat = Math.abs(Number(latDeg) || 0);
    if (absLat < 23.5) return CLIMATE_BANDS[0];
    if (absLat < 35) return CLIMATE_BANDS[1];
    if (absLat < 60) return CLIMATE_BANDS[2];
    return CLIMATE_BANDS[3];
  }

  const TECTONIC_PLATES = [
    {
      id: 'pacific-ring',
      name_th: 'วงแหวนไฟแปซิฟิก (Pacific Plate Boundary)',
      color: '#ef4444',
      points: [
        [-50, -175], [-30, -178], [-10, 160], [10, 142], [35, 140], [52, 160],
        [58, -155], [48, -125], [22, -110], [0, -82], [-25, -72], [-50, -75]
      ]
    },
    {
      id: 'eurasian-indo',
      name_th: 'แนวชนแผ่นยูเรเชีย-อินโดออสเตรเลีย',
      color: '#f59e0b',
      points: [
        [36, -6], [42, 14], [38, 36], [32, 58], [28, 86], [18, 96], [2, 102], [-8, 120], [-20, 168]
      ]
    },
    {
      id: 'mid-atlantic',
      name_th: 'สันเขากลางมหาสมุทรแอตแลนติก',
      color: '#38bdf8',
      points: [
        [68, -18], [52, -30], [32, -40], [12, -42], [-5, -18], [-25, -14], [-48, -12]
      ]
    },
    {
      id: 'african-rift',
      name_th: 'แนวแยกแผ่นแอฟริกาตะวันออก',
      color: '#a78bfa',
      points: [
        [30, 34], [12, 42], [0, 36], [-12, 34], [-24, 34]
      ]
    },
    {
      id: 'nazca-south-america',
      name_th: 'แนวมุดตัวนาซกา-อเมริกาใต้',
      color: '#fb7185',
      points: [
        [8, -78], [-5, -81], [-18, -72], [-34, -72], [-50, -75]
      ]
    }
  ];

  const LANDMARKS = [
    {
      id: 'himalayas',
      name_th: 'เทือกเขาหิมาลัย',
      lat: 28.0,
      lon: 86.9,
      elevation_m: 8848,
      category: 'mountain',
      notes: {
        L1_BASIC: 'เทือกเขาที่สูงที่สุดในโลก เกิดจากแผ่นดินสองแผ่นชนกัน',
        L2_HS: 'แนวปะทะแบบทวีปชนทวีประหว่างแผ่นอินโด-ออสเตรเลียกับแผ่นยูเรเชีย (Convergent Boundary)',
        L3_OLYMPIAD: 'ไม่มีการมุดตัวลึกเพราะเปลือกโลกทวีปมีความหนาแน่นใกล้เคียงกัน จึงเกิดการบีบอัดและพับตัวเป็นภูเขาสูงต่อเนื่อง',
        L4_UNI: 'กลไก Orogenic Wedge และ Crustal Thickening (ความหนา ~70 km) พร้อมภาวะ Isostatic Compensation และฝนตกด้านหน้าเขา (Orographic lift)'
      }
    },
    {
      id: 'marianas',
      name_th: 'ร่องลึกก้นสมุทรมาเรียนา',
      lat: 11.35,
      lon: 142.2,
      elevation_m: -10984,
      category: 'trench',
      notes: {
        L1_BASIC: 'จุดที่ลึกที่สุดในมหาสมุทรโลก อยู่ในมหาสมุทรแปซิฟิกตะวันตก',
        L2_HS: 'เกิดจากเปลือกโลกมหาสมุทรแปซิฟิกที่แก่และหนาแน่นมุดตัวลงใต้แผ่นฟิลิปปินส์',
        L3_OLYMPIAD: 'มุมมุดตัวชัน (Slab Pull) เนื่องจากแผ่นแปซิฟิกอายุมากและเย็นตัวจนความหนาแน่นสูงกว่าแอสทีโนสเฟียร์',
        L4_UNI: 'เกิด Dehydration Melting ใน Mantle Wedge ก่อแนวเกาะภูเขาไฟรูปโค้ง (Island Arc) และ Back-Arc Spreading'
      }
    },
    {
      id: 'andes',
      name_th: 'เทือกเขาแอนดีส',
      lat: -20.0,
      lon: -68.5,
      elevation_m: 6961,
      category: 'mountain',
      notes: {
        L1_BASIC: 'เทือกเขายาวที่สุดในโลก ทอดตัวยาวตามฝั่งตะวันตกของอเมริกาใต้',
        L2_HS: 'เกิดจากแผ่นมหาสมุทรนาซกามุดตัวใต้แผ่นทวีปอเมริกาใต้ (Oceanic-Continental Convergence)',
        L3_OLYMPIAD: 'ทำให้เกิดเขตเงาฝน (Rain Shadow) อย่างรุนแรงฝั่งตะวันตกตอนกลาง เช่น ทะเลทรายอาตากามา',
        L4_UNI: 'Subduction Zone แบบ Andean-type แสดงความสัมพันธ์ระหว่าง Flat-Slab Subduction กับตำแหน่งภูเขาไฟดับ/มีพลัง'
      }
    },
    {
      id: 'east-african-rift',
      name_th: 'หุบเขาทรุดแอฟริกาตะวันออก',
      lat: 3.0,
      lon: 36.5,
      elevation_m: 1500,
      category: 'rift',
      notes: {
        L1_BASIC: 'รอยแยกขนาดใหญ่บนทวีปแอฟริกาที่กำลังขยายตัวช้าๆ',
        L2_HS: 'ขอบแผ่นเปลือกโลกแยกตัวบนทวีป (Continental Divergent Boundary) ทำให้เกิดทะเลสาบยาวและภูเขาไฟ',
        L3_OLYMPIAD: 'Triple Junction บริเวณ Afar เชื่อมทะเลแดง อ่าวเอเดน และรอยแยกแอฟริกาตะวันออก',
        L4_UNI: 'Mantle Plume กระตุ้น Lithospheric Thinning และ Normal Faulting ซึ่งอาจพัฒนาเป็นมหาสมุทรใหม่ในระดับหลายสิบล้านปี'
      }
    },
    {
      id: 'mid-atlantic-ridge',
      name_th: 'สันเขากลางมหาสมุทรแอตแลนติก',
      lat: 20.0,
      lon: -42.0,
      elevation_m: -2500,
      category: 'ridge',
      notes: {
        L1_BASIC: 'เทือกเขาใต้น้ำที่แผ่นเปลือกโลกกำลังแยกออกจากกัน',
        L2_HS: 'หินหนืดแทรกตัวขึ้นมาสร้างเปลือกโลกมหาสมุทรใหม่อย่างต่อเนื่อง (Seafloor Spreading)',
        L3_OLYMPIAD: 'แถบแม่เหล็กบรรพกาล (Paleomagnetic Stripes) สมมาตรสองข้างสันเขา เป็นหลักฐานสำคัญของการกลับขั้วแม่เหล็กโลก',
        L4_UNI: 'อัตราการแผ่ขยายแบบ Slow-spreading (~2-4 cm/yr) แสดง Rift Valley ชัดเจนและ Ridge Push ต่อพลวัตแผ่นเปลือกโลก'
      }
    },
    {
      id: 'sahara',
      name_th: 'ทะเลทรายซาฮารา',
      lat: 23.0,
      lon: 12.0,
      elevation_m: 450,
      category: 'climate',
      notes: {
        L1_BASIC: 'ทะเลทรายร้อนที่ใหญ่ที่สุดในโลก อยู่ทางตอนเหนือของแอฟริกา',
        L2_HS: 'ตั้งอยู่ในแนวความกดอากาศสูงกึ่งร้อน (Subtropical High ~30°N) จากกระแสอากาศจมตัวของเซลล์แฮดลีย์',
        L3_OLYMPIAD: 'ความชื้นต่ำมากและเมฆน้อยทำให้ช่วงต่างอุณหภูมิกลางวัน-กลางคืน (Diurnal Range) สูงสุดขั้ว',
        L4_UNI: 'ปฏิสัมพันธ์ระหว่าง Hadley Cell Subsidence, อัลบีโดพื้นผิวสูง และวงจรมิลานโควิช (African Humid Period)'
      }
    },
    {
      id: 'amazon',
      name_th: 'ลุ่มน้ำแอมะซอน',
      lat: -3.5,
      lon: -62.0,
      elevation_m: 120,
      category: 'climate',
      notes: {
        L1_BASIC: 'ป่าฝนเขตร้อนที่ใหญ่ที่สุดในโลก มีฝนตกชุกตลอดปี',
        L2_HS: 'อยู่แนวร่องความกดอากาศต่ำใกล้เส้นศูนย์สูตร (ITCZ) ทำให้เกิดฝนพาความร้อน (Convectional Rain)',
        L3_OLYMPIAD: 'ป่าแอมะซอนหมุนเวียนความชื้นเองผ่าน Flying Rivers และทำหน้าที่เป็นแหล่งกักเก็บคาร์บอนขนาดใหญ่',
        L4_UNI: 'สมดุลพลังงานสุทธิและ Latent Heat Flux สูงมาก พร้อมความเสี่ยงจาก Tipping Point การเปลี่ยนเป็นทุ่งหญ้าสะวันนา'
      }
    },
    {
      id: 'chao-phraya',
      name_th: 'ที่ราบลุ่มเจ้าพระยา (ประเทศไทย)',
      lat: 13.75,
      lon: 100.5,
      elevation_m: 2,
      category: 'climate',
      notes: {
        L1_BASIC: 'ที่ราบอุดมสมบูรณ์ใจกลางประเทศไทย รับน้ำจากแม่น้ำสายหลักลงอ่าวไทย',
        L2_HS: 'ได้รับอิทธิพลมรสุมตะวันตกเฉียงใต้ (ฤดูฝน) และมรสุมตะวันออกเฉียงเหนือ (ฤดูแล้ง-หนาว)',
        L3_OLYMPIAD: 'เป็นดินดอนสามเหลี่ยมปากแม่น้ำ (Deltaic Plain) ที่เสี่ยงน้ำท่วมและระดับน้ำทะเลหนุนสูง',
        L4_UNI: 'ปฏิสัมพันธ์ระหว่าง Land Subsidence, Sea-Level Rise, และวัฏจักร ENSO ที่กำหนดความแปรปรวนของปริมาณน้ำท่า'
      }
    }
  ];

  // Simplified continental outlines [lat, lon] polygons for offline procedural CanvasTexture
  const CONTINENTS = [
    [[70, -162], [72, -95], [60, -64], [44, -66], [26, -80], [18, -90], [8, -80], [20, -106], [34, -122], [58, -138], [66, -164]],
    [[12, -74], [4, -52], [-10, -35], [-24, -42], [-42, -62], [-55, -70], [-36, -74], [-10, -78], [4, -77]],
    [[70, -10], [72, 40], [56, 36], [42, 28], [36, 12], [36, -9], [52, -5], [62, 6]],
    [[35, -6], [36, 12], [32, 32], [12, 50], [-4, 40], [-34, 24], [-34, 18], [-12, 12], [6, 2], [6, -12], [20, -17]],
    [[70, 40], [74, 110], [68, 175], [50, 142], [34, 130], [22, 120], [10, 108], [6, 98], [22, 88], [8, 76], [24, 66], [30, 48], [42, 36]],
    [[-12, 130], [-14, 144], [-26, 154], [-38, 146], [-34, 115], [-22, 114]]
  ];

  const api = {
    latLonToVec3,
    classifyClimateZone,
    CLIMATE_BANDS,
    TECTONIC_PLATES,
    LANDMARKS,
    CONTINENTS
  };
  host.StemGeoEarthLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
