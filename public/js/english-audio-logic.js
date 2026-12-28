(function (host) {
  'use strict';

  const ACCENTS = [
    { id: 'en-US', label: 'US (American)' },
    { id: 'en-GB', label: 'UK (British)' },
    { id: 'en-AU', label: 'AU (Australian)' }
  ];

  const SPEEDS = [0.75, 1, 1.25];

  function normalizeSpeedBucket(raw) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return 1;
    if (n <= 0.85) return 0.75;
    if (n >= 1.15) return 1.25;
    return 1;
  }

  function validateCustomSentence(raw) {
    const clean = String(raw || '').trim().replace(/\s+/g, ' ');
    if (!clean) return { ok: false, error: 'กรุณากรอกประโยคภาษาอังกฤษ' };
    if (clean.length > 600) return { ok: false, error: 'ความยาวประโยคต้องไม่เกิน 600 ตัวอักษร' };
    return { ok: true, text: clean };
  }

  function computeShadowingPauseMs(text, speed = 1) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
    const rate = normalizeSpeedBucket(speed);
    return Math.round(Math.max(2000, Math.min(12000, (words * 520 + 1000) / rate)));
  }

  function selectPreferredVoice(voices = [], accent = 'en-US') {
    const list = Array.isArray(voices) ? voices : [];
    const target = String(accent || 'en-US').toLowerCase();
    const prefix = target.split('-')[0];
    return list.find(v => String(v.lang || '').toLowerCase() === target) ||
      list.find(v => String(v.lang || '').toLowerCase().startsWith(prefix)) ||
      null;
  }

  const SENTENCES = [
    {
      id: 'water-schedule',
      text: 'Could you pass me a glass of water before the schedule starts?',
      meaning_th: 'ช่วยส่งแก้วน้ำให้ฉันก่อนเริ่มกำหนดการได้ไหม',
      level: 'L1_BASIC',
      accents: {
        'en-US': { ipa: '/kʊdʒuː pæs mi ə ɡlæs əv ˈwɔːtər bɪˈfɔːr ðə ˈskedʒuːl stɑːrts/', cue: 'T-flap ใน water (/t/ เบาคล้าย d), schedule ขึ้นต้น /sk/' },
        'en-GB': { ipa: '/kʊd juː pɑːs miː ə ɡlɑːs əv ˈwɔːtə bɪˈfɔː ðə ˈʃedjuːl stɑːts/', cue: 'Non-rhotic ไม่ม้วน r ท้าย water/before, schedule ขึ้นต้น /ʃ/' },
        'en-AU': { ipa: '/kʊd jʉː pæːs miː ə ɡlæːs əv ˈwoːtə bɪˈfoː ðə ˈʃedjʉːl stɑːts/', cue: 'สระใน water ยกสูงขึ้นเล็กน้อย และไม่ม้วน r ท้ายพยางค์' }
      }
    },
    {
      id: 'research-hypothesis',
      text: 'The data clearly supports our alternative hypothesis.',
      meaning_th: 'ข้อมูลสนับสนุนสมมติฐานทางเลือกของเราอย่างชัดเจน',
      level: 'L2_HS',
      accents: {
        'en-US': { ipa: '/ðə ˈdeɪtə ˈklɪrli səˈpɔːrts ˈaʊər ɔːlˈtɜːrnətɪv haɪˈpɑːθəsɪs/', cue: 'เน้นพยางค์ supports /ˈpɔːrts/ และ hypothesis /ˈpɑː/' },
        'en-GB': { ipa: '/ðə ˈdeɪtə ˈklɪəli səˈpɔːts ˈaʊər ɔːlˈtɜːnətɪv haɪˈpɒθəsɪs/', cue: 'Linking r ระหว่าง our และ alternative (/aʊər ɔːl/)' },
        'en-AU': { ipa: '/ðə ˈdæɪtə ˈklɪəli səˈpoːts ˈaːə ɔːlˈtɜːnətɪv haɪˈpɔθəsɪs/', cue: 'เสียงสระ /eɪ/ ใน data เปิดกว้างใกล้ /æɪ/' }
      }
    },
    {
      id: 'equilibrium-price',
      text: 'When supply decreases, the equilibrium price tends to rise.',
      meaning_th: 'เมื่ออุปทานลดลง ราคาดุลยภาพมีแนวโน้มปรับตัวสูงขึ้น',
      level: 'L2_HS',
      accents: {
        'en-US': { ipa: '/wen səˈplaɪ dɪˈkriːsɪz ðə ˌiːkwəˈlɪbriəm praɪs tendz tə raɪz/', cue: 'เชื่อมเสียง tends to -> /tendz tə/ ลดรูป to เป็น schwa' },
        'en-GB': { ipa: '/wen səˈplaɪ dɪˈkriːsɪz ði ˌiːkwɪˈlɪbrɪəm praɪs tendz tə raɪz/', cue: 'the หน้าสระออกเสียง /ði/ ชัดเจน' },
        'en-AU': { ipa: '/wen səˈplɑɪ dɪˈkriːsɪz ði ˌiːkwɪˈlɪbrɪəm prɑɪs tendz tə rɑɪz/', cue: 'diphthong ใน supply/price/rise ออกเสียงชัดและยาว' }
      }
    },
    {
      id: 'cellular-energy',
      text: 'Oxygen acts as the final electron acceptor in the mitochondria.',
      meaning_th: 'ออกซิเจนทำหน้าที่เป็นตัวรับอิเล็กตรอนตัวสุดท้ายในไมโทคอนเดรีย',
      level: 'L3_OLYMPIAD',
      accents: {
        'en-US': { ipa: '/ˈɑːksɪdʒən ækts æz ðə ˈfaɪnəl ɪˈlektrɑːn əkˈseptər ɪn ðə ˌmaɪtəˈkɑːndriə/', cue: 'เชื่อมเสียง acts as /ækts æz/ และเน้น acceptor /ˈsep/' },
        'en-GB': { ipa: '/ˈɒksɪdʒən ækts æz ðə ˈfaɪnəl ɪˈlektrɒn əkˈseptər ɪn ðə ˌmaɪtəʊˈkɒndrɪə/', cue: 'Intrusive/linking r ใน acceptor in' },
        'en-AU': { ipa: '/ˈɔksɪdʒən ækts æz ðə ˈfɑɪnəl ɪˈlektrɔn əkˈseptər ɪn ðə ˌmɑɪtəˈkɔndrɪə/', cue: 'เสียงสระ /o/ ใน oxygen/electron ชัดและกระชับ' }
      }
    },
    {
      id: 'critical-analysis',
      text: 'Rather than memorizing formulas, practice explaining why the method works.',
      meaning_th: 'แทนที่จะท่องจำสูตร ให้ฝึกอธิบายว่าทำไมวิธีนั้นจึงได้ผล',
      level: 'L2_HS',
      accents: {
        'en-US': { ipa: '/ˈræðər ðæn ˈmeməraɪzɪŋ ˈfɔːrmjələz ˈpræktɪs ɪkˈspleɪnɪŋ waɪ ðə ˈmeθəd wɜːrks/', cue: 'ลดจังหวะก่อน practice เพื่อแยกอนุประโยคให้ฟังง่าย' },
        'en-GB': { ipa: '/ˈrɑːðə ðæn ˈmeməraɪzɪŋ ˈfɔːmjʊləz ˈpræktɪs ɪkˈspleɪnɪŋ waɪ ðə ˈmeθəd wɜːks/', cue: 'rather ออกเสียงสระยาว /ˈrɑːðə/' },
        'en-AU': { ipa: '/ˈrɐːðə ðæn ˈmemərɑɪzɪŋ ˈfoːmjələz ˈpræktɪs ɪkˈsplæɪnɪŋ wɑɪ ðə ˈmeθəd wɜːks/', cue: 'ระวังการออกเสียง /θ/ ใน method ไม่ให้เป็น /t/' }
      }
    },
    {
      id: 'lab-presentation',
      text: 'Today we will compare two independent experiments under controlled conditions.',
      meaning_th: 'วันนี้เราจะเปรียบเทียบการทดลองอิสระสองชุดภายใต้สภาวะควบคุม',
      level: 'L4_UNI',
      accents: {
        'en-US': { ipa: '/təˈdeɪ wi wɪl kəmˈper tuː ˌɪndɪˈpendənt ɪkˈsperɪmənts ˈʌndər kənˈtroʊld kənˈdɪʃənz/', cue: 'เน้นคำสำคัญ compare, independent, controlled' },
        'en-GB': { ipa: '/təˈdeɪ wiː wɪl kəmˈpeə tuː ˌɪndɪˈpendənt ɪkˈsperɪmənts ˈʌndə kənˈtrəʊld kənˈdɪʃənz/', cue: 'Diphthong ใน controlled เป็น /əʊ/' },
        'en-AU': { ipa: '/təˈdæɪ wiː wɪl kəmˈpeə tʉː ˌɪndɪˈpendənt ɪkˈsperɪmənts ˈʌndə kənˈtrəʉld kənˈdɪʃənz/', cue: 'สระใน two ออกเสียงสูงและกลมน้อยลง (/tʉː/)' }
      }
    }
  ];

  const api = {
    ACCENTS,
    SPEEDS,
    SENTENCES,
    normalizeSpeedBucket,
    validateCustomSentence,
    computeShadowingPauseMs,
    selectPreferredVoice
  };
  host.StemEnglishAudioLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
