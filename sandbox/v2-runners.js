(function (host) {
  'use strict';
  const renderers = ['jsxgraph_v2', 'cytoscape_pathway', 'mol3d_asset', 'anatomy_glb'];
  const theme = () => document.documentElement.dataset.theme === 'cream'
    ? { bg:'#f8f5ee', ink:'#24323b', accent:'#087e83', grid:'#9ca3af' }
    : { bg:'#0b0d14', ink:'#eef0f5', accent:'#2dd4bf', grid:'#495363' };
  function element(tag, parent, label) {
    const node = document.createElement(tag);
    if (label !== undefined) node.textContent = label;
    parent.append(node);
    return node;
  }
  function button(parent, label, fn) {
    const b = element('button', parent, label);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }
  function stage(root) {
    const box = element('div', root);
    box.style.cssText = 'position:relative;width:100%;height:365px;min-height:260px;overflow:hidden;';
    return box;
  }
  function controls(root) {
    const bar = element('div',root);
    bar.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin:8px 0;';
    return bar;
  }
  function compile(expr, sliders = []) {
    // Accept Math-prefixed functions without permitting arbitrary property access.
    const plain = String(expr).replace(/\bMath\.(sin|cos|tan|asin|acos|atan|exp|log|sqrt|abs|pow|PI|E)\b/g,'$1');
    const allowed = sliders.filter(id => /^[a-zA-Z][a-zA-Z0-9_]{0,31}$/.test(id) &&
      !['window','document','fetch','eval','Function','constructor','prototype','globalThis','Math'].includes(id));
    if (!host.StemMathEval) throw new Error('Math evaluator unavailable');
    return host.StemMathEval.compile(plain, allowed);
  }
  function checkRefs(action, ids) {
    for (const key of ['show','hide','highlight']) {
      for (const id of action[key] || []) if (!ids.has(id)) throw new Error('Unknown lab object: ' + id);
    }
  }
  function geometry(root, spec) {
    if (!host.JXG?.JSXGraph) throw new Error('JSXGraph library unavailable');
    const canvas = stage(root);
    canvas.id = 'geometry-board';
    const colors = theme();
    const board = host.JXG.JSXGraph.initBoard(canvas.id, { boundingbox:spec.boundingbox,
      axis:true, grid:true, defaultAxes:{ x:{strokeColor:colors.ink}, y:{strokeColor:colors.ink} },
      showCopyright:false, showNavigation:false, gridColor:colors.grid });
    const entries = new Map();
    const initial = new Map();
    const sliders = spec.objects.filter(obj=>obj.type==='slider').map(obj=>obj.id);
    const params = () => Object.fromEntries(sliders.map(id => [id, entries.get(id)?.Value?.() ?? 0]));
    try {
      for (const obj of spec.objects) {
        if (entries.has(obj.id)) throw new Error('Duplicate object: ' + obj.id);
        const style = obj.style || {};
        const attrs = { name:style.name || '', strokeColor:style.color || colors.accent, fillColor:style.color || colors.accent,
          strokeWidth:style.strokeWidth || 2, dash:style.dash || 0, fillOpacity:style.fillOpacity ?? 0.15,
          display:'internal',parse:false,label:{display:'internal',parse:false}, fixed:style.fixed ?? false, visible:!obj.initial_hidden && style.visible !== false };
        const parents = (obj.parents || []).map(parent => {
          if (typeof parent !== 'string') return parent;
          if (!entries.has(parent)) throw new Error('Unknown parent: ' + parent);
          return entries.get(parent);
        });
        let type = obj.type;
        if (type === 'ray') { type = 'line'; attrs.straightFirst = false; }
        if (type === 'text') { parents.push(style.name || obj.id); attrs.display = 'internal'; attrs.parse = false; }
        if (['curve','functiongraph'].includes(type)) {
          const fn = compile(obj.expr, sliders);
          const y = value => fn({...params(),x:value,t:value});
          if (type === 'curve') parents.unshift(t=>t,y);
          else parents.unshift(y);
          if (!Number.isFinite(y(0)) && !Number.isFinite(y(1)) && !Number.isFinite(y(-1))) {
            // Domain-limited expressions can still be valid elsewhere on the board.
            const mid = (spec.boundingbox[0] + spec.boundingbox[2]) / 2;
            if (!Number.isFinite(y(mid))) throw new Error('Expression produced no finite sample in the viewport: ' + obj.id);
          }
        }
        const item = board.create(type,parents,attrs);
        entries.set(obj.id,item);
        initial.set(obj.id,{attrs, value:item.Value?.(), position:obj.type==='point' || obj.type==='glider' ? [item.X?.(),item.Y?.()] : null});
      }
    } catch (error) {
      host.JXG.JSXGraph.freeBoard(board);
      throw error;
    }
    const bar = controls(root);
    const syncControls = [];
    try { for (const control of spec.controls || []) {
      const item = entries.get(control.object_id);
      if (!item) throw new Error('Unknown control: ' + control.object_id);
      const label = element('label',bar,control.label || control.object_id);
      const input = element('input',label);
      if (control.type==='slider') {
        if (typeof item.setValue !== 'function') throw new Error('Control target is not a slider: ' + control.object_id);
        const descriptor = spec.objects.find(obj=>obj.id===control.object_id);
        const range = descriptor.parents?.[2] || [-10,0,10];
        input.type='range'; input.min=range[0]; input.max=range[2]; input.step='any';
        input.value=item.Value();
        input.oninput=()=>{ item.setValue(Number(input.value)); board.update(); };
        const sync=()=>{input.value=item.Value();}; syncControls.push(sync); board.on?.('update',sync);
      } else {
        input.type='checkbox'; input.checked=initial.get(control.object_id).attrs.visible;
        input.onchange=()=>{item.setAttribute({visible:input.checked});board.update();};
        syncControls.push(()=>{input.checked=Boolean(item.visProp?.visible);});
      }
    }
    } catch(error){host.JXG.JSXGraph.freeBoard(board);throw error;}
    function step(action) {
      checkRefs(action,entries);
      for (const [id,item] of entries) {
        const attrs=initial.get(id).attrs;
        item.setAttribute({strokeColor:attrs.strokeColor,strokeWidth:attrs.strokeWidth});
      }
      for (const id of action.show||[]) entries.get(id).setAttribute({visible:true});
      for (const id of action.hide||[]) entries.get(id).setAttribute({visible:false});
      for (const id of action.highlight||[]) entries.get(id).setAttribute({strokeColor:theme().accent,strokeWidth:5});
      for (const [id,value] of Object.entries(action.set_params||{})) {
        if (!sliders.includes(id) || !Number.isFinite(value)) throw new Error('Unknown or invalid slider: '+id);
        entries.get(id).setValue(value);
      }
      board.update(); syncControls.forEach(sync=>sync());
    }
    const observer = new ResizeObserver(()=>{if(canvas.clientWidth && canvas.clientHeight) board.resizeContainer?.(canvas.clientWidth,canvas.clientHeight);});
    observer.observe(canvas);
    return { count:entries.size, step, reset(){
      for (const [id,item] of entries) {
        const snapshot=initial.get(id); item.setAttribute(snapshot.attrs);
        if (Number.isFinite(snapshot.value)) item.setValue?.(snapshot.value);
        if (snapshot.position?.every(Number.isFinite)) item.moveTo?.(snapshot.position);
      }
      board.update(); syncControls.forEach(sync=>sync());
    }, theme(){ const palette=theme(); for(const axis of Object.values(board.defaultAxes||{})) axis.setAttribute?.({strokeColor:palette.ink});board.update(); },
    dispose(){observer.disconnect();host.JXG.JSXGraph.freeBoard(board);} };
  }

  function pathway(root,spec) {
    if (typeof host.cytoscape !== 'function') throw new Error('Cytoscape library unavailable');
    const canvas=stage(root);
    const bar=controls(root), metrics=element('p',root), inspector=element('p',root);
    const all=new Map([...spec.nodes,...spec.edges,...(spec.scenarios||[])].map(item=>[item.id,item]));
    const scenarios=new Map((spec.scenarios||[]).map(item=>[item.id,item]));
    const groups={substrate:'#38bdf8',enzyme:'#a78bfa',product:'#4ade80',organelle:'#f59e0b',hormone:'#f472b6',vertex:'#94a3b8',state:'#22d3ee'};
    const stylesheet=()=>[
      {selector:'node',style:{label:'data(label)',color:theme().ink,'background-color':'data(color)','text-wrap':'wrap','text-max-width':100,'font-size':12,'text-valign':'bottom','text-margin-y':5}},
      {selector:'edge',style:{label:'data(label)',color:theme().ink,width:2,'line-color':theme().grid,'target-arrow-color':theme().grid,'target-arrow-shape':'triangle','curve-style':'bezier','font-size':10}},
      {selector:'edge[kind = "inhibit"]',style:{'target-arrow-shape':'tee','line-color':'#ef4444'}},
      {selector:'edge[kind = "undirected"]',style:{'target-arrow-shape':'none'}},
      {selector:'edge[kind = "transport"]',style:{'line-style':'dashed'}},
      {selector:'.active',style:{'border-width':4,'border-color':'#22c55e'}},
      {selector:'.inhibited',style:{opacity:0.45,'border-width':4,'border-color':'#ef4444'}},
      {selector:'.accumulated',style:{'border-width':5,'border-color':'#f59e0b'}},
      {selector:'.depleted',style:{opacity:0.35}},
      {selector:'.disabled',style:{'line-style':'dashed',opacity:0.2}},
      {selector:'node.highlighted',style:{'border-width':5,'border-color':theme().accent}},
      {selector:'edge.highlighted',style:{'line-color':theme().accent,width:5}},
      {selector:'.hidden',style:{display:'none'}}
    ];
    const cy=host.cytoscape({container:canvas,elements:[
      ...spec.nodes.map(n=>({data:{id:n.id,label:n.label,color:groups[n.group]||groups.vertex},position:n.position,classes:n.initial_state||'normal'})),
      ...spec.edges.map(e=>({data:{id:e.id,source:e.source,target:e.target,label:e.label||'',kind:e.kind||'reaction'}}))
    ],style:stylesheet(),layout:{name:spec.layout==='dagre'?'breadthfirst':spec.layout,directed:true,padding:30}});
    const get=id=>cy.getElementById(id);
    const stateClasses='normal active inhibited accumulated depleted';
    function reset(){
      cy.elements().removeClass(stateClasses+' disabled highlighted hidden');
      for(const n of spec.nodes)get(n.id).addClass(n.initial_state||'normal');
      metrics.textContent='สถานะปกติ'; inspector.textContent='';
    }
    function scenario(id) {
      const s=scenarios.get(id); if(!s)throw new Error('Unknown scenario: '+id);
      reset();
      for(const e of s.disable_edges||[])get(e).addClass('disabled');
      for(const n of s.inhibit_nodes||[])get(n).removeClass(stateClasses).addClass('inhibited');
      for(const [n,state] of Object.entries(s.node_states||{}))get(n).removeClass(stateClasses).addClass(state);
      metrics.textContent=[s.description,...Object.entries(s.summary_metrics||{}).map(([k,v])=>k+': '+v)].join(' · ');
    }
    button(bar,'สถานะปกติ',reset);
    for(const s of scenarios.values())button(bar,s.label,()=>scenario(s.id));
    cy.on('tap','node',event=>{const n=all.get(event.target.id());inspector.textContent=[n.label,n.compartment,n.note,...Object.entries(n.metrics||{}).map(([k,v])=>k+': '+v)].filter(Boolean).join(' · ');});
    const observer=new ResizeObserver(()=>cy.resize()); observer.observe(canvas);
    return {count:all.size,reset,step(action){
      checkRefs(action,all);
      if(action.set_params?.scenario!==undefined){const id=action.set_params.scenario;if(id===null||id==='')reset();else scenario(id);}
      cy.elements().removeClass('highlighted');
      for(const id of action.show||[]) {if(scenarios.has(id))scenario(id);else get(id).removeClass('hidden');}
      for(const id of action.hide||[]) {if(scenarios.has(id))reset();else get(id).addClass('hidden');}
      for(const id of action.highlight||[]) {if(scenarios.has(id))scenario(id);else get(id).addClass('highlighted');}
    },theme(){cy.style(stylesheet());},dispose(){observer.disconnect();cy.destroy();}};
  }

  async function molecule(root,spec,assetData) {
    if (!host.$3Dmol?.createViewer) throw new Error('3Dmol library unavailable');
    if (!assetData?.payload || !['pdb','mmcif','sdf'].includes(assetData.format)) throw new Error('Missing cached molecule data');
    const canvas=stage(root);
    const viewer=host.$3Dmol.createViewer(canvas,{backgroundColor:theme().bg});
    const model=viewer.addModel(assetData.payload,assetData.format==='mmcif'?'cif':assetData.format);
    if (model?.selectedAtoms && !model.selectedAtoms({}).length) {viewer.clear();throw new Error('Scientific asset contains no atoms');}
    const all=new Map([...spec.styles,...(spec.annotations||[])].map(rule=>[rule.id,rule]));
    const visible=new Set(); const labels=new Map();
    let spin=false, override='', highlighted=[], disposed=false, revision=0;
    const bar=controls(root);
    let baselineView;
    function camera(duration){if(baselineView)viewer.setView?.(baselineView.slice());if(Number.isFinite(duration))viewer.zoomTo({},duration);else viewer.zoomTo();viewer.render();baselineView ||= viewer.getView?.()?.slice();}
    function preset(name){
      const view=viewer.getView?.();
      if(!view || !viewer.setView)return;
      const q=Math.SQRT1_2, quaternions={front:[0,0,0,1],back:[0,1,0,0],left:[0,q,0,q],right:[0,-q,0,q],top:[q,0,0,q],
        iso:[0.2391176,0.3696438,0.0990458,0.8923991]};
      if(Object.hasOwn(quaternions,name))viewer.setView([...view.slice(0,4),...quaternions[name]]);
    }
    function dispose(){disposed=true;revision++;viewer.spin(false);viewer.clear();viewer.removeAllModels?.();viewer.removeAllSurfaces?.();
      for(const surface of canvas.querySelectorAll('canvas')){try{surface.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();}catch{}}
      canvas.replaceChildren();}
    async function draw(){
      const current=++revision;
      viewer.removeAllLabels();labels.clear();viewer.removeAllSurfaces();viewer.setStyle({},{});
      for(const rule of spec.styles){
        if(!visible.has(rule.id))continue;
        const rep=override||rule.representation;
        const style={color:rule.color||theme().accent,opacity:rule.opacity??1};
        if(highlighted.includes(rule.id)){style.color='#f59e0b';}
        if(rep==='surface') await viewer.addSurface(host.$3Dmol.SurfaceType.VDW,style,rule.selection||{});
        else viewer.addStyle(rule.selection||{},{[rep]:style});
        if(disposed||current!==revision)return;
      }
      for(const rule of spec.annotations||[])if(visible.has(rule.id)){
        const label=viewer.addLabel(rule.label,{backgroundColor:theme().bg,fontColor:theme().ink,showBackground:true},rule.selection);
        labels.set(rule.id,label);
      }
      viewer.render();
    }
    async function reset(){visible.clear();for(const rule of all.values())if(!rule.initial_hidden)visible.add(rule.id);
      highlighted=[];override='';spin=false;viewer.spin(false);await draw();if(!disposed)camera();}
    function guarded(fn){return ()=>Promise.resolve().then(fn).catch(error=>host.dispatchEvent(new CustomEvent('3pstem:v2-runtime-error',{detail:error}))); }
    button(bar,'รีเซ็ตกล้อง',camera);
    button(bar,'หมุน / หยุด',()=>{spin=!spin;viewer.spin(spin);});
    const select=element('select',bar);
    for(const rep of ['','cartoon','stick','sphere','line','surface']){const opt=element('option',select,rep||'ตามแบบจำลอง');opt.value=rep;}
    select.onchange=guarded(()=>{override=select.value;return draw();});
    for(const rule of spec.annotations||[])button(bar,rule.label,guarded(()=>{if(visible.has(rule.id))visible.delete(rule.id);else visible.add(rule.id);return draw();}));
    try { await reset(); } catch(error){dispose();throw error;}
    const observer=new ResizeObserver(()=>{viewer.resize();viewer.render();});observer.observe(canvas);
    return {count:all.size,reset,async step(action){
      checkRefs(action,all);
      for(const id of action.show||[])visible.add(id);
      for(const id of action.hide||[])visible.delete(id);
      highlighted=action.highlight||[];await draw();
      if(disposed)return;
      const target=all.get(highlighted[0]);if(target)viewer.zoomTo(target.selection||{},450);
      if(action.camera?.reset)camera();
      const cam=action.camera||{}, duration=cam.duration_ms??450;
      if(cam.zoomTo==='reset')camera(cam.duration_ms);
      else if(cam.zoomTo==='all')viewer.zoomTo({},duration);
      else if(cam.zoomTo && typeof cam.zoomTo==='object')viewer.zoomTo(cam.zoomTo,duration);
      if(cam.preset)preset(cam.preset);
      viewer.render();
    },theme(){viewer.setBackgroundColor(theme().bg);return draw();},dispose(){observer.disconnect();dispose();}};
  }

  // All GLB resources must be in the binary container. In particular, never fetch
  // a .gltf sidecar, decoder, texture URL, or remote buffer from inside the iframe.
  function embeddedGLB(buffer) {
    const view=new DataView(buffer);
    if(view.byteLength<20||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==view.byteLength)
      throw new Error('Invalid GLB header');
    const length=view.getUint32(12,true);
    if(view.getUint32(16,true)!==0x4e4f534a||length>view.byteLength-20)throw new Error('Invalid GLB JSON chunk');
    const json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,length)));
    if((json.buffers||[]).some(b=>b.uri!==undefined)||(json.images||[]).some(i=>i.uri!==undefined))
      throw new Error('GLB must embed all buffers and textures (no external or data URI resources)');
    if((json.extensionsRequired||[]).some(e=>['KHR_draco_mesh_compression','EXT_meshopt_compression','KHR_texture_basisu'].includes(e)))
      throw new Error('Install an uncompressed GLB without external decoder requirements');
    return json;
  }

  async function anatomy(root,spec,assetData) {
    if(assetData?.installed!==true&&assetData?.installed!==false)throw new Error('Missing anatomy asset status');
    const parts=new Map(spec.parts.map(p=>[p.id,p]));
    const pins=new Map((spec.pins||[]).map(p=>[p.id,p]));
    const all=new Map([...parts,...pins]);
    const visible=new Set(), highlighted=new Set(), rows=new Map();
    const fallback=assetData.installed===false;
    let disposed=false, cutaway=0, sceneState=null;
    element('h3',root,spec.title);
    const banner=element('p',root,fallback?'แบบแผนภาพ · ยังไม่มีโมเดล GLB: '+assetData.expected_filename+' — ติดตั้งใน /opt/3pmock/data/anatomy_glb/':'หมุน ซูม และเลือกส่วนประกอบของโมเดล');
    banner.style.cssText='font-size:12px;color:var(--secondary);';
    if(fallback&&assetData.install_hint)banner.title=assetData.install_hint;
    const box=stage(root);
    if(fallback)box.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));align-items:start;gap:8px;padding:12px;border:1px solid var(--border);border-radius:10px;';
    box.setAttribute('aria-label',fallback?'Schematic anatomy parts (not to scale)':'Interactive anatomy model');
    const toolbar=controls(root);
    const inspector=element('p',root,'เลือกส่วนประกอบเพื่อสำรวจ');
    inspector.setAttribute('aria-live','polite');
    const defaultCamera=spec.default_camera||{azimuth:25,elevation:15,distance:3.2,target:[0,0,0]};
    function describe(id){
      const item=all.get(id);
      inspector.textContent=pins.has(id)?item.label+' · '+item.description:item.label_th;
    }
    function sync(){
      for(const [id,row] of rows){
        const shown=visible.has(id), active=highlighted.has(id);
        row.setAttribute('aria-pressed',String(shown));
        row.style.opacity=shown?'1':'.45';
        row.style.outline=active?'2px solid var(--accent)':'none';
        row.textContent=(shown?'แสดง · ':'ซ่อน · ')+(parts.has(id)?all.get(id).label_th:all.get(id).label);
      }
      sceneState?.sync();
    }
    function toggle(id){
      if(visible.has(id))visible.delete(id);else visible.add(id);
      highlighted.clear();highlighted.add(id);describe(id);sync();
    }
    for(const [id,item] of all){
      const row=button(fallback?box:toolbar,parts.has(id)?item.label_th:item.label,()=>toggle(id));
      rows.set(id,row);
      if(fallback)row.style.cssText='text-align:left;padding:10px;border-left:4px solid '+(item.color||'var(--accent)')+';';
    }
    const cut=element('input',toolbar);
    cut.type='range';cut.min='0';cut.max='1';cut.step='.05';cut.value='0';cut.setAttribute('aria-label','Cutaway');
    const cutLabel=element('span',toolbar,'Cutaway: 0%');
    function changeCut(value){cutaway=value===true?.5:value===false?0:value;cut.value=String(cutaway);cutLabel.textContent='Cutaway: '+Math.round(cutaway*100)+'%'+(fallback?' (ต้องใช้ GLB)':'');sceneState?.sync();}
    cut.oninput=()=>changeCut(Number(cut.value));
    if(fallback) {cut.disabled=true;cutLabel.textContent='Cutaway ต้องใช้โมเดล GLB';}
    function reset(){
      visible.clear();highlighted.clear();
      for(const [id,item] of all)if(!item.initial_hidden)visible.add(id);
      inspector.textContent='เลือกส่วนประกอบเพื่อสำรวจ';
      changeCut(0);if(fallback)cutLabel.textContent='Cutaway ต้องใช้โมเดล GLB';
      sceneState?.camera(defaultCamera);sync();
    }
    button(toolbar,'รีเซ็ตกล้อง',()=>sceneState?.camera(defaultCamera)).disabled=fallback;
    function step(action){
      checkRefs(action,all);
      for(const id of action.show||[])visible.add(id);
      for(const id of action.hide||[])visible.delete(id);
      highlighted.clear();
      for(const id of action.highlight||[]){highlighted.add(id);describe(id);}
      if(action.set_params?.cutaway!==undefined)changeCut(action.set_params.cutaway);
      if(action.camera?.focus_part){if(!parts.has(action.camera.focus_part))throw new Error('Unknown anatomy part: '+action.camera.focus_part);describe(action.camera.focus_part);}
      if(action.camera)sceneState?.camera(action.camera);
      sync();
    }
    if(!fallback){
      const libs=host.StemAnatomyThree;
      if(!libs)throw new Error('Three.js anatomy libraries unavailable');
      embeddedGLB(assetData.buffer);
      const {THREE,GLTFLoader,OrbitControls}=libs;
      const manager=new THREE.LoadingManager();
      manager.setURLModifier(url=>{if(!url.startsWith('blob:')&&!url.startsWith('data:'))throw new Error('External GLB resource blocked');return url;});
      const loader=new GLTFLoader(manager);
      // ImageBitmapLoader uses fetch(blob:), forbidden by connect-src none. Use
      // the DOM image loader instead; img-src already allows embedded blobs.
      loader.register(parser=>{parser.textureLoader=new THREE.TextureLoader(manager);return {name:'stem_embedded_texture_loader'};});
      const gltf=await new Promise((resolve,reject)=>loader.parse(assetData.buffer,'',resolve,reject));
      const model=gltf.scene;
      const geometries=new Set(), materials=new Set(), textures=new Set();
      let renderer, orbit, observer, animation;
      function collectMaterial(m){if(!m)return;materials.add(m);for(const value of Object.values(m))if(value?.isTexture)textures.add(value);}
      function cleanup(){
        if(animation!==undefined)host.cancelAnimationFrame(animation);
        observer?.disconnect();orbit?.dispose();
        for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();
        renderer?.dispose();renderer?.forceContextLoss?.();box.replaceChildren();
      }
      try{
        // Include unused GLTF scenes in disposal as well.
        for(const scene of gltf.scenes||[model])scene.traverse(obj=>{if(obj.isMesh){geometries.add(obj.geometry);for(const m of [].concat(obj.material||[]))collectMaterial(m);}});
        const bounds=new THREE.Box3().setFromObject(model);
        const center=bounds.getCenter(new THREE.Vector3()), size=bounds.getSize(new THREE.Vector3());
        const extent=Math.max(size.x,size.y,size.z);
        if(!Number.isFinite(extent)||extent<=0)throw new Error('GLB contains no visible geometry');
        const scene=new THREE.Scene();
        const normalized=new THREE.Group();normalized.add(model);normalized.scale.setScalar(2/extent);normalized.position.copy(center).multiplyScalar(-2/extent);scene.add(normalized);
        scene.updateMatrixWorld(true);
        const cam=new THREE.PerspectiveCamera(45,1,.01,100);
        renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});
        renderer.setPixelRatio(Math.min(host.devicePixelRatio||1,2));renderer.localClippingEnabled=true;
        renderer.setClearColor(theme().bg);
        renderer.domElement.style.cssText='display:block;width:100%;height:100%;';
        box.append(renderer.domElement);
        orbit=new OrbitControls(cam,renderer.domElement);
        orbit.enableDamping=true;orbit.minDistance=.1;orbit.maxDistance=50;
        scene.add(new THREE.HemisphereLight(0xffffff,0x778899,2));
        const light=new THREE.DirectionalLight(0xffffff,2);light.position.set(2,3,4);scene.add(light);
        const meshParts=new Map(), snapshots=new Map(), partMeshes=new Map([...parts.keys()].map(id=>[id,[]]));
        model.traverse(mesh=>{
          if(!mesh.isMesh)return;
          const names=[];for(let obj=mesh;obj&&obj!==normalized;obj=obj.parent)if(obj.name)names.push(obj.name.toLowerCase());
          const matches=[...parts].filter(([,p])=>p.mesh_names.some(n=>names.some(actual=>actual.includes(n.toLowerCase())))).map(([id])=>id);
          meshParts.set(mesh,matches);for(const id of matches)partMeshes.get(id).push(mesh);
          const original=[].concat(mesh.material||[]), clones=original.map(m=>{const c=m.clone();collectMaterial(c);return c;});
          mesh.material=Array.isArray(mesh.material)?clones:clones[0];
          snapshots.set(mesh,{visible:mesh.visible,materials:original.map(m=>({color:m.color?.clone(),opacity:m.opacity,transparent:m.transparent,depthWrite:m.depthWrite,emissive:m.emissive?.clone()}))});
        });
        const unmatched=[...partMeshes].filter(([,meshes])=>!meshes.length).map(([id])=>parts.get(id).label_th);
        if(unmatched.length){const warning=element('p',root,'ไม่พบชื่อ Mesh: '+unmatched.join(', ')+' · ยังเลือกคำอธิบายได้');warning.style.color='var(--secondary)';}
        const pinLabels=new Map();
        for(const [id,pin] of pins){
          const label=button(box,pin.label,()=>{highlighted.clear();highlighted.add(id);describe(id);sync();});
          label.style.cssText='position:absolute;transform:translate(-50%,-50%);font-size:11px;z-index:1;max-width:150px;';
          pinLabels.set(id,label);
        }
        const plane=new THREE.Plane(new THREE.Vector3(-1,0,0),1);
        function syncModel(){
          plane.constant=1-2*cutaway;
          for(const [mesh,ids] of meshParts){
            const saved=snapshots.get(mesh);
            const shown=ids.filter(id=>visible.has(id)), active=shown.find(id=>highlighted.has(id));
            const rule=parts.get(active||shown[0]);
            mesh.visible=saved.visible&&(!ids.length||shown.length>0);
            [].concat(mesh.material||[]).forEach((material,i)=>{
              const original=saved.materials[i];
              if(material.color&&original.color){material.color.copy(original.color);if(active)material.color.set(0xf59e0b);else if(rule?.color)material.color.set(rule.color);}
              if(material.emissive&&original.emissive){material.emissive.copy(original.emissive);if(active)material.emissive.set(0x442800);}
              material.opacity=rule?.opacity??original.opacity;material.transparent=original.transparent||material.opacity<1;
              material.depthWrite=material.opacity<1?false:original.depthWrite;
              material.clippingPlanes=cutaway>0?[plane]:[];material.needsUpdate=true;
            });
          }
        }
        let cameraState={...defaultCamera};
        function setCamera(action){
          cameraState={...cameraState,...action};
          if(action.focus_part){
            const matching=partMeshes.get(action.focus_part)||[];
            if(matching.length){
              const bounds=new THREE.Box3();for(const mesh of matching)bounds.expandByObject(mesh);
              cameraState.target=bounds.getCenter(new THREE.Vector3()).toArray();
              if(action.distance===undefined)cameraState.distance=Math.max(.4,bounds.getSize(new THREE.Vector3()).length()*1.8);
            }
          }
          const az=cameraState.azimuth*Math.PI/180,el=cameraState.elevation*Math.PI/180,d=cameraState.distance;
          orbit.target.fromArray(cameraState.target);
          cam.position.copy(orbit.target).add(new THREE.Vector3(d*Math.cos(el)*Math.sin(az),d*Math.sin(el),d*Math.cos(el)*Math.cos(az)));
          orbit.update();
        }
        function resize(){const w=box.clientWidth||1,h=box.clientHeight||365;cam.aspect=w/h;cam.updateProjectionMatrix();renderer.setSize(w,h,false);}
        observer=new ResizeObserver(resize);observer.observe(box);resize();
        function draw(){
          if(disposed)return;
          orbit.update();renderer.render(scene,cam);
          for(const [id,pin] of pins){
            const pos=new THREE.Vector3(...pin.position).project(cam),label=pinLabels.get(id);
            const shown=visible.has(id)&&(!pin.part_id||visible.has(pin.part_id))&&pos.z>=-1&&pos.z<=1&&Math.abs(pos.x)<=1&&Math.abs(pos.y)<=1;
            label.hidden=!shown;label.style.left=(pos.x*.5+.5)*100+'%';label.style.top=(-pos.y*.5+.5)*100+'%';
            label.style.outline=highlighted.has(id)?'2px solid var(--accent)':'none';
          }
          animation=host.requestAnimationFrame(draw);
        }
        sceneState={sync:syncModel,camera:setCamera,theme:()=>renderer.setClearColor(theme().bg),dispose:cleanup};
        reset();draw();
      }catch(error){cleanup();throw error;}
    }else reset();
    return {count:all.size,fallback_schematic:fallback,step,reset,theme(){sceneState?.theme();},dispose(){
      if(disposed)return;disposed=true;sceneState?.dispose();root.replaceChildren();
    }};
  }

  async function mount(root,renderer,spec,assetData) {
    if (!renderers.includes(renderer) || !spec || typeof spec!=='object') throw new Error('Unsupported declarative renderer');
    return renderer==='jsxgraph_v2'?geometry(root,spec):renderer==='cytoscape_pathway'?pathway(root,spec):renderer==='anatomy_glb'?anatomy(root,spec,assetData):molecule(root,spec,assetData);
  }
  const api={mount,compile,renderers};
  host.StemV2Runners=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:window);
