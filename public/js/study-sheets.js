(() => {
  const add = (target, tag, value = '', cls = '') => {
    const element = document.createElement(tag);
    if (cls) element.className = cls;
    if (value) element.textContent = value;
    target.append(element);
    return element;
  };
  const action = (target, label, callback) => {
    const button = add(target, 'button', label);
    button.type = 'button';
    button.addEventListener('click', callback);
    return button;
  };

  function asWebUrl(value) {
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url : null;
    } catch { return null; }
  }

  function webLink(target, title, url) {
    const link = add(target, 'a', title);
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }

  function mediaPreview(url, title, mediaKind) {
    const dialog = add(document.body, 'dialog', '', 'hub-dialog study-media-dialog');
    dialog.setAttribute('aria-label', title);
    const header = add(dialog, 'header', '', 'dialog-title');
    add(header, 'h2', title);
    action(header, 'ปิด', () => dialog.close());
    const stage = add(dialog, 'div', '', 'study-media-stage');
    const status = add(dialog, 'p', '', 'hint');
    status.setAttribute('role', 'status');
    webLink(dialog, 'เปิดไฟล์ต้นฉบับ', url);
    function show(kind) {
      stage.replaceChildren();
      const media = add(stage, kind);
      if (kind === 'img') {
        media.alt = title;
        media.referrerPolicy = 'no-referrer';
      }
      if (kind === 'iframe') media.title = title;
      if (kind === 'video' || kind === 'audio') {
        media.controls = true;
        media.preload = 'metadata';
      }
      media.addEventListener('error', () => {
        if (mediaKind === 'stream' && kind === 'video') show('img');
        else status.textContent = 'พรีวิวไม่ได้ ลองเปิดไฟล์ต้นฉบับ';
      }, {once:true});
      media.src = url.href;
    }
    const release = () => {
      const media = stage.firstElementChild;
      if (media instanceof HTMLMediaElement) media.pause();
      dialog.remove();
    };
    dialog.addEventListener('close', release, {once:true});
    show(mediaKind === 'stream' ? 'video' : mediaKind);
    dialog.showModal();
  }

  function renderLink(target, label, raw, embed) {
    const url = asWebUrl(raw);
    if (!url) {
      target.append(label);
      return;
    }
    const netlink = url.origin === 'https://net-link.tpwork.site' && /^\/api\/stream(?:\/|$)/.test(url.pathname);
    const extension = (url.searchParams.get('filename') || url.pathname).split('.').at(-1).toLowerCase();
    let kind;
    if (embed || /^(jpe?g|png|webp|gif|avif)$/.test(extension)) kind = 'img';
    else if (netlink) {
      if (/^(mp3|wav|ogg|m4a)$/.test(extension)) kind = 'audio';
      else if (extension === 'pdf' || /\bPDF\b/i.test(label)) kind = 'iframe';
      else if (/\b(?:image|photo)\b/i.test(label)) kind = 'img';
      else kind = 'stream';
    }
    if (!kind) return webLink(target,label,url);
    const card = add(target,'span','','study-media-card');
    webLink(card,label,url);
    action(card,'พรีวิว',()=>mediaPreview(url,label,kind));
  }

  const callouts = {note:'โน้ต',info:'ข้อมูล',warning:'ข้อควรระวัง',tip:'เทคนิค'};

  function markdown(source, target) {
    const lines = String(source).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').split(/\r?\n/);
    let list, code, equation, qa;
    function inline(element, text) {
      const format = segment => {
        element.insertAdjacentHTML('beforeend', window.StemMath.render(segment, safe=>safe
          .replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>')
          .replace(/\*([^*]+)\*/g,'<em>$1</em>')
          .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_,name,alias)=>'<strong>'+(alias||name)+'</strong>')));
      };
      let offset = 0;
      for (const match of text.matchAll(/(`[^`]+`|!?\[(?!\[)([^\]]+)\]\(<?(https?:\/\/[^\s>]+?(?:\([^\s)]*\)[^\s>]*?)?)>?(?:\s+"[^"]*")?\))/g)) {
        format(text.slice(offset,match.index));
        if (match[2]) renderLink(element,match[2],match[3],match[0].startsWith('!'));
        else format(match[0]);
        offset = match.index + match[0].length;
      }
      format(text.slice(offset));
    }
    const cells = line => line.trim().replace(/^\||\|$/g,'').split('|').map(value=>value.trim());
    for (let index=0;index<lines.length;index++) {
      const line=lines[index];
      if (line.trim().startsWith('```')) {
        code = code ? null : add(add(target,'pre'),'code');
        continue;
      }
      if (code) { code.append(line+'\n'); continue; }
      if (line.trim()==='$$'){
        if (equation) {
          inline(add(qa || target,'div','','study-display-math'),'$$\n'+equation.join('\n')+'\n$$');
          equation=null;
        } else equation=[];
        continue;
      }
      if (equation) { equation.push(line); continue; }
      const callout = /^>\s*\[!(note|info|warning|tip)\]([+-]?)\s*(.*)$/i.exec(line);
      if (callout) {
        qa = list = null;
        const type = callout[1].toLowerCase();
        const details = add(target,'details','','study-callout is-'+type);
        details.open = callout[2] !== '-';
        inline(add(details,'summary'),callout[3] || callouts[type]);
        const body = [];
        while (/^>/.test(lines[index+1] || '')) body.push(lines[++index].replace(/^>\s?/,''));
        markdown(body.join('\n'),add(details,'div','','study-callout-body'));
        continue;
      }
      const prompt = /^(?:[-*] +)?\*{0,2}(Q|A):\*{0,2}\s*(.*)$/i.exec(line.trim());
      if (prompt) {
        list = null;
        if (!qa || prompt[1].toUpperCase() === 'Q') qa = add(target,'div','','study-qa');
        const row = add(qa,'p');
        add(row,'strong',prompt[1].toUpperCase() === 'Q' ? 'ถาม' : 'ตอบ');
        inline(add(row,'span'),prompt[2]);
        continue;
      }
      const trap = /^(?:[-*] +)?\*{0,2}Exam Trap:\*{0,2}\s*(.*)$/i.exec(line.trim());
      if (trap) {
        qa = list = null;
        const row = add(target,'p','','study-exam-trap');
        add(row,'strong','Exam Trap');
        inline(add(row,'span'),trap[1]);
        continue;
      }
      if(line.includes('|') && /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[index+1]||'')){
        const table=add(target,'table');
        const head=add(add(table,'thead'),'tr');
        for(const value of cells(line))inline(add(head,'th'),value);
        const body=add(table,'tbody');
        index++;
        while(lines[index+1]?.includes('|')){
          const row=add(body,'tr');
          for(const value of cells(lines[++index]))inline(add(row,'td'),value);
        }
        continue;
      }
      if(/^>\s?/.test(line)){
        inline(add(target,'blockquote'),line.replace(/^>\s?/,''));
        continue;
      }
      const item=/^\s*(?:[-*]|\d+\.) (.*)$/.exec(line);
      if(item) {
        if(!list)list=add(target,/^\s*\d/.test(line)?'ol':'ul');
        inline(add(list,'li'),item[1]);
        continue;
      }
      list=null;
      if (line.trim()) qa = null;
      if (/^\s*\$\$.*\$\$\s*$/.test(line)) {
        inline(add(target,'div','','study-display-math'),line);
        continue;
      }
      const heading=/^(#{1,5})\s+(.+)$/.exec(line);
      if(heading)inline(add(target,'h'+Math.min(6,heading[1].length+2)),heading[2]);
      else if(line.trim())inline(add(target,'p'),line);
    }
    if(equation)add(target,'pre',equation.join('\n'));
  }

  function notes(target, chapter, api, signal, subtopic) {
    const section = add(target,'section','','study-note-panel');
    add(section,'h2','ชีทสรุปจาก Obsidian');
    const search=add(section,'form','','study-note-search');
    const input=add(search,'input');
    input.type='search';input.placeholder='ค้นหาโน้ตใน Obsidian';
    input.setAttribute('aria-label','ค้นหาโน้ตใน Obsidian');
    input.maxLength=120;
    add(search,'button','ค้นหา').type='submit';
    const body=add(section,'div','กำลังค้นหาชีท…');
    const route='/chapters/'+encodeURIComponent(chapter)+'/sheets';
    const paramsFor = fields => new URLSearchParams({ ...(subtopic ? { subtopic_id:subtopic } : {}), ...fields });
    function showNote(target, item) {
      const article=add(target,'article','','study-markdown');
      add(article,'h3',item.title);
      markdown(item.markdown,article);
    }
    async function readNote(target, id) {
      target.replaceChildren(add(document.createDocumentFragment(),'p','กำลังโหลดโน้ต…'));
      try {
        const data = await api(route+'?'+paramsFor({note_id:id}),{signal});
        if (signal?.aborted) return;
        target.replaceChildren();
        data.notes.forEach(item=>showNote(target,item));
      } catch (error) {
        if (!signal?.aborted) target.textContent = 'เปิดโน้ตไม่ได้ ลองใหม่อีกครั้ง';
      }
    }
    function linkedNotes(parent, items) {
      const links = add(parent,'section','','study-linked-notes');
      add(links,'h3','โน้ตที่เชื่อมโยงกันในคลัง');
      if (!items.length) add(links,'p','ยังไม่พบโน้ตที่เชื่อมโยงในคลัง','hint');
      const preview = document.createElement('div');
      const reasons = {wikilink:'ลิงก์ในโน้ต',tag:'แท็กร่วม',chapter:'บทเดียวกัน'};
      for (const item of items) {
        const row = add(links,'div','','study-note-suggestion');
        action(row,item.title,()=>readNote(preview,item.id));
        add(row,'span',reasons[item.reason] || reasons.chapter,'hint');
      }
      links.append(preview);
    }
    function showEnrichment(parent, data) {
      parent.replaceChildren();
      const {sources,exercises,errors} = data;
      if (!sources.length && !exercises.length && !errors.length) {
        add(parent,'p','ยังไม่มีข้อมูลในคลังพอสำหรับขยายความ','hint');
        return;
      }
      if (sources.length) add(parent,'h3','แนวคิดและสูตรจากคลัง');
      for (const source of sources) {
        const article = add(parent,'article','','study-markdown');
        const note = document.createElement('div');
        action(article,source.title,()=>readNote(note,source.id));
        let lastHeading;
        for (const entry of source.excerpts) {
          if (entry.heading && entry.heading !== lastHeading) add(article,'h4',entry.heading);
          lastHeading = entry.heading;
          markdown(entry.text,article);
        }
        article.append(note);
      }
      function questionRef(parent, item) {
        const link = add(parent,'a',item.title);
        link.href = '/?view=questions&question_id='+encodeURIComponent(item.id);
      }
      if (exercises.length) add(parent,'h3','วิธีทำจากโจทย์บทเดียวกัน');
      for (const exercise of exercises) {
        const card = add(parent,'article','','study-markdown');
        questionRef(card,exercise);
        markdown(exercise.explanation,card);
      }
      if (errors.length) add(parent,'h3','จุดที่ควรทบทวนจาก Error Log');
      for (const error of errors) {
        const card = add(parent,'article','','study-markdown');
        questionRef(card,error);
        add(card,'p','พบซ้ำ '+error.repeat_count+' ครั้ง','hint');
        markdown(error.root_cause || 'ยังไม่มีคำอธิบายสาเหตุ',card);
      }
    }
    let request=0;
    search.addEventListener('submit',event=>{event.preventDefault();load(input.value.trim());});
    async function load(query='') {
      const sequence=++request;
      body.replaceChildren(add(document.createDocumentFragment(),'p','กำลังค้นหาชีท…'));
      const params=new URLSearchParams();
      if(subtopic)params.set('subtopic_id',subtopic);
      if(query)params.set('q',query);
      try {
        const data=await api(route+(params.size?'?'+params:''), {signal});
        if(signal?.aborted || sequence!==request)return;
        body.replaceChildren();
        for(const item of data.notes || []) showNote(body,item);
        if(query && !data.suggestions?.length) add(body,'p','ไม่พบโน้ตจากคำค้นนี้');
        else if(!query && !data.notes?.length) add(body,'p',data.suggestions?.length
          ? 'ชีทที่เกี่ยวข้องกับบทนี้' : 'ยังไม่มีชีทที่ตรงกับบทนี้ ลองค้นหาด้วยชื่อโน้ต');
        for(const suggestion of data.suggestions || []){
          const row=add(body,'div','','study-note-suggestion');
          add(row,'span',suggestion.title);
          const button=action(row,'ผูกชีทกับบทนี้',async()=>{
            button.disabled=true;
            try {
              await api(route,{method:'POST',headers:{'Content-Type':'application/json'},
                body:JSON.stringify({topic_id:suggestion.id,subtopic_id:subtopic})});
              if(sequence!==request || signal?.aborted)return;
              input.value='';
              load();
            } catch (error) {
              add(row,'p',error.message==='NETLINK_ALREADY_BOUND'?'ชีทนี้ผูกกับบทอื่นแล้ว':'ผูกชีทไม่สำเร็จ');
              button.disabled=false;
            }
          });
        }
        if (!query) {
          linkedNotes(body,data.linked_notes || []);
          const result=add(body,'section','','study-enrichment');
          const enrich=action(body,'จัดระเบียบ & ขยายความจากคลังภายใน',async()=>{
            enrich.disabled=true;
            result.textContent='กำลังรวบรวมข้อมูลจากคลัง…';
            try {
              const data=await api(route+'?'+paramsFor({enrich:'1'}),{signal});
              if (!signal?.aborted && sequence===request) showEnrichment(result,data.enrichment);
            } catch (error) {
              if (!signal?.aborted) result.textContent='รวบรวมข้อมูลจากคลังไม่สำเร็จ';
            } finally { enrich.disabled=false; }
          });
          body.append(result);
        }
      } catch(error) {
        if(signal?.aborted || sequence!==request)return;
        body.replaceChildren();
        add(body,'p',['NETLINK_LOGIN_REQUIRED','LOGIN_REQUIRED'].includes(error.message)
          ? 'ต้องเข้าสู่ระบบใหม่' : 'NET-LINK ติดต่อไม่ได้');
        action(body,'ลองใหม่',()=>load(query));
      }
    }
    load();
  }

  let library;
  function engine(){
    library ||= import('/assets/pdfjs/legacy/build/pdf.min.mjs').then(pdf=>{
      pdf.GlobalWorkerOptions.workerSrc='/assets/pdfjs/legacy/build/pdf.worker.min.mjs';
      return pdf;
    }).catch(error=>{library=null;throw error;});
    return library;
  }

  function mount(target,{chapter,api,initial}={}){
    const root=add(target,'section','','study-pdf-view');
    const toolbar=add(root,'div','','study-pdf-toolbar');
    const fileLabel=add(toolbar,'label','เปิด PDF จากเครื่อง','study-file-picker');
    const file=add(fileLabel,'input');
    file.type='file';file.accept='application/pdf,.pdf';
    const select=add(toolbar,'select');
    select.setAttribute('aria-label','เลือก PDF ประจำบท');
    select.add(new Option('เลือก PDF ประจำบท',''));
    select.hidden=!chapter;
    const previous=action(toolbar,'ก่อนหน้า',()=>move(-1));
    const next=action(toolbar,'ถัดไป',()=>move(1));
    const pageInput=add(toolbar,'input');
    pageInput.type='number';pageInput.min=1;pageInput.setAttribute('aria-label','เลขหน้า');
    const zoom=add(toolbar,'select');
    zoom.setAttribute('aria-label','ซูม PDF');
    for(const amount of [75,100,125,150,200])zoom.add(new Option(amount+'%',String(amount)));
    zoom.value='100';
    const status=add(root,'p','เลือกไฟล์ PDF เพื่อเริ่มอ่าน','study-pdf-status');
    status.setAttribute('role','status');
    const scroll=add(root,'div','','study-pdf-scroll');
    const canvas=add(scroll,'canvas');
    canvas.hidden=true;
    let aborted=false, generation=0, task, pageTask, documentPdf, selection, page=1, objectUrl, drawSequence=0;
    const controller=new AbortController();
    const on=(element,event,fn)=>element.addEventListener(event,fn,{signal:controller.signal});
    function buttons(){
      previous.disabled=!documentPdf||page<=1;
      next.disabled=!documentPdf||page>=documentPdf.numPages;
      pageInput.disabled=zoom.disabled=!documentPdf;
      pageInput.value=String(page);
    }
    function move(delta){if(documentPdf){page=Math.max(1,Math.min(documentPdf.numPages,page+delta));draw();}}
    function stop(){
      drawSequence++;
      pageTask?.cancel();
      task?.destroy().catch(()=>{});
      task=pageTask=documentPdf=null;
      if(objectUrl)URL.revokeObjectURL(objectUrl);
      objectUrl=null;
    }
    async function draw(){
      if(!documentPdf||aborted)return;
      const serial=++drawSequence;
      pageTask?.cancel();
      const requested=page;
      try {
        const pdfPage=await documentPdf.getPage(requested);
        if(serial!==drawSequence||aborted)return;
        const natural=pdfPage.getViewport({scale:1});
        const fit=Math.max(180,scroll.clientWidth-24)/natural.width;
        const viewport=pdfPage.getViewport({scale: fit*Number(zoom.value)/100});
        const density=Math.min(devicePixelRatio,2,Math.sqrt(12000000/(viewport.width*viewport.height)));
        canvas.width=Math.ceil(viewport.width*density);canvas.height=Math.ceil(viewport.height*density);
        canvas.style.width=viewport.width+'px';canvas.style.height=viewport.height+'px';
        pageTask=pdfPage.render({canvasContext:canvas.getContext('2d'),viewport,transform:[density,0,0,density,0,0]});
        await pageTask.promise;
        if(serial!==drawSequence||aborted)return;
        canvas.hidden=false;status.textContent='หน้า '+page+' จาก '+documentPdf.numPages;
        try{localStorage.setItem('3pstem-pdf-page:'+selection.key,String(page));}catch{}
        buttons();
      }catch(error){
        if(!aborted&&serial===drawSequence&&error.name!=='RenderingCancelledException')status.textContent='แสดงหน้านี้ไม่สำเร็จ';
      }
    }
    async function open(source){
      const version=++generation;
      stop();selection=source;buttons();canvas.hidden=true;status.textContent='กำลังเปิด PDF…';
      const url=source.file?(objectUrl=URL.createObjectURL(source.file)):source.url;
      try{
        const pdf=await engine();
        if(aborted||version!==generation)return;
        task=pdf.getDocument({
          url, disableStream:true, disableAutoFetch:true, rangeChunkSize:262144, isEvalSupported:false,
          cMapUrl:'/assets/pdfjs/cmaps/', cMapPacked:true, standardFontDataUrl:'/assets/pdfjs/standard_fonts/'
        });
        const opened=await task.promise;
        if(aborted||version!==generation)return;
        documentPdf=opened;
        let saved=1;
        try{saved=Number(localStorage.getItem('3pstem-pdf-page:'+source.key))||1;}catch{}
        page=Math.max(1,Math.min(opened.numPages,saved));buttons();draw();
      }catch(error){
        if(aborted||version!==generation)return;
        status.textContent=error?.status===401?'ต้องเข้าสู่ระบบใหม่':'เปิดในตัวอ่าน PDF ไม่สำเร็จ';
        const link=add(status,'a',' เปิด PDF ในแท็บใหม่');
        link.href=url;link.target='_blank';link.rel='noopener';
      }
    }
    on(file,'change',()=>{
      const item=file.files[0];
      if(item)open({file:item,key:'local:'+item.name+':'+item.size+':'+item.lastModified});
    });
    on(select,'change',()=>{
      if(select.value)open({url:'/bff/resources/'+encodeURIComponent(select.value)+'/pdf',key:select.value});
    });
    on(pageInput,'change',()=>{if(documentPdf)move(Math.trunc(Number(pageInput.value)||1)-page);});
    on(zoom,'change',draw);
    buttons();
    const observer=new ResizeObserver(()=>{if(documentPdf)draw();});observer.observe(scroll);
    if(chapter&&api)api('/resources?'+new URLSearchParams({chapter_id:chapter,limit:'20'}),{signal:controller.signal}).then(data=>{
      if(aborted)return;
      for(const item of data.items||[])if(item.mime_type==='application/pdf')select.add(new Option(item.filename,item.id));
      if(select.options.length===1)select.options[0].textContent='บทนี้ยังไม่มี PDF';
    }).catch(()=>{if(!aborted)select.options[0].textContent='โหลดรายการ PDF ไม่ได้';});
    if(initial)open(initial);
    return {dispose(){aborted=true;observer.disconnect();controller.abort();stop();}};
  }

  function openPair({chapter,api,lab}) {
    const dialog=document.createElement('dialog');dialog.className='study-pdf-dialog';
    dialog.setAttribute('aria-label','อ่าน PDF คู่กับ Lab');
    const header=add(dialog,'header','','study-pair-header');
    add(header,'h2','อ่าน PDF คู่กับ Lab');
    action(header,'ปิด',()=>dialog.close());
    const split=add(dialog,'div','','study-pdf-split');
    const documentPane=add(split,'div');
    const labPane=add(split,'div');
    const divider=action(split,'ปรับสัดส่วน Lab และ PDF',()=>{});
    divider.className='fr-divider study-pdf-divider';
    divider.setAttribute('role','separator');divider.setAttribute('aria-orientation','vertical');
    divider.setAttribute('aria-valuemin','30');divider.setAttribute('aria-valuemax','70');
    let value=50;
    function fit(percent){
      value=Math.max(30,Math.min(70,Math.round(percent)));
      split.style.setProperty('--sheet-ratio',value+'%');
      divider.setAttribute('aria-valuenow',value);
    }
    fit(50);
    divider.addEventListener('keydown',event=>{
      if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){
        event.preventDefault();fit({ArrowLeft:value-5,ArrowRight:value+5,Home:30,End:70}[event.key]);
      }
    });
    divider.addEventListener('pointerdown',event=>divider.setPointerCapture(event.pointerId));
    divider.addEventListener('pointermove',event=>{
      if(divider.hasPointerCapture(event.pointerId)){
        const bounds=split.getBoundingClientRect();
        fit((event.clientX-bounds.left)/bounds.width*100);
      }
    });
    document.body.append(dialog);dialog.showModal();
    window.dispatchEvent(new Event('stem:focus-layout'));
    const viewer=mount(documentPane,{chapter,api});
    if(lab)window.StemDiagrams.append(labPane,lab,{eager:true,viewport:false});
    else add(labPane,'p','บทนี้ยังไม่มี Lab ให้เปิดคู่กับชีท');
    dialog.addEventListener('close',()=>{viewer.dispose();window.StemDiagrams.disposeWithin(dialog);dialog.remove();},{once:true});
  }
  window.StemSheets={notes,mount,openPair};
})();
