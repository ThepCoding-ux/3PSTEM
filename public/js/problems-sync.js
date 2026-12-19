(function(host){
  const files=['manifest.json','main.js','styles.css'];
  function el(tag,parent,text,cls){
    const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;parent?.append(n);return n;
  }
  function action(parent,label,fn){
    const b=el('button',parent,label,'chip-btn');b.type='button';b.onclick=fn;return b;
  }
  async function api(route,method='GET',body){
    const res=await fetch('/bff/problems-sync/'+route,{method,credentials:'same-origin',cache:'no-store',...(body===undefined?{}:{headers:{'content-type':'application/json'},body:JSON.stringify(body)})});
    const data=await res.json();
    if(!res.ok||!data.ok)throw Error(data.error||data.code||'HTTP '+res.status);
    return data;
  }
  async function copy(text){await navigator.clipboard.writeText(text);}
  function open(){
    if(document.getElementById('problems-sync-dialog'))return;
    const dialog=el('dialog',document.body,undefined,'hub-dialog problems-sync-dialog');
    dialog.id='problems-sync-dialog';dialog.setAttribute('aria-label','ตั้งค่าซิงก์ Obsidian (iCloud 2-Way)');
    const heading=el('div',dialog,undefined,'dialog-title');
    el('h2',heading,'ซิงก์ Obsidian · iCloud 2-Way');action(heading,'ปิด',()=>dialog.close());
    const body=el('div',dialog,undefined,'problems-sync-setup');
    const status=el('p',body,'กำลังตรวจสอบ…','hint');status.setAttribute('role','status');
    const metrics=el('div',body,undefined,'tools');
    const vaultLabel=el('label',body,'ชื่อ Problems Vault');
    const name=el('input',vaultLabel);name.value='3PProblems';name.maxLength=64;
    const settings=el('div',body,undefined,'tools');
    const deviceList=el('ul',body,undefined,'problems-sync-devices');
    const tokenSection=el('section',body);
    el('h3',tokenSection,'ติดตั้งปลั๊กอินบน Mac');
    el('p',tokenSection,'สร้าง Vault ชื่อเดียวกันใน iCloud Drive ก่อนติดตั้ง จากนั้นเปิดใช้งาน Community Plugin ใน Obsidian บนแต่ละเครื่อง','hint');
    let token='',command='',busy=false,hasToken=false;
    const tokenInput=el('input',tokenSection);tokenInput.type='password';tokenInput.readOnly=true;tokenInput.hidden=true;
    tokenInput.setAttribute('aria-label','Sync Token ใหม่');
    const tools=el('div',tokenSection,undefined,'tools');
    const links=el('div',tokenSection,undefined,'tools');
    const copyToken=action(tools,'คัดลอก Sync Token',()=>run(async()=>{await copy(token);status.textContent='คัดลอก Token แล้ว';}));
    const copyCmd=action(tools,'คัดลอกคำสั่งติดตั้งบน Mac (1 บรรทัด)',()=>run(async()=>{await copy(command);status.textContent='คัดลอกคำสั่งติดตั้งแล้ว';}));
    const downloads=files.map(file=>action(links,file,()=>run(async()=>{
      const response=await fetch('/api/problems-sync/plugin/'+file,{headers:{'X-Problems-Sync-Token':token},credentials:'omit',cache:'no-store'});
      if(!response.ok)throw Error('Download HTTP '+response.status);
      const url=URL.createObjectURL(await response.blob());
      try{const a=el('a',document.body);a.href=url;a.download=file;a.click();a.remove();}finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
    })));
    function updateActions(){copyToken.disabled=copyCmd.disabled=!token||busy;for(const d of downloads)d.disabled=!token||busy;tokenInput.hidden=!token;tokenInput.value=token;}
    async function run(fn){
      if(busy)return;busy=true;updateActions();save.disabled=rotate.disabled=refresh.disabled=true;
      try{await fn();}catch(e){status.textContent='ไม่สำเร็จ: '+e.message;}
      finally{busy=false;updateActions();save.disabled=rotate.disabled=refresh.disabled=false;}
    }
    async function load(){
      const data=await api('config');hasToken=data.has_token;name.value=data.vault_name;
      metrics.replaceChildren();el('span',metrics,data.mirror_file_count+' ไฟล์','pill-tag');el('span',metrics,'Revision #'+data.revision,'pill-tag');
      el('span',metrics,data.has_token?'Token พร้อมใช้งาน':'ยังไม่มี Token','pill-tag');
      deviceList.replaceChildren();
      for(const device of data.devices||[])el('li',deviceList,device.device_name+' · '+device.platform+' · '+device.last_seen_at);
      if(!data.devices?.length)el('li',deviceList,'ยังไม่มีอุปกรณ์ที่เชื่อมต่อ');
      status.textContent='Notes Vault: '+data.main_vault_name;
    }
    const save=action(settings,'บันทึกชื่อ Vault',()=>run(async()=>{
      await api('config','PATCH',{vault_name:name.value.trim()});
      token=command='';await load();status.textContent='บันทึกแล้ว · สร้าง Token ใหม่หากต้องการคำสั่งติดตั้ง';
    }));
    const refresh=action(settings,'รีเฟรชสถานะ',()=>run(load));
    const rotate=action(tools,'สร้าง Sync Token ใหม่',()=>run(async()=>{
      if(hasToken&&!host.confirm('Token เดิมจะใช้ไม่ได้ทันทีบนทุกอุปกรณ์ ต้องติดตั้งหรือกรอก Token ใหม่ ยืนยันหรือไม่?'))return;
      const result=await api('token/rotate','POST',{});token=result.token;command=result.install_command;await load();
      status.textContent='สร้าง Token แล้ว · คัดลอกก่อนปิดหน้าต่าง (แสดงเพียงครั้งเดียว)';
    }));
    el('p',tokenSection,'คำสั่งติดตั้งมี Token ส่วนตัว อย่าแชร์คำสั่งหรือประวัติ Terminal กับผู้อื่น','hint');
    updateActions();dialog.addEventListener('close',()=>{token=command='';tokenInput.value='';dialog.remove();},{once:true});
    dialog.showModal();run(load);
  }
  host.StemProblemsSync={open};
  document.getElementById('problems-sync-settings')?.addEventListener('click',open);
})(window);
