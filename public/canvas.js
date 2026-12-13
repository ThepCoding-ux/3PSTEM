(function(host){
  const W=1000;
  const H=640;
  function create(canvas, background, change){
    const draft=document.createElement('canvas');
    draft.width=W;draft.height=H;
    const board=canvas.getContext('2d');
    const ink=draft.getContext('2d');
    const image=new Image();
    image.decoding='async';
    if(background)image.src=background;
    let commands=[],undone=[],active=null;
    const settings={tool:'pen',color:'#163a55',width:4,paper:'blank'};
    const fit=()=>{
      if(!image.complete || !image.naturalWidth)return;
      const scale=Math.min(W/image.naturalWidth,H/image.naturalHeight);
      const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
      board.drawImage(image,(W-w)/2,(H-h)/2,w,h);
    };
    function drawLine(ctx,item){
      const {points,tool,color,width}=item;
      const first=points[0],last=points.at(-1);
      ctx.save();
      ctx.globalCompositeOperation=tool==='eraser'?'destination-out':'source-over';
      ctx.strokeStyle=color;ctx.fillStyle=color;
      ctx.lineWidth=tool==='eraser'?width*4:width;
      ctx.lineCap='round';ctx.lineJoin='round';
      ctx.beginPath();ctx.moveTo(first[0],first[1]);
      if(tool==='line'||tool==='arrow')ctx.lineTo(last[0],last[1]);
      else if(points.length===1)ctx.lineTo(first[0]+0.1,first[1]);
      else for(const p of points.slice(1))ctx.lineTo(p[0],p[1]);
      ctx.stroke();
      if(tool==='arrow'){
        const angle=Math.atan2(last[1]-first[1],last[0]-first[0]), floor=Math.max(12,width*4);
        ctx.beginPath();ctx.moveTo(last[0]-floor*Math.cos(angle-0.52),last[1]-floor*Math.sin(angle-0.52));
        ctx.lineTo(last[0],last[1]);ctx.lineTo(last[0]-floor*Math.cos(angle+0.52),last[1]-floor*Math.sin(angle+0.52));ctx.stroke();
      }
      ctx.restore();
    }
    function refresh(){
      board.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
      board.fillStyle='#ffffff';board.fillRect(0,0,W,H);
      board.fillStyle='#c2c9ce';board.strokeStyle='#dce5e8';board.lineWidth=1;
      if(settings.paper!=='blank'){
        for(let x=20;x<W;x+=25)for(let y=20;y<H;y+=25)if(settings.paper==='dot')board.fillRect(x,y,1.6,1.6);
        if(settings.paper==='grid'){
          board.beginPath();
          for(let x=0;x<W;x+=25){board.moveTo(x,0);board.lineTo(x,H);}
          for(let y=0;y<H;y+=25){board.moveTo(0,y);board.lineTo(W,y);}
          board.stroke();
        }
      }
      if(background)fit();
      ink.clearRect(0,0,W,H);
      for(const item of commands){if(item.tool==='clear')ink.clearRect(0,0,W,H);else drawLine(ink,item);}
      if(active)drawLine(ink,active);
      board.drawImage(draft,0,0);
    }
    function resize(){
      const ratio=Math.min(3,Math.max(1,host.devicePixelRatio||1));
      canvas.width=Math.round(W*ratio);canvas.height=Math.round(H*ratio);refresh();
    }
    const coordinates=e=>{
      const rect=canvas.getBoundingClientRect();
      return [(e.clientX-rect.left)*W/rect.width,(e.clientY-rect.top)*H/rect.height];
    };
    const nudge=()=>change?.({undo:!!commands.length,redo:!!undone.length});
    let penLast=0;
    canvas.addEventListener('pointerdown',e=>{
      if(e.pointerType==='pen')penLast=Date.now();
      if(active || !e.isPrimary || e.button!==0 || (e.pointerType==='touch' && Date.now()-penLast<900))return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      active={...settings,id:e.pointerId,points:[coordinates(e)]};refresh();
    });
    canvas.addEventListener('pointermove',e=>{
      if(!active || active.id!==e.pointerId)return;
      for(const sample of (e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e])){
        if(active.points.length<5000)active.points.push(coordinates(sample));
      }
      refresh();
    });
    const end=(e,canceled)=>{
      if(!active || active.id!==e.pointerId)return;
      if(!canceled){if(active.points.length<5000)active.points.push(coordinates(e));commands.push(active);undone=[];}
      active=null;refresh();nudge();
    };
    canvas.addEventListener('pointerup',e=>end(e,false));
    canvas.addEventListener('pointercancel',e=>end(e,true));
    canvas.addEventListener('lostpointercapture',e=>{if(active?.id===e.pointerId){active=null;refresh();}});
    image.onload=refresh;
    resize();nudge();
    return {settings,refresh,
      undo(){if(commands.length)undone.push(commands.pop());refresh();nudge();},
      redo(){if(undone.length)commands.push(undone.pop());refresh();nudge();},
      clear(){if(commands.length)commands.push({tool:'clear'});undone=[];refresh();nudge();},
      hasInk(){return commands.slice(commands.findLastIndex(item=>item.tool==='clear')+1).some(item=>item.tool!=='eraser');},
      async png(){if(background){try{await image.decode();}catch{throw new Error('QUESTION_FIGURE_UNAVAILABLE');}}refresh();return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('CANVAS_EXPORT_FAILED')),'image/png'));}
    };
  }
  host.StemCanvas={create};
})(window);
