(function(host){
  const declarative=['jsxgraph_v2','cytoscape_pathway','mol3d_asset','anatomy_glb'];
  function items(source){
    try{
      const p=JSON.parse(source);
      if(p.schema_version!==2)return [];
      if(Array.isArray(p.items))return p.items;
      return [p.items||p.item||p];
    }catch{return [];}
  }
  function gate(rows){
    const states=new Map(rows.map(row=>[row.row, row.status!=='valid'?'invalid':declarative.includes(row.lab?.renderer)?'pending':'verified']));
    return {states, update(row,state){if(states.has(row))states.set(row,state);},
      get allowed(){return states.size>0&&[...states.values()].every(state=>state==='verified');}};
  }
  function repair(item,lab,error){
    return 'Repair this Schema v2 lab and return the complete solution_bundle JSON. Preserve the question, localization and solution steps.\n'+
      'question_id: '+String(item?.question_id||'unknown')+'\nrenderer: '+lab.renderer+'\nRuntime error: '+error.code+' '+error.message+
      '\nFailing spec:\n'+JSON.stringify(lab.spec,null,2);
  }
  function el(tag,parent,text,cls){
    const node=document.createElement(tag);
    if(text!==undefined)node.textContent=text;
    if(cls)node.className=cls;
    parent?.append(node);return node;
  }
  function button(parent,text,action){
    const b=el('button',parent,text,'chip-btn');b.type='button';b.onclick=action;return b;
  }
  function glossary(parent,localization){
    if(!localization?.glossary?.length)return;
    const details=el('details',parent,undefined,'bundle-glossary');
    el('summary',details,'ศัพท์โอลิมปิก');
    const list=el('div',details,undefined,'tools');
    for(const term of localization.glossary){
      const chip=el('span',list,term.en+' · '+term.th,'pill-tag');
      if(term.note)chip.title=term.note;
    }
  }
  function localization(parent,q,bundle,paint){
    const loc=bundle.localization;
    if(!loc?.thai_statement)return;
    let thai=true;
    const bar=el('div',parent,undefined,'tools');
    const toggle=button(bar,'ดูต้นฉบับ (Original)',()=>{thai=!thai;toggle.textContent=thai?'ดูต้นฉบับ (Original)':'แปลไทย (Thai)';update();});
    function update(){paint(thai?loc.thai_statement:q.content,thai&&loc.choices_th?.length?loc.choices_th:q.choices);}
    glossary(bar,loc);update();
  }
  function safeObsidianUri(value){
    if(typeof value!=='string')return null;
    try{
      const url=new URL(value);
      if(url.protocol==='obsidian:'&&url.hostname==='open'&&!url.port&&!url.username&&!url.password&&
        (url.pathname===''||url.pathname==='/')&&url.searchParams.get('vault')&&url.searchParams.get('file'))return url.href;
    }catch{}
    return null;
  }
  function mountExportButton(container,bundle,{exportProblem,message}={}){
    if(!bundle?.revealed||!bundle.has_bundle||typeof exportProblem!=='function'||!Number.isSafeInteger(Number(bundle.question_id))||Number(bundle.question_id)<1)return null;
    const bar=el('div',container,undefined,'bundle-export tools');
    const heading=el('strong',bar,'เฉลยทีละขั้น');
    const status=el('span',bar,'','hint bundle-export-status');
    status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    const link=el('a',bar,'เปิดใน Obsidian','chip-btn');
    link.hidden=true;
    let busy=false,succeeded=false;
    const trigger=button(bar,'ส่งออก Vault โจทย์',async()=>{
      if(busy)return;
      busy=true;trigger.disabled=true;trigger.textContent='กำลังส่งออก…';status.textContent='กำลังบันทึก Markdown';status.dataset.state='loading';status.title='';link.hidden=true;
      try{
        const result=await exportProblem(Number(bundle.question_id));
        if(!result?.ok||typeof result.rel_path!=='string')throw new Error('PROBLEM_EXPORT_FAILED');
        status.textContent='ส่งออกแล้ว: '+(result.vault_rel_path||result.rel_path);
        status.title=result.rel_path;
        if(result.bundle_version!=null)status.textContent+=' · v'+result.bundle_version;
        status.dataset.state='success';
        const uri=safeObsidianUri(result.obsidian_uri);
        if(uri){link.href=uri;link.hidden=false;}
        succeeded=true;
      }catch(error){
        status.textContent='ส่งออกไม่สำเร็จ · '+(message?message(error):error.message||'ลองอีกครั้ง');
        status.dataset.state='error';link.hidden=true;
      }finally{
        busy=false;trigger.disabled=false;trigger.textContent=succeeded?'ส่งออก Vault โจทย์อีกครั้ง':'ส่งออก Vault โจทย์';
      }
    });
    // Place the primary action immediately after its heading.
    bar.replaceChildren(heading,trigger,status,link);
    if(host.StemProblemsSync)button(bar,'ตั้งค่าซิงก์ Obsidian (iCloud 2-Way)',()=>host.StemProblemsSync.open());
    return {trigger,status,link};
  }
  function renderSteps(container,bundle,{render,activate,reset,exportProblem,message}){

    container.replaceChildren();
    mountExportButton(container,bundle,{exportProblem,message});
    const bar=el('div',container,undefined,'bundle-vault');
    for(const note of bundle.vault_grounding||[]){
      const link=el('a',bar,note.note_title+(note.timestamp?' ['+note.timestamp+']':''),'pill-tag');
      link.href='https://net-link.tpwork.site/api/knowledge/note-content?'+new URLSearchParams({topic_id:note.topic_id});
      link.target='_blank';link.rel='noopener noreferrer';link.title=note.relevance||note.file_path||'';
    }
    const steps=[...(bundle.solution_steps||[])].sort((a,b)=>a.order-b.order);
    if(!steps.length)return;
    const toolbar=el('div',container,undefined,'tools');
    let current=0, showAll=false;
    const prev=button(toolbar,'← ขั้นก่อน',()=>select(current-1));
    const next=button(toolbar,'ขั้นถัดไป →',()=>select(current+1));
    const all=button(toolbar,'แสดงทั้งหมด',()=>{showAll=!showAll;paint();});
    const list=el('div',container,undefined,'bundle-steps');
    const cards=steps.map((step,index)=>{
      const card=el('section',list,undefined,'bundle-step');
      const heading=button(card,step.order+'. '+step.title,()=>select(index));
      const body=el('div',card);
      body.innerHTML=render(step.explanation_md);
      if(step.key_formula)el('div',body).innerHTML=render(step.key_formula);
      if(step.exam_trap)el('div',body,undefined,'callout is-warning').innerHTML=render(step.exam_trap);
      const refs=el('div',body,undefined,'tools');
      for(const id of step.vault_refs||[]){
        const note=bundle.vault_grounding?.find(n=>n.topic_id===id);
        el('span',refs,note?.note_title||id,'pill-tag is-subtle');
      }
      return {heading,body,card};
    });
    function paint(){
      cards.forEach(({heading,body,card},i)=>{body.hidden=!showAll&&i!==current;heading.setAttribute('aria-pressed',String(i===current));card.classList.toggle('is-active',i===current);});
      prev.disabled=current===0;next.disabled=current===steps.length-1;all.textContent=showAll?'แสดงทีละขั้น':'แสดงทั้งหมด';
    }
    function select(index){
      current=Math.max(0,Math.min(steps.length-1,index));paint();
      // Replay up to the selected step so moving backward also restores state.
      activate?.(steps.slice(0,current+1));
    }
    button(toolbar,'รีเซ็ต Lab',()=>{reset?.();});
    if(bundle.final_answer_th)el('div',container,undefined,'callout').innerHTML=render('**คำตอบ:** '+bundle.final_answer_th);
    paint();
    return {select};
  }
  const api={items,gate,repair,glossary,localization,renderSteps,declarative,mountExportButton,safeObsidianUri};
  host.StemBundle=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:window);
