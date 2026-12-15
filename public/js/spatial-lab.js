(() => {
  const add = (parent, tag, text, className) => {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    parent.append(el);
    return el;
  };
  const scale = (v, s) => v.map(value => value * s);
  const dot = (u, v) => u.reduce((sum, value, i) => sum + value * v[i], 0);
  const unit = v => scale(v, 1 / (Math.hypot(...v) || 1));
  const origin = [0,0,0];
  const angleCoords = degrees => {
    const rad = degrees * Math.PI / 360;
    return [[Math.sin(rad),-Math.cos(rad),0],[-Math.sin(rad),-Math.cos(rad),0]];
  };
  const molecules = {
    CH4: { formula:'CH₄', centre:'C', atom:'H', shape:'ทรงสี่หน้า', angle:'109.47°', dirs:[[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]], lone:[] },
    NH3: { formula:'NH₃', centre:'N', atom:'H', shape:'พีระมิดฐานสามเหลี่ยม', angle:'ประมาณ 107°', dirs:Array.from({length:3},(_,i)=>[.93*Math.cos(i*2*Math.PI/3),-.372,.93*Math.sin(i*2*Math.PI/3)]), lone:[[0,1,0]], polar:true },
    H2O: { formula:'H₂O', centre:'O', atom:'H', shape:'รูปงอ', angle:'ประมาณ 104.5°', dirs:angleCoords(104.5), lone:[[0,.8,.6],[0,.8,-.6]], polar:true },
    CO2: { formula:'CO₂', centre:'C', atom:'O', shape:'เส้นตรง', angle:'180°', dirs:[[-1,0,0],[1,0,0]], lone:[] },
    SF6: { formula:'SF₆', centre:'S', atom:'F', shape:'ทรงแปดหน้า', angle:'90° และ 180°', dirs:[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]], lone:[] }
  };
  const atomColors = { H:'#e8eef7', C:'#526480', O:'#fb757e', F:'#90df96', S:'#ffc46b', N:'#78a4ff' };
  const organelles = [
    ['นิวเคลียส','เก็บ DNA และควบคุมการแสดงออกของยีน',[.55,.55,.45],.53,'#c68ef4'],
    ['ไมโทคอนเดรีย','สร้าง ATP จากการหายใจระดับเซลล์',[-1,-.65,.66],.36,'#f39157',[1.42,.65,.7]],
    ['กอลจิแอพพาราตัส','ปรับแต่งและคัดแยกโปรตีนกับลิพิดก่อนส่งต่อ',[1.23,-.65,.35],.36,'#f6cc72',[1.2,.44,1]],
    ['เอนโดพลาสมิกเรติคูลัม','สร้างโปรตีนหรือไขมันตามชนิดของร่างแห',[-.55,.88,.4],.42,'#71c7f1',[1.48,.42,1]],
    ['แวคิวโอลกลาง','กักเก็บน้ำและช่วยรักษาแรงดันเต่งของเซลล์พืช',[.1,-.05,-.4],.86,'#43b6dd',[1.1,1.22,.7],true],
    ['คลอโรพลาสต์','สังเคราะห์ด้วยแสงและสร้างน้ำตาล',[-1.38,.35,.25],.34,'#9dd66a',[1.25,.62,.9],true]
  ];

  function mount(target, spec = {}) {
    const wrap = document.createElement('section');
    wrap.className = 'spatial-lab';
    target.replaceChildren(wrap);
    const stage = add(wrap, 'div', '', 'spatial-stage');
    const hint = add(stage, 'span', 'กำลังเตรียมมุมมอง 3 มิติ…', 'spatial-overlay');
    hint.setAttribute('role','status');
    const controls = add(wrap, 'div', '', 'spatial-controls');
    const text = add(controls, 'p', '', 'spatial-reading');
    const form = add(controls, 'div', '', 'spatial-form');
    text.setAttribute('aria-live','polite');
    const controller = new AbortController();
    const listen = (el, event, fn) => el.addEventListener(event, fn, {signal:controller.signal});
    let dead = false, paused = false, frame = 0, observer, renderer, orbit, camera, root, scene, fallback;
    const mode = ['vectors','molecules','cells'].includes(spec.scene) ? spec.scene : 'vectors';
    let a = [...(spec.a || [2,2,1])], b = [...(spec.b || [1,0,3])];
    let molecule = molecules[spec.molecule] ? spec.molecule : 'CH4', lone = true;
    let cell = spec.cell === 'animal' ? 'animal' : 'plant', selected = 0;
    let activeDescription;
    function select(label, options, value, change) {
      const field = add(form, 'label', label);
      const control = add(field, 'select');
      options.forEach(([name, caption]) => control.add(new Option(caption, name)));
      control.value = value;
      listen(control, 'change', () => change(control.value));
      return control;
    }
    function vectorInputs(v, name) {
      const field = add(form,'fieldset');
      add(field,'legend',name);
      v.forEach((value,i) => {
        const label=add(field,'label','xyz'[i]);
        const slider=add(label,'input');
        slider.type='range'; slider.min='-5'; slider.max='5'; slider.step='.25'; slider.value=value;
        const output=add(label,'output',String(value));
        listen(slider,'input',()=>{v[i]=Number(slider.value);output.value=slider.value;refresh();});
      });
    }
    let partControl;
    const parts = () => organelles.map((part,i)=>[part,i]).filter(([part])=>!part[6] || cell==='plant');
    if (mode === 'vectors') {
      vectorInputs(a,'เวกเตอร์ A');
      vectorInputs(b,'เวกเตอร์ B');
    } else if (mode === 'molecules') {
      select('โมเลกุล',Object.entries(molecules).map(([id,item])=>[id,item.formula]),molecule,value=>{molecule=value;refresh();});
      const field=add(form,'label');
      const check=add(field,'input');
      check.type='checkbox';check.checked=lone;
      add(field,'span','แสดงคู่โดดเดี่ยวรอบอะตอมกลาง');
      listen(check,'change',()=>{lone=check.checked;refresh();});
    } else {
      select('ชนิดเซลล์',[['plant','เซลล์พืช'],['animal','เซลล์สัตว์']],cell,value=>{
        cell=value; selected=0; fillParts(); refresh();
      });
      partControl=select('ออร์แกเนลล์',[],String(selected),value=>{selected=Number(value);refresh();});
      fillParts();
    }
    function fillParts() {
      partControl.replaceChildren(...parts().map(([part,i])=>new Option(part[0],i)));
      partControl.value=String(selected);
    }
    const reset=add(controls,'button','ตั้งมุมมองใหม่','btn-quiet');
    reset.type='button';
    listen(reset,'click',()=>{orbit?.reset();requestDraw();});

    function describe() {
      const marks=[], lines=[], arrows=[];
      if (mode==='vectors') {
        const aa=dot(a,a), bb=dot(b,b), ab=dot(a,b);
        const projection=bb ? scale(b,ab/bb) : origin;
        const angle=aa && bb ? Math.acos(Math.min(1,Math.max(-1,ab/Math.sqrt(aa*bb))))*180/Math.PI : null;
        text.textContent='A · B = '+ab.toFixed(2)+'   |   มุม '+(angle==null?'ไม่กำหนด':angle.toFixed(1)+'°')+
          '   |   เส้นฉาย A บน B '+(bb?'('+projection.map(x=>x.toFixed(2)).join(', ')+')':'ไม่กำหนด');
        arrows.push([origin,a,'#83a2ff'],[origin,b,'#60e6dc'],[origin,projection,'#ffc675']);
        if (bb) lines.push([a,projection,'#ffc675']);
        return { marks,lines,arrows,plane:[a,b] };
      }
      if (mode==='molecules') {
        const model=molecules[molecule];
        const [centre,atom]=[model.centre,model.atom];
        text.textContent=model.formula+' · '+model.shape+' · มุมพันธะ '+model.angle+' · '+(model.polar?'โมเลกุลมีขั้ว':'โมเลกุลไม่มีขั้ว')+' · คู่โดดเดี่ยวที่อะตอมกลาง '+model.lone.length+' คู่';
        marks.push([origin,.47,atomColors[centre],centre]);
        for(const v of model.dirs){
          const pos=scale(unit(v),1.65);
          lines.push([origin,pos,'#b1bdcf']);
          marks.push([pos,.28,atomColors[atom],atom]);
        }
        if(lone) for(const v of model.lone) marks.push([scale(unit(v),.98),.23,'#c28aff','']);
        if(model.polar) arrows.push([[0,-2.25,0],[0,-.82,0],'#ffd16d']);
        return {marks,lines,arrows};
      }
      const part=organelles[selected];
      text.textContent=part[0]+' — '+part[1];
      for(const [[label,,pos,size,color,stretch],i] of parts()) {
        marks.push([pos,size,i===selected?'#fff1b3':color,label,stretch,i]);
      }
      return {marks,lines,arrows,cell};
    }
    function release(group) {
      group?.traverse(item=>{
        item.geometry?.dispose();
        for(const material of [].concat(item.material || [])) material.dispose();
      });
      group?.clear();
    }
    let three;
    function rebuild() {
      if (!root) return;
      const T=three;
      release(root);
      const {marks, lines, arrows, plane, cell:cellType}=activeDescription;
      const vec=v=>new T.Vector3(...v);
      for(const [start,end,color] of lines) {
        if(mode==='molecules'){
          const startV=vec(start), endV=vec(end), direction=endV.clone().sub(startV);
          const bond=new T.Mesh(new T.CylinderGeometry(.065,.065,direction.length(),10),new T.MeshStandardMaterial({color}));
          bond.position.copy(startV.clone().lerp(endV,.5));
          bond.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),direction.normalize());
          root.add(bond);
        }else {
          root.add(new T.Line(new T.BufferGeometry().setFromPoints([vec(start),vec(end)]),new T.LineBasicMaterial({color})));
        }
      }
      for (const [start,end,color] of arrows) {
        const direction=vec(end).sub(vec(start)), length=direction.length();
        if(length) root.add(new T.ArrowHelper(direction.normalize(),vec(start),length,color,Math.min(.30,length*.3),.15));
      }
      // ArrowHelper shares its geometries globally. Give this mount its own copies.
      for(const child of root.children) if(child.isArrowHelper || child.type==='ArrowHelper') child.traverse(item=>{
        if(item.geometry) item.geometry=item.geometry.clone();
      });
      for(const [pos,size,color,label,stretch,id] of marks){
        const mesh=new T.Mesh(new T.SphereGeometry(size,24,16),new T.MeshStandardMaterial({color,roughness:.48}));
        mesh.position.set(...pos);
        if(stretch) mesh.scale.set(...stretch);
        mesh.userData.part=id; mesh.name=label;
        root.add(mesh);
      }
      if(plane){
        const [u,v]=plane.map(vec);
        if(u.clone().cross(v).length()>.001){
          u.normalize().multiplyScalar(3.5);v.normalize().multiplyScalar(3.5);
          const corners=[u.clone().add(v),u.clone().sub(v),u.clone().negate().sub(v),v.clone().sub(u)];
          const geometry=new T.BufferGeometry().setFromPoints(corners);
          geometry.setIndex([0,1,2,0,2,3]);
          root.add(new T.Mesh(geometry,new T.MeshBasicMaterial({color:'#5683dd',opacity:.17,transparent:true,depthWrite:false,side:T.DoubleSide})));
        }
        root.add(new T.AxesHelper(5));
        const grid=new T.GridHelper(10,10,0x647c92,0x34475d);grid.position.y=-.01;root.add(grid);
      }
      if(cellType){
        const shell=cellType==='plant'
          ? new T.BoxGeometry(3.65,2.95,1.5)
          : new T.SphereGeometry(1,36,24,0,Math.PI*2,0,Math.PI/2);
        const membrane=new T.Mesh(shell,new T.MeshStandardMaterial({
          color:cellType==='plant'?'#58c49b':'#69b4e5',opacity:.28,transparent:true,side:T.DoubleSide,depthWrite:false
        }));
        if(cellType==='plant'){membrane.position.z=-.74;}
        else {membrane.rotation.x=-Math.PI/2; membrane.scale.set(1.85,1.55,1.45);}
        root.add(membrane);
      }
    }
    function drawFallback() {
      if(!fallback)return;
      const ctx=fallback.getContext('2d');
      if(!ctx)return;
      const width=fallback.width=640, height=fallback.height=360;
      const factor=mode==='vectors'?27:62;
      const pt=([x,y,z])=>[width/2+(x-z*.45)*factor,height/2-(y+z*.33)*factor];
      const markLine=([start,end,color])=>{
        ctx.strokeStyle=color;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(...pt(start));ctx.lineTo(...pt(end));ctx.stroke();
      };
      if(mode==='cells'){
        ctx.strokeStyle='#6db5a4';ctx.lineWidth=5;ctx.beginPath();
        if(cell==='plant')ctx.roundRect(170,65,300,230,24);else ctx.ellipse(320,180,150,103,0,0,Math.PI*2);
        ctx.stroke();
      }
      if(activeDescription.plane) for(const v of [[5,0,0],[0,5,0],[0,0,5]]) markLine([scale(v,-1),v,'#587186']);
      [...activeDescription.lines,...activeDescription.arrows].forEach(markLine);
      for(const [p,size,color,label] of activeDescription.marks){
        const [x,y]=pt(p);
        ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,size*factor,0,Math.PI*2);ctx.fill();
        if(label && mode==='molecules'){
          ctx.font='bold 17px system-ui';ctx.textAlign='center';ctx.fillStyle='#152136';ctx.fillText(label,x,y+6);
        }
      }
    }
    function requestDraw(){
      if(dead||paused||frame||!renderer)return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        if(!dead&&!paused)renderer?.render(scene,camera);
      });
    }
    function refresh(){
      activeDescription=describe();
      rebuild(); drawFallback(); requestDraw();
    }
    function useFallback(){
      if(dead||fallback)return;
      observer?.disconnect();
      if(frame){cancelAnimationFrame(frame);frame=0;}
      release(root);root=null;
      orbit?.dispose();orbit=null;
      renderer?.dispose();renderer?.forceContextLoss();renderer=null;
      reset.hidden=true;
      stage.querySelector('canvas')?.remove();
      hint.textContent='มุมมอง 2D · ยังปรับค่าและเลือกส่วนประกอบได้';
      fallback=add(stage,'canvas');
      fallback.setAttribute('aria-label','ภาพฉายในสองมิติ');
      drawFallback();
    }
    refresh();
    Promise.all([import('/assets/three/three.module.min.js'),import('/assets/orbit-controls.js')]).then(([T,{OrbitControls}])=>{
      if(dead)return;
      three=T;
      const gl=add(stage,'canvas');
      const context=gl.getContext('webgl2',{antialias:true,alpha:true});
      if(!context){useFallback();return;}
      renderer=new T.WebGLRenderer({canvas:gl,context,antialias:true,alpha:true});
      renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
      scene=new T.Scene();
      root=new T.Group();scene.add(root);
      scene.add(new T.HemisphereLight(0xe8f5ff,0x557091,2.5));
      const light=new T.DirectionalLight(0xfff2d7,2.4);light.position.set(2,5,5);scene.add(light);
      camera=new T.PerspectiveCamera(43,1,.1,120);camera.position.set(...(mode==='vectors'?[9,7,10]:[4,3,6]));
      orbit=new OrbitControls(camera,gl);
      orbit.minDistance=3;orbit.maxDistance=26;orbit.addEventListener('change',requestDraw);
      const resize=()=>{
        const width=stage.clientWidth,height=stage.clientHeight;
        if(!width||!height||!renderer)return;
        renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();requestDraw();
      };
      observer=new ResizeObserver(resize);observer.observe(stage);
      let start=[0,0];
      listen(gl,'pointerdown',event=>{start=[event.clientX,event.clientY];});
      listen(gl,'pointerup',event=>{
        if(mode!=='cells'||Math.hypot(start[0]-event.clientX,start[1]-event.clientY)>5)return;
        const rect=gl.getBoundingClientRect();
        const ray=new T.Raycaster();
        ray.setFromCamera(new T.Vector2(2*(event.clientX-rect.x)/rect.width-1,1-2*(event.clientY-rect.y)/rect.height),camera);
        const hit=ray.intersectObjects(root.children).find(item=>item.object.userData.part!==undefined);
        if(hit){selected=hit.object.userData.part;partControl.value=String(selected);refresh();}
      });
      listen(gl,'webglcontextlost',event=>{event.preventDefault();useFallback();});
      hint.textContent='ลากเพื่อหมุน · ใช้ล้อเมาส์หรือจีบเพื่อซูม';
      rebuild();resize();
    }).catch(useFallback);
    function dispose(){
      if(dead)return;
      dead=true;controller.abort();
      if(frame)cancelAnimationFrame(frame);
      observer?.disconnect();orbit?.dispose();release(root);
      renderer?.dispose();renderer?.forceContextLoss();
    }
    return {dispose,destroy:dispose,setPaused(value){paused=value;if(!paused)requestDraw();}};
  }
  window.StemSpatialLab={mount};
})();
