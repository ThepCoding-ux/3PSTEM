(function(host){
  const ns='http://www.w3.org/2000/svg';
  const sources={phet:'phet.colorado.edu',geogebra:'www.geogebra.org',desmos:'www.desmos.com'};
  const loaders=new Map();
  function load(src){
    if(!loaders.has(src))loaders.set(src,new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src=src;script.onload=resolve;script.onerror=reject;document.head.append(script);
    }));
    return loaders.get(src);
  }
  function svg(tag,attrs={}){
    const result=document.createElementNS(ns,tag);
    for(const [key,value] of Object.entries(attrs))result.setAttribute(key,String(value));
    return result;
  }
  function paintVector(container,spec,plot=false){
    const points=plot?spec.points:spec.points.map(p=>p.xy);
    if(!points?.length)return;
    const minX=Math.min(...points.map(p=>p[0])),maxX=Math.max(...points.map(p=>p[0]));
    const minY=Math.min(...points.map(p=>p[1])),maxY=Math.max(...points.map(p=>p[1]));
    const coord=([x,y])=>[32+496*(x-minX)/(maxX-minX||1),218-188*(y-minY)/(maxY-minY||1)];
    const chart=svg('svg',{viewBox:'0 0 560 255',role:'img','aria-label':spec.title});
    if(plot)chart.append(svg('polyline',{points:points.map(p=>coord(p).join(',')).join(' '),fill:'none',stroke:'currentColor','stroke-width':2}));
    else{
      for(const edge of spec.edges){const [x1,y1]=coord(points[edge[0]]),[x2,y2]=coord(points[edge[1]]);
        chart.append(svg('line',{x1,y1,x2,y2,stroke:'currentColor','stroke-width':2}));}
      spec.points.forEach((point,i)=>{const [x,y]=coord(points[i]);chart.append(svg('circle',{cx:x,cy:y,r:4,fill:'currentColor'}));
        const label=svg('text',{x:x+7,y:y-7,fill:'currentColor','font-size':13});label.textContent=point.label;chart.append(label);});
    }
    container.replaceChildren(chart);
  }
  function verifiedEmbed(kind,value){
    try{
      const url=new URL(value);
      return url.protocol==='https:' && url.host===sources[kind] && !url.username && !url.password ? url.href:null;
    }catch{return null;}
  }
  function restrictSvg(markup){
    const allowed=new Set(['svg','g','path','line','polyline','text','circle','rect','polygon','defs','marker','tspan','title','desc']);
    const attributes=new Set(['viewBox','id','x','y','x1','x2','y1','y2','cx','cy','r','rx','ry','d','width','height','points','transform','stroke','stroke-width','fill','refX','refY','markerWidth','markerHeight','orient','marker-end','marker-start','text-anchor','font-size','dominant-baseline']);
    const source=new DOMParser().parseFromString(markup,'image/svg+xml').documentElement;
    function copy(element){
      if(!allowed.has(element.localName))return null;
      const dest=svg(element.localName);
      for(const attribute of element.attributes){
        if(!attributes.has(attribute.name) || /(?:javascript:|https?:|[<>"'])/i.test(attribute.value))continue;
        if(/url\(/i.test(attribute.value) && !/^url\(#[a-z0-9_-]+\)$/i.test(attribute.value))continue;
        dest.setAttribute(attribute.name,attribute.value);
      }
      for(const child of element.childNodes){
        if(child.nodeType===3)dest.append(document.createTextNode(child.textContent));
        else if(child.nodeType===1){const next=copy(child);if(next)dest.append(next);}
      }
      return dest;
    }
    return copy(source);
  }
  function append(parent, item){
    const {renderer,spec}=item;
    const holder=document.createElement('section');holder.className='diagram-box';
    const title=document.createElement('h3');title.textContent=spec.title;
    const target=document.createElement('div');holder.append(title,target);parent.append(holder);
    if(renderer==='svg'){paintVector(target,spec);return;}
    const button=document.createElement('button');button.type='button';button.textContent='เปิดแผนภาพ';target.append(button);
    button.addEventListener('click',async()=>{
      button.disabled=true;
      try{
        if(sources[renderer]){
          const url=verifiedEmbed(renderer,spec.url);
          if(!url)throw new Error('URL');
          const frame=document.createElement('iframe');frame.src=url;frame.title=spec.title;
          frame.setAttribute('sandbox','allow-scripts allow-same-origin');frame.referrerPolicy='no-referrer';target.replaceChildren(frame);
        }else if(renderer==='jsxgraph'){
          await load('/assets/jsxgraph.js');
          if(!host.JXG?.JSXGraph)throw new Error('JSXGraph');
          const styling=document.createElement('link');styling.rel='stylesheet';styling.href='/assets/jsxgraph.css';document.head.append(styling);
          target.id='geometry-'+crypto.randomUUID();target.className='jxgbox';target.replaceChildren();
          const xs=spec.points.map(p=>p.xy[0]),ys=spec.points.map(p=>p.xy[1]);
          const margin=1+Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))*0.15;
          const board=host.JXG.JSXGraph.initBoard(target.id,{boundingbox:[Math.min(...xs)-margin,Math.max(...ys)+margin,Math.max(...xs)+margin,Math.min(...ys)-margin],
            showCopyright:false,showNavigation:false,pan:{enabled:false}});
          const points=spec.points.map(p=>board.create('point',p.xy,{name:p.label,fixed:true}));
          spec.edges.forEach(e=>board.create('segment',[points[e[0]],points[e[1]]],{fixed:true}));
        }else if(renderer==='function_plot'){
          await load('/assets/function-plot.js');
          if(typeof host.functionPlot!=='function')throw new Error('plot');
          target.id='plot-'+crypto.randomUUID();target.replaceChildren();
          host.functionPlot({target:'#'+target.id,width:Math.min(570,target.clientWidth||500),height:300,
            data:[{points:spec.points,fnType:'points',graphType:'polyline'}],grid:true});
        }else if(renderer==='mermaid'){
          const engine=(await import('/assets/mermaid/mermaid.esm.min.mjs')).default;
          engine.initialize({startOnLoad:false,securityLevel:'strict',htmlLabels:false,flowchart:{htmlLabels:false}});
          const text=['flowchart TD',...spec.nodes.map((label,index)=>'n'+index+'["'+label+'"]'),...spec.edges.map(([a,b])=>'n'+a+' --> n'+b)].join('\n');
          const result=await engine.render('flow'+crypto.randomUUID().replaceAll('-',''),text);
          const sanitized=restrictSvg(result.svg);
          if(!sanitized)throw new Error('SVG');
          target.replaceChildren(sanitized);
        }
      }catch{
        if(renderer==='jsxgraph'||renderer==='function_plot')paintVector(target,spec,renderer==='function_plot');
        else {button.disabled=false;button.textContent='เปิดอีกครั้ง';}
      }
    });
  }
  host.StemDiagrams={append,verifiedEmbed};
})(window);
