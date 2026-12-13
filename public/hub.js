const hubPresets={
  lesson:'Deep Interactive Lesson',
  parallel:'Generate Parallel Hard Problems',
  diagnose:'Diagnose Chapter Weaknesses',
  synthesis:'External Textbook Synthesis'
};
const errorTypes={
  concept:'แนวคิด',algebra:'พีชคณิต',condition_missed:'พลาดเงื่อนไข',diagram_misread:'อ่านแผนภาพผิด',unclassified:'ยังไม่ได้จัดประเภท'
};
const modeLabels={mcq:'ปรนัย',short:'ตอบสั้น',freehand:'แสดงวิธีทำ'};
let dashboardRequest=0;
function drawer(title){
  const dialog=document.createElement('dialog');
  dialog.className='hub-dialog';
  dialog.setAttribute('aria-label',title);
  const header=node('div','','dialog-title');
  header.append(node('h2',title),button('ปิด',()=>dialog.close()));
  const body=node('div');
  dialog.append(header,body);
  document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  dialog.showModal();
  return {dialog,body};
}
function field(parent,label,element){
  const wrapper=node('label',label);
  wrapper.append(element);
  parent.append(wrapper);
  return element;
}
function input(type='text',value=''){
  const control=document.createElement('input');
  control.type=type;
  control.value=value;
  return control;
}
function dropdown(values,initial=''){
  const control=document.createElement('select');
  control.append(...values.map(([id,label])=>new Option(label,id)));
  if(initial)control.value=initial;
  return control;
}
function targetPicker(parent,init=state.target){
  const row=node('div','','upload-controls');
  const subject=field(row,'วิชา',dropdown([['','เลือกวิชา'],...state.taxonomy.subjects.map(s=>[s.id,s.name_th])],init.subject_id));
  const chapter=field(row,'บทเรียน',dropdown([['','เลือกบทเรียน']]));
  const topic=field(row,'หัวข้อย่อย',dropdown([['','ทั้งบท']]));
  const difficulty=field(row,'ความยาก',dropdown([['','ทุกระดับ'],...state.taxonomy.difficulties.map(d=>[d.id,d.name_th])]));
  const chapters=()=>state.taxonomy.subjects.find(item=>item.id===subject.value)?.chapters||[];
  function updateTopics(selected){
    const value=chapters().find(item=>item.id===chapter.value);
    topic.replaceChildren(new Option('ทั้งบท',''),...(value?.subtopics||[]).map(t=>new Option(t.name_th,t.id)));
    if(selected)topic.value=selected;
  }
  function updateChapters(selected){
    chapter.replaceChildren(new Option('เลือกบทเรียน',''),...chapters().map(c=>new Option(c.name_th,c.id)));
    if(selected)chapter.value=selected;
  }
  subject.addEventListener('change',()=>{updateChapters();updateTopics();});
  chapter.addEventListener('change',()=>updateTopics());
  updateChapters(init.chapter_id);
  updateTopics(init.subtopic_id);
  parent.append(row);
  return {row,subject,chapter,topic,read:()=>({subject_id:subject.value,chapter_id:chapter.value,subtopic_id:topic.value,difficulty_id:difficulty.value})};
}

function metricBadge(row){
  const empty=value=>value==null?'–':String(value);
  const label=empty(row.notes)+' / '+empty(row.questions)+' / '+empty(row.errors);
  return node('span',label,'hub-count');
}

async function refreshDashboard(){
  const sequence=++dashboardRequest;
  const data=await api('/hub/dashboard');
  if(sequence!==dashboardRequest)return;
  state.dashboard=data;
  const nav=$('taxonomy');
  for(const subject of data.subjects){
    const records=[subject,...subject.chapters];
    for(const entry of records){
      const element=nav.querySelector('[data-count-target="'+CSS.escape(entry.id)+'"]');
      if(element){
        element.textContent=metricBadge(entry).textContent;
        element.setAttribute('title','ตำรา / โจทย์ / ข้อผิดพลาดค้าง');
      }
    }
  }
  if(!state.target.chapter_id && state.tab==='notes')paintDashboard(data);
}

function paintDashboard(data){
  const host=$('hub-dashboard');
  const cards=node('div','','kpi-grid');
  for(const [label,value,detail] of [
    ['ตำราทั้งหมด',data.notes??'—',''],
    ['โจทย์ STEM',Object.values(data.modes).reduce((n,x)=>n+x,0),
      Object.entries(data.modes).map(([key,number])=>modeLabels[key]+' '+number).join(' · ')],
    ['รอตรวจวิธีทำ',data.pending,''],
    ['ข้อผิดพลาดค้าง',data.errors,''],
    ['งบ AI Engine','฿'+price(data.budget.used),'จาก ฿'+price(data.budget.monthly_cap)]
  ]){
    const card=node('article','','hub-kpi');
    card.append(node('h3',label),node('strong',String(value)));
    if(detail)card.append(node('small',detail,'hint'));
    cards.append(card);
  }
  const actions=node('div','','tools');
  actions.append(button('+ สร้างโจทย์ STEM',openCreate,'primary'),button('นำเข้าจาก AI ภายนอก',openImport),button('Prompt Bridge',()=>openPrompt()),button('กระดานวาด Sandbox',openSandbox));
  const subjects=node('div','','subject-grid');
  for(const entry of data.subjects){
    const subject=state.taxonomy.subjects.find(s=>s.id===entry.id);
    if(!subject)continue;
    const tile=node('article','','chapter-card');
    tile.append(button(subject.name_th,()=>choose({subject_id:entry.id}),'chapter-link'),
      node('p',(entry.notes??'—')+' ตำรา · '+entry.questions+' โจทย์ · '+entry.errors+' ข้อผิดพลาดค้าง','hint'));
    const linked=entry.questions-entry.uncategorized;
    const bar=document.createElement('progress');
    bar.max=Math.max(1,entry.questions);bar.value=linked;bar.setAttribute('aria-label','โจทย์ที่จัดเข้าบทแล้ว');
    tile.append(bar,node('small',entry.uncategorized+' ข้อรอจัดเข้าบท','hint'));
    if(entry.uncategorized)tile.append(button('จัดโจทย์เข้าบท',()=>openCandidates(entry.id)));
    subjects.append(tile);
  }
  const activity=node('section','','hub-activity');
  activity.append(node('h2','กิจกรรมและงานค้าง'));
  const statusLabel={ready:'เสร็จแล้ว',failed:'ล้มเหลว',paused:'พักไว้',pending:'รอคิว',running:'กำลังทำงาน',grading:'กำลังตรวจ',needs_review:'รอตรวจทาน'};
  for(const job of data.jobs){
    const row=node('div','','activity-row');
    row.append(node('span',job.filename+' · '+(statusLabel[job.status]||job.status)));
    if(job.error)row.append(node('small',job.error,'hint'));
    if(job.note_id)row.append(button('เปิดตำรา',()=>openNote(job.note_id)));
    row.append(button('รายละเอียด',()=>{
      const view=drawer(job.filename);
      return showTrace(job,view.body).catch(error=>view.body.textContent=message(error));
    }));
    activity.append(row);
  }
  for(const review of data.reviews){
    const row=node('div','','activity-row');
    row.append(node('span',review.title+' · '+(statusLabel[review.status]||review.status)),
      button('เปิดผลตรวจ',()=>{
        const view=drawer(review.title);
        return showGrading(review.id,view.body).catch(error=>view.body.textContent=message(error));
      }));
    activity.append(row);
  }
  if(!data.jobs.length && !data.reviews.length)activity.append(node('p','ไม่มีงานค้าง','hint'));
  host.replaceChildren(cards,actions,node('h2','ภาพรวมรายวิชา'),subjects,activity);
}

function hubRoute(suffix, target=state.target, extra={}){
  const query=new URLSearchParams(Object.entries({subject_id:target.subject_id,subtopic_id:target.subtopic_id,...extra}).filter(([,value])=>value));
  return '/chapters/'+encodeURIComponent(target.chapter_id)+'/'+suffix+'?'+query;
}
async function loadChapterPanel(container,generation,tab){
  const target={...state.target};
  const data=await api(hubRoute('hub',target));
  if(generation!==state.generation)return data;
  if(tab==='notes'){
    if(data.diagrams.length)container.append(button('เปิดแผนภาพของบท ('+data.diagrams.length+')',()=>switchHubTab('lab')));
  }
  if(tab==='lab'){
    container.append(node('h2','แผนภาพและซิมูเลชัน'));
    if(!data.diagrams.length)container.append(node('p','บทนี้ยังไม่มีแผนภาพ','hint'));
    const grid=node('div','','hub-lab');
    for(const diagram of data.diagrams){
      const tile=node('article','','chapter-card');
      if(diagram.question_title)tile.append(node('p',diagram.question_title,'hint'));
      StemDiagrams.append(tile,diagram);
      if(diagram.spec.url){const href=document.createElement('a');href.href=diagram.spec.url;href.target='_blank';href.rel='noopener noreferrer';href.textContent='เปิดต้นฉบับ';tile.append(href);}
      grid.append(tile);
    }
    container.append(grid);
  }
  if(tab==='tutors'){
    const labels={heuristics:'เทคนิค',references:'อ้างอิงจากครู',crystallization:'บันทึกตกผลึก'};
    for(const [kind,items] of Object.entries(data.tutors)){
      const section=node('section','','hub-block');
      section.append(node('h2',labels[kind]));
      for(const item of items.items){
        const card=node('article','','callout');
        const body=item.shortcut_rule||item.excerpt_markdown||item.own_mental_model;
        card.innerHTML='<h3>'+render(kind==='crystallization'?'บันทึก #'+item.id:item.title)+'</h3><div>'+render(body)+'</div>';
        for(const field of ['when_to_use','pitfall_warning','own_trigger_rule','own_trap_warning']){
          if(item[field]){const paragraph=node('p');paragraph.innerHTML=render(item[field]);card.append(paragraph);}
        }
        section.append(card);
      }
      if(!items.items.length)section.append(node('p','ยังไม่มีรายการที่เชื่อมกับบทนี้','hint'));
      if(items.unlinked.length){
        const unlinked=document.createElement('details');
        unlinked.append(node('summary','รายการที่ยังไม่เชื่อม'));
        for(const item of items.unlinked){
          const title=kind==='crystallization'?'บันทึก #'+item.id:item.title;
          const row=node('div','','activity-row');
          row.append(node('span',title),button('เชื่อมกับบทนี้',async(el)=>{
            el.disabled=true;
            try {await api(hubRoute('bind-tutor',target),requestOptions('POST',{kind,id:item.id}));if(state.target.chapter_id===target.chapter_id)await reload();}
            finally{el.disabled=false;}
          }));
          unlinked.append(row);
        }
        section.append(unlinked);
      }
      container.append(section);
    }
  }
  if(tab==='errors'){
    const total=data.mastery.total;
    const mastery=node('section','','callout is-math');
    mastery.append(node('h2','ความชำนาญของบท'),node('p','ตอบถูกแล้ว '+data.mastery.solved+' จาก '+total+' ข้อ'));
    const bar=document.createElement('progress');bar.max=Math.max(1,total);bar.value=data.mastery.solved;bar.setAttribute('aria-label','จำนวนโจทย์ที่ตอบถูกแล้ว');
    mastery.append(bar);
    container.append(mastery);
    if(!data.errors.length)container.append(node('p','ไม่มีข้อผิดพลาดค้างในบทนี้','hint'));
    for(const group of Object.keys(errorTypes)){
      const related=data.errors.filter(item=>item.subtype===group);
      if(!related.length)continue;
      const section=node('section','','hub-block');
      const count=data.breakdown.find(item=>item.subtype===group)?.total||related.length;
      section.append(node('h2',errorTypes[group]+' · '+count));
      for(const item of related){
        const card=node('article','','callout is-warning');
        card.innerHTML='<h3>'+render(item.title||'โจทย์ '+item.question_id)+'</h3><p>'+render(item.root_cause)+'</p>';
        card.append(button('ลองทำข้อนี้อีกครั้ง',()=>{
          state.tab='questions';
          choose({subject_id:target.subject_id,chapter_id:target.chapter_id},{question_id:item.question_id});
        }));
        section.append(card);
      }
      container.append(section);
    }
  }
  return data;
}
function switchHubTab(tab){state.tab=tab;reload().catch(error=>{$('status').textContent=message(error);});}

function openCandidates(subjectId=state.target.subject_id){
  const {body}=drawer('จัดโจทย์ที่ยังไม่เข้าบท');
  const picker=targetPicker(body,{subject_id:subjectId,chapter_id:state.target.chapter_id,subtopic_id:state.target.subtopic_id});
  const items=node('div');
  let turn=0;
  async function list(before=''){
    const target=picker.read();
    const seq=++turn;
    if(!target.chapter_id){items.textContent='เลือกบทปลายทางเพื่อดูโจทย์';return;}
    if(!before)items.textContent='กำลังโหลด…';
    const data=await api(hubRoute('uncategorized',target,{before}));
    if(seq!==turn)return;
    if(!before)items.replaceChildren();
    for(const item of data.items){
      const row=node('article','','activity-row');
      row.append(node('span',(item.title||item.content)+' · '+modeLabels[item.mode]));
      if(item.can_bind)row.append(button('เพิ่มเข้าบทนี้',async(el)=>{
        el.disabled=true;
        try{await api(hubRoute('bind-question',target),requestOptions('POST',{id:item.id}));row.remove();refreshDashboard().catch(()=>{});
          if(state.target.chapter_id===target.chapter_id && state.tab==='questions')await reload();}
        finally{el.disabled=false;}
      }));
      else row.append(node('small','ผู้ดูแลหรือเจ้าของโจทย์จัดหมวดได้','hint'));
      items.append(row);
    }
    if(!before&&!data.items.length)items.textContent='ไม่มีโจทย์ที่รอจัดเข้าบทสำหรับวิชานี้';
    addNext(items,data.next_before,list);
  }
  body.append(items);
  picker.row.addEventListener('change',()=>list().catch(error=>items.textContent=message(error)));
  return list().catch(error=>items.textContent=message(error));
}

function openPrompt(question){
  const {body}=drawer('Prompt Bridge');
  const subject=question && state.taxonomy.subjects.find(s=>s.chapters.some(chapter=>chapter.id===question.stem_chapter_id));
  const target=targetPicker(body,subject?{subject_id:subject.id,chapter_id:question.stem_chapter_id}:state.target);
  const controls=node('div','','upload-controls');
  const preset=field(controls,'รูปแบบ',dropdown(Object.entries(hubPresets)));
  const count=field(controls,'จำนวนโจทย์',input('number','5'));count.min='1';count.max='20';
  const textbook=field(controls,'ตำราที่จะส่ง',dropdown([['','ไม่ส่งตำรา']]));
  body.append(controls);
  const assets=node('div','','hub-selection');
  const tricks=field(assets,'รวมเทคนิคจากครู',input('checkbox'));
  const errors=field(assets,'รวมข้อผิดพลาดค้าง',input('checkbox'));
  body.append(assets);
  const blocks=node('fieldset','','hub-selection');
  blocks.hidden=true;
  body.append(blocks);
  const prompt=document.createElement('textarea');prompt.readOnly=true;prompt.rows=14;
  field(body,'Live Prompt Preview',prompt);
  const status=node('p','เลือกบทเรียนเพื่อเริ่ม','hint');status.setAttribute('role','status');
  const copy=button('คัดลอก prompt',async()=>{await navigator.clipboard.writeText(prompt.value);status.textContent='คัดลอกแล้ว';},'primary');
  copy.disabled=true;
  body.append(status,copy);
  let delay,revision=0,noteSequence=0;
  const rebuild=()=>{
    clearTimeout(delay);
    const previous=++revision;
    copy.disabled=true;
    delay=setTimeout(async()=>{
      const scope=target.read();
      if(!scope.chapter_id){prompt.value='';status.textContent='เลือกบทเรียนเพื่อเริ่ม';return;}
      try{
        const checked=[...blocks.querySelectorAll('input:checked')].map(input=>Number(input.value));
        const result=await api('/hub/prompt',requestOptions('POST',{...scope,preset:preset.value,count:Number(count.value),
          question_id:question?.id,include_tricks:tricks.checked,include_errors:errors.checked,note_id:textbook.value,blocks:checked}));
        if(previous!==revision)return;
        prompt.value=result.prompt;
        copy.disabled=false;
        status.textContent=result.characters.toLocaleString('th-TH')+' อักขระ · ประมาณ '+result.estimated_tokens.toLocaleString('th-TH')+' tokens · ตรวจข้อความก่อนส่งออก';
      }catch(error){if(previous===revision){prompt.value='';status.textContent=message(error);}}
    },180);
  };
  async function listNotes(){
    const index=++noteSequence;
    textbook.replaceChildren(new Option('ไม่ส่งตำรา',''));
    blocks.replaceChildren();blocks.hidden=true;
    const scope=target.read();
    if(scope.chapter_id){
      const data=await api('/notes?chapter_id='+encodeURIComponent(scope.chapter_id));
      if(index===noteSequence)textbook.append(...data.items.map(note=>new Option(note.title,note.id)));
    }
  }
  textbook.addEventListener('change',async()=>{
    const index=++noteSequence;
    blocks.replaceChildren();blocks.hidden=!textbook.value;
    rebuild();
    if(!textbook.value)return;
    try{
      const {note}=await api('/notes/'+textbook.value);
      if(index!==noteSequence)return;
      blocks.append(node('legend','เลือกบล็อกตำรา'));
      note.blocks.slice(0,20).forEach((block,i)=>field(blocks,block.title||block.kind,input('checkbox',String(i))));
      rebuild();
    }catch(error){status.textContent=message(error);}
  });
  target.subject.addEventListener('change',()=>listNotes().catch(()=>{}));
  target.chapter.addEventListener('change',()=>listNotes().catch(()=>{}));
  body.addEventListener('input',rebuild);
  body.addEventListener('change',rebuild);
  listNotes().catch(()=>{});
  rebuild();
}

function openImport(){
  const {body}=drawer('นำเข้าจาก AI ภายนอก');
  const target=targetPicker(body);
  const source=document.createElement('textarea');
  source.rows=11;source.placeholder='วาง JSON schema_version 1 หรือ Markdown จาก Prompt Bridge';
  field(body,'เอกสารผลลัพธ์',source);
  const file=field(body,'หรือเลือกไฟล์ JSON / Markdown',input('file'));
  file.accept='.json,.md,.txt';
  const results=node('div','','import-results');
  const status=node('p','','hint');status.setAttribute('role','status');
  const actions=node('div','','tools');
  const data=()=>({...target.read(),source:source.value});
  let reviewed='',requestId='';
  const reset=()=>{reviewed='';requestId='';commit.disabled=true;results.replaceChildren();};
  async function run(action,el){
    el.disabled=true;
    try{
      const payload=data(),snapshot=JSON.stringify(payload);
      if(action==='commit' && snapshot!==reviewed)throw new Error('ตรวจตัวอย่างอีกครั้งหลังปรับข้อมูล');
      if(action==='preview')requestId=crypto.randomUUID();
      const result=await api('/hub/import/'+action,requestOptions('POST',{...payload,request_id:requestId}));
      if(JSON.stringify(data())!==snapshot)return;
      results.replaceChildren(...result.rows.map(row=>{
        const item=node('p','แถว '+row.row+' · '+({valid:'ผ่าน',duplicate:'ซ้ำ',invalid:'ต้องแก้'}[row.status]||row.status)+(row.title?' · '+row.title:'')+(row.hint?' · '+row.hint:''));
        item.dataset.state=row.status;return item;
      }));
      if(action==='preview'){
        reviewed=snapshot;
        commit.disabled=result.rows.some(row=>row.status==='invalid')||!result.rows.some(row=>row.status==='valid');
        status.textContent='ตรวจแล้ว '+result.rows.length+' แถว';
      }else{
        status.textContent='บันทึก '+result.ids.length+' รายการ';
        reviewed='';
        if(result.ids.length && result.kind==='notes')results.append(button('เปิดฉบับร่าง',async()=>{await openNote(result.ids[0]);body.closest('dialog').close();}));
        refreshDashboard().catch(()=>{});
      }
    }catch(error){status.textContent=message(error);if(action==='commit')commit.disabled=JSON.stringify(data())!==reviewed;}
    finally{if(action==='preview')el.disabled=false;}
  }
  const commit=button('บันทึกเข้าบท',el=>run('commit',el),'primary');commit.disabled=true;
  actions.append(button('ตรวจตัวอย่าง',el=>run('preview',el)),commit);
  source.addEventListener('input',reset);
  target.row.addEventListener('change',reset);
  file.addEventListener('change',async()=>{
    const selected=file.files[0];if(!selected)return;
    if(selected.size>3500000){status.textContent='ไฟล์ต้องมีขนาดไม่เกิน 3.5 MB';return;}
    source.value=await selected.text();reset();
  });
  body.append(actions,status,results);
}

function openCreate(){
  const {body,dialog}=drawer('สร้างโจทย์ STEM');
  const target=targetPicker(body);
  const form=document.createElement('form');
  const title=field(form,'ชื่อโจทย์',input());
  const mode=field(form,'รูปแบบ',dropdown(Object.entries(modeLabels)));
  const content=field(form,'โจทย์ · รองรับ LaTeX',document.createElement('textarea'));
  const choices=field(form,'ตัวเลือก · หนึ่งตัวเลือกต่อบรรทัด',document.createElement('textarea'));
  const answer=field(form,'เฉลย',input());
  const rubric=field(form,'เกณฑ์ตรวจวิธีทำ',document.createElement('textarea'));
  const explanation=field(form,'คำอธิบายเฉลย',document.createElement('textarea'));
  const file=field(form,'ภาพประกอบ PNG / JPEG / WebP',input('file'));file.accept='image/png,image/jpeg,image/webp';
  const status=node('p','','hint');status.setAttribute('role','status');
  title.required=true;content.required=true;
  const save=node('button','บันทึกโจทย์','primary');save.type='submit';
  function display(){
    choices.parentElement.hidden=mode.value!=='mcq';
    rubric.parentElement.hidden=mode.value!=='freehand';
    rubric.required=mode.value==='freehand';
    choices.required=mode.value==='mcq';
    answer.required=mode.value!=='freehand';
    answer.placeholder=mode.value==='mcq'?'เลขตัวเลือก เช่น 2':'คำตอบ';
  }
  mode.addEventListener('change',display);
  let requestId='',previous='';
  form.addEventListener('submit',async event=>{
    event.preventDefault();save.disabled=true;
    try{
      const q={mode:mode.value,title:title.value,content:content.value,explanation:explanation.value,
        answer:mode.value==='mcq'?Number(answer.value):answer.value};
      if(mode.value==='mcq')q.choices=choices.value.split(/\r?\n/).filter(line=>line.trim());
      if(mode.value==='freehand')q.rubric={version:'v1',criteria:rubric.value};
      if(file.files[0]){
        if(file.files[0].size>1048576)throw new Error('ภาพต้องมีขนาดไม่เกิน 1 MB');
        q.figure_data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file.files[0]);});
      }
      const scope=target.read();
      const fingerprint=JSON.stringify({scope,q});
      if(fingerprint!==previous){requestId=crypto.randomUUID();previous=fingerprint;}
      const result=await api('/hub/questions',requestOptions('POST',{...scope,question:q,request_id:requestId}));
      if(!result.ids.length){status.textContent=result.rows[0]?.hint||'โจทย์ซ้ำ';return;}
      dialog.close();
      state.tab='questions';
      choose({subject_id:scope.subject_id,chapter_id:scope.chapter_id,subtopic_id:scope.subtopic_id},{question_id:result.ids[0]});
      refreshDashboard().catch(()=>{});
    }catch(error){status.textContent=message(error);}
    finally{save.disabled=false;}
  });
  form.append(save,status);
  body.append(form);
  display();
}

function openSandbox(){
  const {body,dialog}=drawer('กระดานวาด Sandbox');
  const toolbar=node('div','','canvas-tools');
  const holder=node('div','','sandbox-board');
  const background=dropdown([['','กระดาษเปล่า'],['triangle','สามเหลี่ยมสำหรับลากเส้น']]);
  const pattern=dropdown([['blank','พื้นเปล่า'],['grid','ตาราง'],['dot','จุด']]);
  const ink=dropdown([['#163a55','น้ำเงิน'],['#d81e35','แดง'],['#167c52','เขียว'],['#713baf','ม่วง']]);
  const width=dropdown([[2,'2 px'],[4,'4 px'],[8,'8 px'],[12,'12 px']],'4');
  for(const [label,control] of [['พื้นหลัง',background],['ลายกระดาษ',pattern],['สีปากกา',ink],['ความหนา',width]]){control.setAttribute('aria-label',label);toolbar.append(control);}
  const sample='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 640"><path d="M200 470 L760 470 L430 150 Z" fill="none" stroke="#879ca0" stroke-width="4"/></svg>');
  let active,tool='pen';
  function create(){
    const board=document.createElement('canvas');board.setAttribute('aria-label','กระดานวาด Sandbox');
    holder.replaceChildren(board);
    active=StemCanvas.create(board,background.value==='triangle'?sample:'');
    configure();
  }
  function configure(){Object.assign(active.settings,{tool,width:Number(width.value),color:ink.value,paper:pattern.value});active.refresh();}
  for(const [key,label] of [['pen','ปากกา'],['line','เส้นตรง'],['arrow','ลูกศร'],['eraser','ยางลบ']]){
    const control=button(label,el=>{tool=key;toolbar.querySelectorAll('[data-sandbox-tool]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn===el)));configure();});
    control.dataset.sandboxTool=key;control.setAttribute('aria-pressed',String(tool===key));toolbar.append(control);
  }
  toolbar.append(button('ย้อนกลับ',()=>active.undo()),button('ทำซ้ำ',()=>active.redo()),button('ล้างเส้น',()=>active.clear()),
    button('ดาวน์โหลด PNG',async()=>{
      const link=document.createElement('a'),url=URL.createObjectURL(await active.png());link.href=url;link.download='3pstem-sandbox.png';link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
    }));
  background.addEventListener('change',()=>{
    if(active.hasInk()&&!window.confirm('เปลี่ยนพื้นหลังและเริ่มกระดานใหม่หรือไม่')){background.value=holder.dataset.background||'';return;}
    holder.dataset.background=background.value;create();
  });
  for(const control of [pattern,ink,width])control.addEventListener('change',configure);
  body.append(toolbar,holder);
  create();
}

for(const [id,action] of [['hub-create',openCreate],['hub-import',openImport],['hub-prompt',()=>openPrompt()],['hub-sandbox',openSandbox]]){
  $(id).addEventListener('click',()=>{if(id==='hub-sandbox'||state.taxonomy)action();});
}
