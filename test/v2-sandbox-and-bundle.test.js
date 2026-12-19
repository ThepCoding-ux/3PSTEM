const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const vm=require('node:vm');
const {createApp}=require('../server');
require('../public/js/math-eval');
const runners=require('../sandbox/v2-runners');
const bundle=require('../public/js/solution-bundle');

function node(){
  return {children:[],style:{},dataset:{},classList:{add(){},remove(){},toggle(){}},
    append(...children){this.children.push(...children);},replaceChildren(...children){this.children=children;},
    querySelectorAll(){return [];},attrs:{},events:{},setAttribute(k,v){this.attrs[k]=v;},addEventListener(k,fn){this.events[k]=fn;},clientWidth:800,clientHeight:365};
}
function dom(t){
  t.mock.method(globalThis,'setTimeout',setTimeout);
  const before={document:global.document,ResizeObserver:global.ResizeObserver,JXG:global.JXG,cytoscape:global.cytoscape,$3Dmol:global.$3Dmol,StemAnatomyThree:global.StemAnatomyThree,requestAnimationFrame:global.requestAnimationFrame,cancelAnimationFrame:global.cancelAnimationFrame};
  global.document={createElement:node,documentElement:{dataset:{theme:'dark'}}};
  global.ResizeObserver=class {observe(){} disconnect(){}};
  t.after(()=>Object.assign(global,before));
}
test('v2 math evaluator accepts slider parameters but rejects script and property access',()=>{
  assert.equal(runners.compile('Math.sin(PI/2)+gain*x',['gain'])({gain:2,x:3}),7);
  for(const expr of ['window.alert(1)','document','fetch(1)','x.constructor','x=>x','eval(x)','Function(x)','x;1']){
    assert.throws(()=>runners.compile(expr,['window','document','fetch','eval','Function']));
  }
});
test('JSXGraph runner constructs references and resets visibility, highlights and slider value',async t=>{
  dom(t); const created=[];let freed=0;
  const board={create(type,parents,attrs){
    let value=type==='slider'?parents[2][1]:undefined;
    const item={type,parents,attrs:{...attrs},setAttribute(p){Object.assign(this.attrs,p);},Value:()=>value,setValue:v=>value=v};
    created.push(item);return item;
  },update(){}};
  global.JXG={JSXGraph:{initBoard:()=>board,freeBoard:()=>freed++}};
  const runner=await runners.mount(node(),'jsxgraph_v2',{boundingbox:[-5,5,5,-5],objects:[
    {id:'A',type:'point',parents:[0,0]},{id:'B',type:'point',parents:[1,1]},
    {id:'AB',type:'segment',parents:['A','B'],initial_hidden:true},
    {id:'k',type:'slider',parents:[[0,0],[1,0],[0,1,5]]},{id:'f',type:'functiongraph',expr:'k*x'}
  ]});
  assert.equal(runner.count,5);assert.equal(created[2].parents[0],created[0]);
  assert.equal(created[4].parents[0](2),2);
  runner.step({show:['AB'],highlight:['AB'],set_params:{k:3}});
  assert.equal(created[2].attrs.visible,true);assert.equal(created[2].attrs.strokeWidth,5);
  assert.equal(created[4].parents[0](2),6);
  assert.throws(()=>runner.step({hide:['missing']}),/Unknown/);
  runner.reset();assert.equal(created[2].attrs.visible,false);assert.equal(created[4].parents[0](2),2);
  runner.dispose();assert.equal(freed,1);
});
test('JSXGraph runtime rejects unresolved parent and disposes partial board',async t=>{
  dom(t);let freed=0;
  global.JXG={JSXGraph:{initBoard:()=>({create(){return {};}}),freeBoard:()=>freed++}};
  await assert.rejects(runners.mount(node(),'jsxgraph_v2',{boundingbox:[0,4,4,0],objects:[{id:'AB',type:'segment',parents:['missing']}]}),/Unknown parent/);
  assert.equal(freed,1);
});
test('Cytoscape scenarios apply disabled edges and node state, reset and destroy',async t=>{
  dom(t);const map=new Map();let destroyed=false;
  function collection(classes=new Set()){return {classes,addClass(s){s.split(' ').forEach(v=>classes.add(v));return this;},removeClass(s){s.split(' ').forEach(v=>classes.delete(v));return this;}};}
  global.cytoscape=opts=>{
    opts.elements.forEach(e=>map.set(e.data.id,collection(new Set([e.classes||'']))));
    assert.equal(opts.layout.name,'breadthfirst');
    return {getElementById:id=>map.get(id),elements:()=>({removeClass:s=>map.forEach(v=>v.removeClass(s))}),on(){},resize(){},style(){},destroy(){destroyed=true;}};
  };
  const runner=await runners.mount(node(),'cytoscape_pathway',{layout:'dagre',nodes:[{id:'A',label:'A'},{id:'B',label:'B'}],edges:[{id:'E',source:'A',target:'B'}],scenarios:[{id:'S',label:'Scenario',description:'state',disable_edges:['E'],node_states:{B:'depleted'}}]});
  runner.step({set_params:{scenario:'S'},highlight:['A']});
  assert.ok(map.get('E').classes.has('disabled'));assert.ok(map.get('B').classes.has('depleted'));assert.ok(map.get('A').classes.has('highlighted'));
  runner.step({set_params:{scenario:null}});assert.ok(!map.get('E').classes.has('disabled'));assert.ok(map.get('B').classes.has('normal'));
  runner.step({show:['S']});assert.ok(map.get('E').classes.has('disabled'));
  runner.step({set_params:{scenario:''}});assert.ok(!map.get('E').classes.has('disabled'));
  runner.reset();assert.ok(!map.get('E').classes.has('disabled'));assert.ok(map.get('B').classes.has('normal'));
  runner.dispose();assert.equal(destroyed,true);
});
test('3Dmol consumes supplied asset, supports styles and step visibility without network',async t=>{
  dom(t);let added, styles=[], labels=[], zooms=0, cleared=false;
  const zoomArgs=[],views=[];
  const viewer={getView:()=>[0,0,0,0,0,0,0,1],setView:v=>views.push(v),addModel:(...args)=>{added=args;return {selectedAtoms:()=>[{}]};},spin(){},clear(){cleared=true;},removeAllLabels(){labels=[];},removeAllSurfaces(){},setStyle(){styles=[];},addStyle:(...args)=>styles.push(args),addLabel:(...args)=>labels.push(args),render(){},zoomTo(...args){zooms++;zoomArgs.push(args);},resize(){}};
  global.$3Dmol={createViewer:()=>viewer};
  const spec={styles:[{id:'A',representation:'cartoon'},{id:'B',representation:'stick',selection:{chain:'B'},initial_hidden:true}],annotations:[{id:'N',label:'Site',selection:{chain:'B'},initial_hidden:true}]};
  const runner=await runners.mount(node(),'mol3d_asset',spec,{format:'pdb',payload:'TEST PDB'});
  assert.deepEqual(added,['TEST PDB','pdb']);assert.equal(styles.length,1);
  await runner.step({show:['B','N'],highlight:['B']});
  assert.equal(styles.length,2);assert.equal(labels.length,1);assert.ok(zooms>=2);
  await runner.step({camera:{zoomTo:{chain:'B'},duration_ms:120,preset:'iso'}});
  assert.deepEqual(zoomArgs.at(-1),[{chain:'B'},120]);assert.notDeepEqual(views.at(-1).slice(4),[0,0,0,1]);
  await runner.step({camera:{zoomTo:'all',duration_ms:0}});assert.deepEqual(zoomArgs.at(-1),[{},0]);
  await runner.step({camera:{zoomTo:'reset'}});assert.deepEqual(zoomArgs.at(-1),[]);
  await runner.reset();assert.equal(styles.length,1);assert.equal(labels.length,0);
  runner.dispose();assert.ok(cleared);
  await assert.rejects(runners.mount(node(),'mol3d_asset',spec),/Missing cached molecule/);
});
test('two-stage gate blocks pending, invalid, runtime errors; permits legacy fallback',()=>{
  const rows=[{row:1,status:'valid',lab:{renderer:'jsxgraph_v2'}},{row:2,status:'valid',lab:{renderer:'interactive_html'}}];
  const gate=bundle.gate(rows);assert.equal(gate.allowed,false);
  gate.update(1,'verified');assert.equal(gate.allowed,true);
  gate.update(1,'runtime_error');assert.equal(gate.allowed,false);
  assert.equal(bundle.gate([{row:1,status:'invalid'}]).allowed,false);
  assert.equal(bundle.gate([]).allowed,false);
});
test('repair prompt identifies authored question renderer and failing spec; shorthand source normalized',()=>{
  const item={question_id:45,lab:{renderer:'mol3d_asset',spec:{title:'M'}}};
  assert.deepEqual(bundle.items(JSON.stringify({schema_version:2,...item}))[0].question_id,45);
  const prompt=bundle.repair(item,item.lab,{code:'BAD_ASSET',message:'missing'});
  for(const substring of ['45','mol3d_asset','BAD_ASSET','missing','"title": "M"'])assert.ok(prompt.includes(substring));
});
async function server(t, app){
  const srv=http.createServer(app);
  await new Promise((ok,no)=>{srv.once('error',no);srv.listen(0,'127.0.0.1',ok);});
  t.after(()=>new Promise(ok=>{srv.closeAllConnections();srv.close(ok);}));
  return 'http://127.0.0.1:'+srv.address().port;
}
test('BFF authenticates and preserves bundle/reveal/asset method and query; denies unknown methods',async t=>{
  const calls=[];
  const url=await server(t,createApp({env:{CENTRAL_PORTAL_URL:'https://portal.test',MOCK_API_INTERNAL_URL:'http://mock.test:3090'},fetchImpl:async(address,init={})=>{
    const u=new URL(address);const auth=new Headers(init.headers).get('authorization');
    if(u.hostname==='portal.test')return Response.json({authenticated:auth==='Bearer test',id:1,username:'student',role:'user'});
    calls.push([init.method,u.pathname+u.search,auth]);return Response.json({ok:true});
  }}));
  const headers={authorization:'Bearer test','content-type':'application/json'};
  for(const [method,path] of [['GET','/questions/31/bundle'],['POST','/questions/31/reveal'],['GET','/sci-assets?source=pdb&id=4HHB']]){
    const r=await fetch(url+'/bff'+path,{method,headers});assert.equal(r.status,200);
    assert.deepEqual(calls.at(-1),[method,'/api/v1/stem'+path,'Bearer test']);
  }
  assert.equal((await fetch(url+'/bff/questions/31/bundle')).status,401);
  assert.equal((await fetch(url+'/bff/sci-assets',{method:'POST',headers})).status,403);
});
test('actual installed libraries served with isolation headers; sandbox has no connect permission',async t=>{
  const url=await server(t,createApp());
  for(const path of ['/sandbox-libs/cytoscape/cytoscape.min.js','/sandbox-libs/3dmol/3Dmol-min.js','/sandbox-libs/v2-runners.js','/sandbox-libs/math-eval.js','/sandbox-libs/three/addons/loaders/GLTFLoader.js','/sandbox-libs/three/addons/controls/OrbitControls.js','/sandbox-libs/three/addons/utils/BufferGeometryUtils.js']){
    const r=await fetch(url+path);assert.equal(r.status,200,path);
    assert.equal(r.headers.get('access-control-allow-origin'),'*');assert.ok((await r.text()).length>100);
  }
  const response=await fetch(url+'/widget-sandbox.html');
  assert.match(response.headers.get('content-security-policy'),/connect-src 'none'/);
  const html=await response.text();assert.match(html,/3pstem:sandbox:rendered/);assert.match(html,/"three\/addons\/":"\/sandbox-libs\/three\/addons\/"/);
});
test('bundle step navigator replays steps in order when navigating backwards',()=>{
  const previous=global.document;global.document={createElement:node};
  try{
    const calls=[];const root=node();
    const nav=bundle.renderSteps(root,{solution_steps:[{order:2,title:'B',step_id:'s2',explanation_md:'b'},{order:1,title:'A',step_id:'s1',explanation_md:'a'}]},{
      render:s=>s,activate:steps=>calls.push(steps.map(s=>s.step_id))});
    nav.select(1);nav.select(0);assert.deepEqual(calls,[['s1','s2'],['s1']]);
  }finally{global.document=previous;}
});
test('child sandbox protocol emits rendered only after mount and reports runtime failures with token',async()=>{
  const html=fs.readFileSync(require.resolve('../sandbox/widget-sandbox.html'),'utf8');
  const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
  const events={},sent=[],calls=[],root=node(),errorBox=node();
  root.scrollHeight=root.offsetHeight=400;errorBox.classList.contains=()=>false;
  const parent={postMessage:msg=>sent.push(msg)};
  const win={parent,addEventListener:(name,fn)=>events[name]=fn,StemV2Runners:{
    async mount(_root,renderer,spec){if(spec.broken)throw Error('bad renderer');
      calls.push(renderer);return {count:2,fallback_schematic:renderer==='anatomy_glb',step(a){calls.push(a.show[0]);},reset(){calls.push('reset');},dispose(){calls.push('dispose');}}}
  }};
  const document={getElementById:id=>id==='root'?root:errorBox,documentElement:{dataset:{}},
    createElement:node,head:{appendChild:n=>n.onload?.()}};
  vm.runInNewContext(script,{window:win,document,ResizeObserver:class{observe(){}},requestAnimationFrame:fn=>fn()});
  const send=(type,fields={},source=parent)=>events.message({source,data:{type:'3pstem:sandbox:'+type,token:'T',...fields}});
  const turn=()=>new Promise(resolve=>setImmediate(resolve));
  send('render_v2',{renderer:'jsxgraph_v2',spec:{}},{});await turn();assert.equal(calls.length,0);
  send('render_v2',{renderer:'jsxgraph_v2',spec:{}});await turn();
  assert.ok(sent.some(m=>m.type.endsWith(':rendered')&&m.token==='T'&&m.objectCount===2));
  send('step',{lab_action:{show:['A']},token:'wrong'});send('step',{lab_action:{show:['B']}});send('reset');await turn();
  assert.deepEqual(calls,['jsxgraph_v2','B','reset']);
  send('render_v2',{renderer:'jsxgraph_v2',spec:{broken:true}});await turn();
  assert.ok(sent.some(m=>m.type.endsWith(':error')&&m.token==='T'&&m.message==='bad renderer'));
  assert.ok(calls.includes('dispose'));
  send('render_v2',{renderer:'anatomy_glb',spec:{},assetData:{installed:false}});await turn();
  assert.ok(sent.some(m=>m.type.endsWith(':rendered')&&m.renderer==='anatomy_glb'&&m.fallback_schematic===true));
});
test('parent sandbox obtains molecule over authenticated BFF only, ignores spoofed frames/tokens and queues steps',async()=>{
  const listeners={},sent=[],fetches=[],frameWindow={postMessage:m=>sent.push(m)};
  const document={documentElement:{dataset:{}},body:node(),createTextNode:s=>s,createElement(tag){
    const n=node();n.isConnected=true;if(tag==='iframe')n.contentWindow=frameWindow;return n;
  }};
  const window={addEventListener:(name,fn)=>listeners[name]=fn};
  const context={window,document,crypto:{randomUUID:()=> 'nonce'},AbortController,URLSearchParams,
    setTimeout,clearTimeout,MutationObserver:class{observe(){}disconnect(){}},StemMath:{escape:s=>s},
    fetch:async(url)=>{fetches.push(url);return Response.json({ok:true,asset_key:'pdb:4HHB',format:'pdb',payload:'ATOM'});}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../public/js/sandbox-runner.js'),'utf8'),context);
  const instance=window.StemSandbox.mountV2(node(),'mol3d_asset',{title:'Test',asset:{source:'pdb',id:'4HHB'}});
  const message=(type,fields={},source=frameWindow)=>listeners.message({source,data:{type:'3pstem:sandbox:'+type,token:'nonce',...fields}});
  try{
    await message('ready',{},{});assert.equal(fetches.length,0);
    instance.step('s1',{show:['A']});
    await message('ready');assert.deepEqual(fetches,['/bff/sci-assets?source=pdb&id=4HHB']);
    assert.equal(sent[0].assetData.payload,'ATOM');
    await message('rendered',{token:'wrong',ok:true,renderer:'mol3d_asset',objectCount:1});assert.equal(sent.length,1);
    await message('rendered',{ok:true,renderer:'mol3d_asset',objectCount:1});
    assert.equal((await instance.verified).ok,true);assert.equal(sent[1].step_id,'s1');
    instance.reset();assert.equal(sent[2].type,'3pstem:sandbox:reset');
  }finally{instance.dispose();}
});

const anatomySpec={title:'Heart',organ_id:'human_heart',default_camera:{azimuth:25,elevation:15,distance:3.2,target:[0,0,0]},
  parts:[{id:'lv',mesh_names:['LEFT_VENTRICLE'],label_th:'ห้องล่างซ้าย',color:'#ef4444',opacity:.8},
    {id:'rv',mesh_names:['right_ventricle'],label_th:'ห้องล่างขวา',initial_hidden:true}],
  pins:[{id:'pin',label:'Valve',part_id:'lv',position:[0,0,0],description:'Valve description',initial_hidden:true}]};
function walk(root){return [root,...root.children.flatMap(walk)];}
test('anatomy schematic fallback is valid, exposes asset install hint and synchronizes steps/reset',async t=>{
  dom(t);const root=node();
  const runner=await runners.mount(root,'anatomy_glb',anatomySpec,{installed:false,expected_filename:'human_heart.glb',install_hint:'Install'});
  assert.equal(runner.fallback_schematic,true);assert.equal(runner.count,3);
  const find=text=>walk(root).find(n=>n.textContent?.includes(text));
  assert.ok(find('human_heart.glb'));assert.equal(find('ห้องล่างขวา').attrs['aria-pressed'],'false');
  runner.step({show:['rv','pin'],hide:['lv'],highlight:['pin'],camera:{focus_part:'rv'},set_params:{cutaway:.5}});
  assert.equal(find('ห้องล่างขวา').attrs['aria-pressed'],'true');
  assert.equal(find('ห้องล่างซ้าย').attrs['aria-pressed'],'false');
  assert.equal(find('Valve').style.outline,'2px solid var(--accent)');
  runner.reset();assert.equal(find('ห้องล่างซ้าย').attrs['aria-pressed'],'true');assert.equal(find('ห้องล่างขวา').attrs['aria-pressed'],'false');
  assert.throws(()=>runner.step({show:['unknown']}),/Unknown lab object/);
  runner.dispose();assert.equal(root.children.length,0);
});
function testGLB(external=false){
  const vertex=new Float32Array([0,0,0,1,0,0,0,1,0]);
  const model={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0,1]}],
    nodes:[{name:'Left_Ventricle',mesh:0},{name:'right_ventricle',mesh:0,translation:[2,0,0]}],
    meshes:[{primitives:[{attributes:{POSITION:0},material:0}]}],materials:[{pbrMetallicRoughness:{baseColorFactor:[.5,.5,.5,1]}}],
    buffers:[{byteLength:vertex.byteLength,...(external?{uri:'https://invalid.example/mesh.bin'}:{})}],
    bufferViews:[{buffer:0,byteOffset:0,byteLength:vertex.byteLength}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,1,0]}]};
  const json=Buffer.from(JSON.stringify(model));const padded=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
  const header=Buffer.alloc(20);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(20+padded.length+8+vertex.byteLength,8);header.writeUInt32LE(padded.length,12);header.write('JSON',16);
  const binaryHeader=Buffer.alloc(8);binaryHeader.writeUInt32LE(vertex.byteLength,0);binaryHeader.writeUInt32LE(0x004e4942,4);
  const result=Buffer.concat([header,padded,binaryHeader,Buffer.from(vertex.buffer)]);
  return result.buffer.slice(result.byteOffset,result.byteOffset+result.byteLength);
}
test('anatomy GLB real parser + Three scene with mocked WebGL, matching meshes, style/camera/cutaway and disposal',async t=>{
  dom(t);
  const THREE=await import('three');
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  let scene,camera,disposed=false,orbitDisposed=false,cancelled=false;
  class Renderer{
    constructor(){this.domElement=node();}
    setPixelRatio(){}setClearColor(){}setSize(){}
    render(s,c){scene=s;camera=c;c.updateMatrixWorld();}
    dispose(){disposed=true;}forceContextLoss(){}
  }
  class Orbit{
    constructor(c){this.camera=c;this.target=new THREE.Vector3();}
    update(){this.camera.lookAt(this.target);}
    dispose(){orbitDisposed=true;}
  }
  global.StemAnatomyThree={THREE:{...THREE,WebGLRenderer:Renderer},GLTFLoader,OrbitControls:Orbit};
  global.requestAnimationFrame=()=>42;global.cancelAnimationFrame=id=>{cancelled=id===42;};
  const root=node();
  const runner=await runners.mount(root,'anatomy_glb',anatomySpec,{installed:true,format:'glb',buffer:testGLB()});
  assert.equal(runner.fallback_schematic,false);
  const lv=scene.getObjectByName('Left_Ventricle'),rv=scene.getObjectByName('right_ventricle');
  assert.ok(lv.isMesh);assert.equal(lv.material.opacity,.8);assert.equal(rv.visible,false);
  const before=camera.position.clone();
  runner.step({show:['rv','pin'],highlight:['lv'],camera:{focus_part:'rv'},set_params:{cutaway:.5}});
  assert.equal(rv.visible,true);assert.equal(lv.material.color.getHex(),0xf59e0b);
  assert.equal(lv.material.clippingPlanes.length,1);assert.notDeepEqual(camera.position.toArray(),before.toArray());
  runner.step({hide:['lv']});assert.equal(lv.visible,false);
  runner.reset();assert.equal(lv.visible,true);assert.equal(rv.visible,false);assert.equal(lv.material.clippingPlanes.length,0);
  let geometryDisposed=false,materialDisposed=false;lv.geometry.addEventListener('dispose',()=>geometryDisposed=true);lv.material.addEventListener('dispose',()=>materialDisposed=true);
  runner.dispose();assert.ok(disposed&&orbitDisposed&&cancelled&&geometryDisposed&&materialDisposed);
  await assert.rejects(runners.mount(node(),'anatomy_glb',anatomySpec,{installed:true,buffer:testGLB(true)}),/embed all buffers/);
});
test('BFF anatomy catalog and binary routes preserve auth, exact bytes and missing payload',async t=>{
  const bytes=new Uint8Array(testGLB()),calls=[];
  const url=await server(t,createApp({env:{CENTRAL_PORTAL_URL:'https://portal.test',MOCK_API_INTERNAL_URL:'http://mock.test:3090'},fetchImpl:async(address,init={})=>{
    const u=new URL(address),auth=new Headers(init.headers).get('authorization');
    if(u.hostname==='portal.test') return Response.json({authenticated:auth==='Bearer test',id:1,username:'student',role:'user'});
    calls.push([u.pathname,auth]);
    if(u.pathname.endsWith('human_heart/file'))return new Response(bytes,{headers:{'content-type':'model/gltf-binary','content-length':String(bytes.length)}});
    if(u.pathname.endsWith('human_lung/file'))return Response.json({ok:false,code:'ANATOMY_GLB_NOT_INSTALLED',expected_filename:'human_lung.glb'},{status:404});
    return Response.json({ok:true,items:[]});
  }}));
  const headers={authorization:'Bearer test'};
  assert.equal((await fetch(url+'/bff/anatomy-assets',{headers})).status,200);
  const binary=await fetch(url+'/bff/anatomy-assets/human_heart/file',{headers});
  assert.equal(binary.status,200);assert.equal(binary.headers.get('content-type'),'model/gltf-binary');assert.equal(binary.headers.get('cache-control'),'private, max-age=3600');
  assert.deepEqual(new Uint8Array(await binary.arrayBuffer()),bytes);
  const miss=await fetch(url+'/bff/anatomy-assets/human_lung/file',{headers});assert.equal(miss.status,404);assert.equal((await miss.json()).code,'ANATOMY_GLB_NOT_INSTALLED');
  assert.equal((await fetch(url+'/bff/anatomy-assets/human_heart/file')).status,401);
  assert.equal((await fetch(url+'/bff/anatomy-assets/%2E%2E%2Fsecret/file',{headers})).status,403);
  assert.deepEqual(calls,[['/api/v1/stem/anatomy-assets','Bearer test'],['/api/v1/stem/anatomy-assets/human_heart/file','Bearer test'],['/api/v1/stem/anatomy-assets/human_lung/file','Bearer test']]);
});
test('parent sends transferable GLB or missing-file schematic metadata and gates anatomy preview',async()=>{
  for(const installed of [true,false]){
    const listeners={},sent=[],transfers=[],frameWindow={postMessage:(msg,_origin,transfer)=>{sent.push(msg);transfers.push(transfer);}};
    const document={documentElement:{dataset:{}},body:node(),createTextNode:s=>s,createElement(tag){const n=node();n.isConnected=true;if(tag==='iframe')n.contentWindow=frameWindow;return n;}};
    const window={addEventListener:(name,fn)=>listeners[name]=fn};
    const context={window,document,crypto:{randomUUID:()=> 'nonce'},AbortController,URLSearchParams,setTimeout,clearTimeout,
      MutationObserver:class{observe(){}disconnect(){}},StemMath:{escape:s=>s},fetch:async url=>{
        assert.equal(url,'/bff/anatomy-assets/human_heart/file');
        return installed?new Response(testGLB(),{headers:{'content-type':'model/gltf-binary'}}):
          Response.json({ok:false,code:'ANATOMY_GLB_NOT_INSTALLED',organ_id:'human_heart',expected_filename:'human_heart.glb',install_hint:'Install'},{status:404});
      }};
    vm.runInNewContext(fs.readFileSync(require.resolve('../public/js/sandbox-runner.js'),'utf8'),context);
    const gate=bundle.gate([{row:1,status:'valid',lab:{renderer:'anatomy_glb'}}]);
    assert.equal(gate.allowed,false);
    const instance=window.StemSandbox.mountV2(node(),'anatomy_glb',anatomySpec,{onRendered:()=>gate.update(1,'verified')});
    const message=(type,fields={})=>listeners.message({source:frameWindow,data:{type:'3pstem:sandbox:'+type,token:'nonce',...fields}});
    try{
      await message('ready');assert.equal(sent[0].assetData.installed,installed);
      if(installed)assert.equal(transfers[0][0],sent[0].assetData.buffer);
      else assert.equal(sent[0].assetData.expected_filename,'human_heart.glb');
      await message('rendered',{ok:true,renderer:'anatomy_glb',objectCount:3,fallback_schematic:!installed});
      assert.equal((await instance.verified).fallback_schematic,!installed);assert.equal(gate.allowed,true);
    }finally{instance.dispose();}
  }
});

test('Problems Vault BFF permits only three authenticated method/path combinations',async t=>{
  const calls=[];
  const url=await server(t,createApp({env:{CENTRAL_PORTAL_URL:'https://portal.test',MOCK_API_INTERNAL_URL:'http://mock.test:3090'},fetchImpl:async(address,init={})=>{
    const u=new URL(address),auth=new Headers(init.headers).get('authorization');
    if(u.hostname==='portal.test')return Response.json({authenticated:auth==='Bearer test',id:1,username:'student',role:'user'});
    calls.push([init.method,u.pathname,auth,init.body?JSON.parse(init.body):undefined]);return Response.json({ok:true});
  }}));
  const headers={authorization:'Bearer test','content-type':'application/json'};
  for(const [method,route,body] of [
    ['GET','/problems-vault/status',undefined],['POST','/questions/31/export-problem',{}],['POST','/problems-vault/export-batch',{question_ids:[31,32]}]
  ]){
    const r=await fetch(url+'/bff'+route,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
    assert.equal(r.status,200);assert.deepEqual(calls.at(-1),[method,'/api/v1/stem'+route,'Bearer test',body]);
  }
  for(const [method,route] of [['GET','/problems-vault/export-batch'],['POST','/problems-vault/status'],
    ['POST','/questions/abc/export-problem'],['POST','/questions/31/export-problem/extra'],['GET','/problems-vault/unknown']])
    assert.equal((await fetch(url+'/bff'+route,{method,headers})).status,403);
  assert.equal((await fetch(url+'/bff/problems-vault/status')).status,401);
  assert.equal((await fetch(url+'/bff/questions/31/export-problem',{method:'POST'})).status,401);
  assert.equal(calls.length,3);
});

test('post-reveal export control exposes loading, success, safe Obsidian link, re-export and failure states',async t=>{
  dom(t);
  const root=node(),info={revealed:true,has_bundle:true,question_id:31};
  let release,calls=0,mode='first';
  const control=bundle.mountExportButton(root,info,{exportProblem:async id=>{
    assert.equal(id,31);calls++;
    if(mode==='first')return new Promise(resolve=>{release=resolve;});
    if(mode==='error')throw new Error('Request failed');
    return {ok:true,rel_path:'owner-x/Math/Q31.md',bundle_version:2,obsidian_uri:'javascript:alert(1)'};
  }});
  assert.ok(control);assert.equal(control.link.hidden,true);assert.equal(control.trigger.textContent,'ส่งออก Vault โจทย์');
  const pending=control.trigger.onclick();
  assert.equal(control.trigger.disabled,true);assert.equal(control.status.dataset.state,'loading');
  await control.trigger.onclick();assert.equal(calls,1);
  const uri='obsidian://open?vault=3PProblems&file=Math%2FAlgebra%2FQ31';
  release({ok:true,rel_path:'owner-x/Math/Algebra/Q31.md',vault_rel_path:'Math/Algebra/Q31.md',bundle_version:1,obsidian_uri:uri});
  await pending;
  assert.equal(control.trigger.disabled,false);assert.equal(control.status.dataset.state,'success');
  assert.match(control.status.textContent,/ส่งออกแล้ว: Math\/Algebra\/Q31\.md · v1/);
  assert.equal(control.link.href,uri);assert.equal(control.link.hidden,false);
  assert.match(control.trigger.textContent,/อีกครั้ง/);
  mode='error';await control.trigger.onclick();assert.equal(control.status.dataset.state,'error');assert.equal(control.link.hidden,true);
  assert.equal(control.trigger.disabled,false);
  mode='unsafe';await control.trigger.onclick();assert.equal(control.status.dataset.state,'success');assert.equal(control.link.hidden,true);
  assert.equal(bundle.mountExportButton(node(),{...info,revealed:false},{exportProblem:async()=>{throw new Error('must not call');}}),null);
  assert.equal(bundle.mountExportButton(node(),{...info,has_bundle:false},{exportProblem:async()=>{}}),null);
});

test('canonical exported deep link and short question_id link both route to question bank',async()=>{
  const calls=[],state={taxonomy:{subjects:[]}};
  const location={pathname:'/',search:'?view=questions&question_id=31&subview=bank',href:'https://stem.test/?view=questions&question_id=31&subview=bank'};
  const window={addEventListener(){},setInterval(){}};
  const context={window,document:{addEventListener(){}},state,location,URLSearchParams,choose:(...args)=>calls.push(args)};
  vm.runInNewContext(fs.readFileSync(require.resolve('../public/js/study-home.js'),'utf8'),context);
  await window.StemStudyHome.showLocation();
  assert.equal(calls.at(-1)[1].question_id,'31');assert.equal(calls.at(-1)[1].subview,'bank');assert.equal(calls.at(-1)[2],'questions');
  assert.equal(calls.at(-1)[3].fromLocation,true);
  location.search='?question_id=32';await window.StemStudyHome.showLocation();
  assert.equal(calls.at(-1)[1].question_id,'32');assert.equal(calls.at(-1)[2],'questions');
  assert.equal(window.StemStudyHome.url('questions',{}, {question_id:'31',subview:'bank'}),'/?view=questions&subview=bank&question_id=31');
});

test('Problems Sync Portal BFF routes and scoped public proxy remain separate and allowlisted',async t=>{
  const calls=[],token='a'.repeat(64);
  const url=await server(t,createApp({env:{CENTRAL_PORTAL_URL:'https://portal.test',MOCK_API_INTERNAL_URL:'http://mock.test:3090'},fetchImpl:async(address,init={})=>{
    const u=new URL(address),headers=new Headers(init.headers);
    if(u.hostname==='portal.test')return Response.json({authenticated:headers.get('authorization')==='Bearer test',id:1,username:'student',role:'user'});
    calls.push({method:init.method,path:u.pathname,query:u.search,headers,body:init.body?JSON.parse(init.body):null});
    return u.pathname.endsWith('/push')?Response.json({ok:false,code:'SYNC_CONFLICT',server_content:'remote'}, {status:409}):Response.json({ok:true});
  }}));
  const portal={authorization:'Bearer test','content-type':'application/json'};
  for(const [method,route,body] of [['GET','config'],['PATCH','config',{vault_name:'Problems'}],['POST','token/rotate',{}]]){
    const res=await fetch(url+'/bff/problems-sync/'+route,{method,headers:portal,body:body===undefined?undefined:JSON.stringify(body)});
    assert.equal(res.status,200);assert.equal(calls.at(-1).headers.get('authorization'),'Bearer test');
    assert.equal(calls.at(-1).path,'/api/v1/stem/problems-sync/'+route);
  }
  const scoped={'x-problems-sync-token':token,'x-device-id':'mac','x-device-name':'Mac','x-platform':'macOS','x-plugin-version':'1.0.0','x-vault-name':'3PProblems','content-type':'application/json'};
  for(const route of ['manifest','file?path=Math%2FLine.md','plugin/manifest.json','plugin/main.js','plugin/styles.css']){
    const res=await fetch(url+'/api/problems-sync/'+route,{headers:scoped});
    assert.equal(res.status,200);const forwarded=calls.at(-1);
    assert.equal(forwarded.headers.get('x-problems-sync-token'),token);assert.equal(forwarded.headers.get('x-device-id'),'mac');
    assert.equal(forwarded.headers.get('x-vault-name'),'3PProblems');assert.equal(forwarded.headers.get('authorization'),null);
    assert.equal(forwarded.headers.get('cookie'),null);
    if(route.startsWith('file'))assert.equal(new URLSearchParams(forwarded.query).get('path'),'Math/Line.md');
  }
  const response=await fetch(url+'/api/problems-sync/push',{method:'POST',headers:scoped,body:JSON.stringify({rel_path:'a.md',content:'test'})});
  assert.equal(response.status,409);assert.equal((await response.json()).code,'SYNC_CONFLICT');
  const count=calls.length;
  for(const [method,route] of [['GET','config'],['POST','token/rotate'],['GET','plugin/data.json'],['GET','plugin/..%2fserver.js'],['GET','push'],['POST','manifest'],['GET','manifest/extra']])
    assert.equal((await fetch(url+'/api/problems-sync/'+route,{method,headers:scoped})).status,403);
  assert.equal((await fetch(url+'/api/problems-sync/manifest')).status,401);
  assert.equal((await fetch(url+'/api/problems-sync/manifest',{headers:portal})).status,401);
  assert.equal((await fetch(url+'/api/problems-sync/manifest',{headers:{...scoped,...portal}})).status,401);
  assert.equal((await fetch(url+'/bff/problems-sync/manifest',{headers:portal})).status,403);
  assert.equal((await fetch(url+'/bff/problems-sync/config',{headers:scoped})).status,401);
  assert.equal(calls.length,count);
});
