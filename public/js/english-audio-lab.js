(function (host) {
  'use strict';

  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function mount(container) {
    if (!container) return null;
    const logic = host.StemEnglishAudioLogic;
    if (!logic) {
      container.replaceChildren(el('p', 'ไม่สามารถโหลดข้อมูล English Audio Lab ได้'));
      return null;
    }

    let sentences = logic.SENTENCES.slice();
    let selectedId = sentences[0].id;
    let accent = 'en-US';
    let speed = 1;
    let disposed = false;

    let activeAudioEl = null;
    let activeRecorder = null;
    let activeStream = null;
    let recordedBlobUrl = '';
    let shadowTimer = null;
    let shadowInterval = null;
    let audioChunks = [];

    function stopShadowTimers() {
      if (shadowTimer) { clearTimeout(shadowTimer); shadowTimer = null; }
      if (shadowInterval) { clearInterval(shadowInterval); shadowInterval = null; }
    }

    function stopStream() {
      if (activeStream && typeof activeStream.getTracks === 'function') {
        activeStream.getTracks().forEach(t => {
          try { t.stop(); } catch {}
        });
      }
      activeStream = null;
    }

    function stopRecording() {
      if (activeRecorder && activeRecorder.state !== 'inactive') {
        try { activeRecorder.stop(); } catch {}
      }
      activeRecorder = null;
      stopStream();
    }

    function revokeRecordingUrl() {
      if (recordedBlobUrl && typeof URL !== 'undefined' && URL.revokeObjectURL) {
        try { URL.revokeObjectURL(recordedBlobUrl); } catch {}
      }
      recordedBlobUrl = '';
    }

    function stopAllPlayback() {
      stopShadowTimers();
      try { window.speechSynthesis?.cancel?.(); } catch {}
      if (activeAudioEl) {
        try { activeAudioEl.pause(); activeAudioEl.currentTime = 0; } catch {}
      }
    }

    function cleanup() {
      stopAllPlayback();
      stopRecording();
      revokeRecordingUrl();
    }

    const shell = el('section', null, 'audio-lab-shell');
    const header = el('div', null, 'audio-lab-head');
    header.append(el('h4', 'English Audio & Speaking Lab (US / UK / AU)'));
    const statusLine = el('p', 'เลือกประโยคแล้วกดฟังเสียงหรือเริ่มฝึก Shadowing', 'hint');
    statusLine.setAttribute('role', 'status');

    const controls = el('div', null, 'tools audio-lab-controls');
    const accentRow = el('div', null, 'tools');
    const accentBtns = [];
    for (const acc of logic.ACCENTS) {
      const b = el('button', acc.label, 'chip-btn');
      b.type = 'button';
      b.dataset.accent = acc.id;
      b.setAttribute('aria-pressed', String(acc.id === accent));
      b.addEventListener('click', () => {
        accent = acc.id;
        accentBtns.forEach(x => x.setAttribute('aria-pressed', String(x.dataset.accent === accent)));
        stopAllPlayback();
        renderDetail();
      });
      accentBtns.push(b);
      accentRow.append(b);
    }

    const speedRow = el('div', null, 'tools');
    const speedBtns = [];
    for (const sp of logic.SPEEDS) {
      const b = el('button', sp + 'x', 'chip-btn');
      b.type = 'button';
      b.dataset.speed = String(sp);
      b.setAttribute('aria-pressed', String(sp === speed));
      b.addEventListener('click', () => {
        speed = sp;
        speedBtns.forEach(x => x.setAttribute('aria-pressed', String(Number(x.dataset.speed) === speed)));
      });
      speedBtns.push(b);
      speedRow.append(b);
    }
    controls.append(accentRow, speedRow);

    const listBox = el('div', null, 'audio-lab-list');
    const detailCard = el('article', null, 'callout audio-lab-detail');
    const phraseText = el('p', null, 'audio-lab-phrase');
    const meaningText = el('p', null, 'hint');
    const ipaText = el('p', null, 'audio-lab-ipa');
    const cueText = el('p', null, 'hint');

    const actionRow = el('div', null, 'tools');
    const playBtn = el('button', 'เล่นเสียงต้นแบบ', 'primary');
    playBtn.type = 'button';
    const shadowBtn = el('button', 'เริ่ม Shadowing', 'chip-btn');
    shadowBtn.type = 'button';
    const recordBtn = el('button', 'อัดเสียงพูดตาม', 'chip-btn');
    recordBtn.type = 'button';
    const stopBtn = el('button', 'หยุด', 'btn-quiet');
    stopBtn.type = 'button';
    const shadowStatus = el('p', '', 'hint');
    shadowStatus.setAttribute('role', 'status');

    const replayAudio = document.createElement('audio');
    replayAudio.controls = true;
    replayAudio.hidden = true;
    replayAudio.setAttribute('aria-label', 'เสียงที่คุณอัดไว้สำหรับเทียบสำเนียง');

    actionRow.append(playBtn, shadowBtn, recordBtn, stopBtn);
    detailCard.append(phraseText, meaningText, ipaText, cueText, actionRow, shadowStatus, replayAudio);

    const customForm = document.createElement('form');
    customForm.className = 'tools audio-lab-custom';
    const customInput = document.createElement('input');
    customInput.type = 'text';
    customInput.maxLength = 600;
    customInput.placeholder = 'เพิ่มประโยคภาษาอังกฤษเพื่อฝึกเอง...';
    customInput.setAttribute('aria-label', 'ประโยคภาษาอังกฤษเพิ่มเติม');
    const customBtn = el('button', 'เพิ่มประโยค');
    customBtn.type = 'submit';
    customForm.append(customInput, customBtn);
    customForm.addEventListener('submit', event => {
      event.preventDefault();
      const check = logic.validateCustomSentence(customInput.value);
      if (!check.ok) {
        statusLine.textContent = check.error;
        return;
      }
      const id = 'custom-' + Date.now();
      sentences.push({
        id,
        text: check.text,
        meaning_th: 'ประโยคที่เพิ่มเอง',
        level: 'CUSTOM',
        accents: {
          'en-US': { ipa: 'ฝึกสังเกตการเน้นคำหลัก (content words)', cue: 'โหมดประโยคกำหนดเอง' },
          'en-GB': { ipa: 'ฝึกสังเกตการไม่ม้วน r ท้ายพยางค์', cue: 'โหมดประโยคกำหนดเอง' },
          'en-AU': { ipa: 'ฝึกสังเกตสระเปิดและจังหวะเสียง', cue: 'โหมดประโยคกำหนดเอง' }
        }
      });
      selectedId = id;
      customInput.value = '';
      renderList();
      renderDetail();
      statusLine.textContent = 'เพิ่มประโยคใหม่แล้ว';
    });

    function getCurrent() {
      return sentences.find(s => s.id === selectedId) || sentences[0];
    }

    function renderList() {
      listBox.replaceChildren();
      for (const s of sentences) {
        const b = el('button', s.text, 'chip-btn audio-lab-item');
        b.type = 'button';
        b.setAttribute('aria-pressed', String(s.id === selectedId));
        b.addEventListener('click', () => {
          cleanup();
          replayAudio.hidden = true;
          selectedId = s.id;
          renderList();
          renderDetail();
        });
        listBox.append(b);
      }
    }

    function renderDetail() {
      const s = getCurrent();
      const accInfo = s.accents?.[accent] || {};
      phraseText.textContent = s.text;
      meaningText.textContent = s.meaning_th || '';
      ipaText.textContent = 'IPA (' + accent + '): ' + (accInfo.ipa || '-');
      cueText.textContent = 'จุดสังเกต: ' + (accInfo.cue || '-');
    }

    function speakWithBrowser(text) {
      return new Promise(resolve => {
        if (!window.speechSynthesis || typeof SpeechSynthesisUtterance !== 'function') {
          statusLine.textContent = 'เบราว์เซอร์นี้ไม่รองรับเสียงสังเคราะห์ (Web Speech API)';
          resolve(false);
          return;
        }
        try { window.speechSynthesis.cancel(); } catch {}
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = accent;
        utter.rate = speed;
        const preferred = logic.selectPreferredVoice(window.speechSynthesis.getVoices?.() || [], accent);
        if (preferred) utter.voice = preferred;
        utter.onend = () => resolve(true);
        utter.onerror = () => resolve(false);
        window.speechSynthesis.speak(utter);
      });
    }

    async function playCurrent() {
      const s = getCurrent();
      stopAllPlayback();
      statusLine.textContent = 'กำลังเตรียมเสียง (' + accent + ', ' + speed + 'x)...';
      try {
        const resp = await fetch('/bff/audio/synthesize', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: s.text, accent, speed })
        });
        const data = await resp.json().catch(() => ({}));
        if (disposed) return false;
        if (resp.ok && data.ok && data.audio_url && data.mode !== 'browser_speech') {
          statusLine.textContent = data.cached
            ? 'เล่นจากแคชเสียง (0 API cost)'
            : 'เล่นเสียงจากระบบสังเคราะห์';
          activeAudioEl = new Audio(data.audio_url);
          activeAudioEl.playbackRate = speed;
          await activeAudioEl.play();
          return new Promise(resolve => {
            activeAudioEl.addEventListener('ended', () => resolve(true), { once: true });
            activeAudioEl.addEventListener('error', () => resolve(false), { once: true });
          });
        }
        statusLine.textContent = 'ใช้เสียงเบราว์เซอร์ฟรี (Web Speech API — ' + (data.reason || 'fallback') + ')';
        return speakWithBrowser(s.text);
      } catch {
        statusLine.textContent = 'ใช้เสียงเบราว์เซอร์ฟรี (Web Speech API)';
        return speakWithBrowser(s.text);
      }
    }

    async function startShadowing() {
      const s = getCurrent();
      stopAllPlayback();
      shadowStatus.textContent = 'กำลังเล่นต้นแบบสำหรับ Shadowing...';
      await playCurrent();
      if (disposed) return;
      const pauseMs = logic.computeShadowingPauseMs(s.text, speed);
      let remSec = Math.ceil(pauseMs / 1000);
      shadowStatus.textContent = 'ถึงตาคุณพูดตาม (' + remSec + ' วินาที)';
      shadowInterval = setInterval(() => {
        remSec -= 1;
        if (remSec > 0) shadowStatus.textContent = 'ถึงตาคุณพูดตาม (' + remSec + ' วินาที)';
      }, 1000);
      shadowTimer = setTimeout(() => {
        stopShadowTimers();
        shadowStatus.textContent = 'จบรอบ Shadowing แล้ว กดฟังซ้ำหรืออัดเสียงเพื่อเทียบสำเนียงได้';
      }, pauseMs);
    }

    async function toggleRecord() {
      if (activeRecorder && activeRecorder.state === 'recording') {
        stopRecording();
        recordBtn.textContent = 'อัดเสียงพูดตาม';
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder !== 'function') {
        shadowStatus.textContent = 'เบราว์เซอร์นี้ไม่รองรับการอัดเสียง (MediaRecorder) — ยังฝึก Shadowing แบบออกเสียงตามได้ตามปกติ';
        return;
      }
      try {
        stopRecording();
        revokeRecordingUrl();
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (disposed) {
          stream.getTracks().forEach(t => { try { t.stop(); } catch {} });
          return;
        }
        activeStream = stream;
        audioChunks = [];
        const recorder = new MediaRecorder(stream);
        activeRecorder = recorder;
        recorder.addEventListener('dataavailable', ev => {
          if (ev.data && ev.data.size > 0) audioChunks.push(ev.data);
        });
        recorder.addEventListener('stop', () => {
          stopStream();
          if (disposed || !audioChunks.length) return;
          const blob = new Blob(audioChunks, { type: recorder.mimeType || 'audio/webm' });
          revokeRecordingUrl();
          recordedBlobUrl = URL.createObjectURL(blob);
          replayAudio.src = recordedBlobUrl;
          replayAudio.hidden = false;
          recordBtn.textContent = 'อัดเสียงพูดตาม';
          shadowStatus.textContent = 'บันทึกเสียงเรียบร้อย กดเล่นด้านล่างเพื่อเทียบกับเสียงต้นแบบ';
        });
        recorder.start();
        recordBtn.textContent = 'หยุดอัดเสียง';
        shadowStatus.textContent = 'กำลังอัดเสียงของคุณ... กดอีกครั้งเพื่อหยุด';
      } catch {
        stopStream();
        recordBtn.textContent = 'อัดเสียงพูดตาม';
        shadowStatus.textContent = 'ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน — ยังฝึกฟังและ Shadowing ได้ตามปกติ';
      }
    }

    playBtn.addEventListener('click', () => { playCurrent(); });
    shadowBtn.addEventListener('click', () => { startShadowing(); });
    recordBtn.addEventListener('click', () => { toggleRecord(); });
    stopBtn.addEventListener('click', () => {
      cleanup();
      recordBtn.textContent = 'อัดเสียงพูดตาม';
      shadowStatus.textContent = 'หยุดเล่นและหยุดอัดเสียงแล้ว';
    });

    shell.append(header, controls, listBox, detailCard, customForm, statusLine);
    container.replaceChildren(shell);
    renderList();
    renderDetail();

    const dispose = () => {
      if (disposed) return;
      disposed = true;
      window.removeEventListener('pagehide', dispose);
      cleanup();
      container.replaceChildren();
    };
    window.addEventListener('pagehide', dispose);

    return { dispose };
  }

  const api = { mount };
  host.StemEnglishAudioLab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
