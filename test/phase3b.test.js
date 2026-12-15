const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {createApp}=require('../server');

test('PDF BFF keeps a single byte range and authenticated sheets routes on the STEM upstream',async t=>{
  const upstream=[];
  const app=createApp({
    env:{CENTRAL_PORTAL_URL:'https://portal.test',MOCK_API_INTERNAL_URL:'http://mock.test:3090'},
    fetchImpl:async (address,options)=>{
      const url=new URL(address);
      if (url.hostname==='portal.test')return Response.json({authenticated:true,id:'1',username:'study'});
      upstream.push({path:url.pathname,range:options.headers.range,method:options.method});
      if(url.pathname.endsWith('/pdf'))return new Response('PDF',{status:206,headers:{
        'content-type':'application/pdf','accept-ranges':'bytes','content-range':'bytes 0-2/100','content-length':'3'
      }});
      return Response.json({ok:true,notes:[]});
    }
  });
  const server=http.createServer(app);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port;
  const headers={authorization:'Bearer fixture'};
  const resource='1360db59-9114-479a-8ab4-8cf3c04e8885';
  const response=await fetch(base+'/bff/resources/'+resource+'/pdf',{headers:{...headers,range:'bytes=0-2'}});
  assert.equal(response.status,206);
  assert.equal(response.headers.get('accept-ranges'),'bytes');
  assert.equal(response.headers.get('content-range'),'bytes 0-2/100');
  assert.equal(await response.text(),'PDF');
  assert.deepEqual(upstream[0],{path:'/api/v1/stem/resources/'+resource+'/pdf',range:'bytes=0-2',method:'GET'});
  for (const method of ['GET','POST']){
    const request=await fetch(base+'/bff/chapters/math.geometry/sheets',{headers,method});
    assert.equal(request.status,200);
  }
  assert.deepEqual(upstream.slice(1).map(x=>x.path),Array(2).fill('/api/v1/stem/chapters/math.geometry/sheets'));
});

test('timed exam runner does not surface study PDF controls',()=>{
  const runner=fs.readFileSync(path.join(__dirname,'../public/js/focus-runner.js'),'utf8');
  assert.match(runner,/if \(host\.StemSheets && runnerMode !== 'exam'\) \{\s+const readPdf/);
  assert.match(runner,/if \(host\.StemSheets && runnerMode !== 'exam'\) \{\s+const pdfButton/);
});
