import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync} from 'node:fs';
import {start} from '../server.mjs';

test('Study and workspace data boundaries, validation, out-of-order delivery, persistence',async t=>{
  mkdirSync('test-results',{recursive:true});
  const folder=mkdtempSync('test-results/api-');
  let app=await start({folder,port:0,teamPort:0,product:new Map()});
  t.after(()=>app.close());
  const {studyOrigin:p,teamOrigin:a}=app;
  const base='/api/study/pilot', results=base+'/sessions';
  const get=url=>fetch(url).then(r=>r.json());
  const post=(to,path,obj,origin=to)=>fetch(to+path,{method:'POST',
    headers:{'Content-Type':'application/json',origin},body:JSON.stringify(obj)}).then(r=>r.status);
  const publicSpec=await get(p+base);
  assert.equal(publicSpec.tasks.length,2);
  assert(!JSON.stringify(publicSpec).includes('goal'));
  for(const path of [results,'/api/demo','/demo','/results.js','/results.css','/api/team','/team.js','/api/studies','/data/study.sqlite','/server.mjs','/prototype/../catalog.mjs']) {
    assert.equal((await fetch(p+path)).status,404,path);
  }
  assert.equal(await post(a,base+'/active',{active:false},p),403);
  assert.equal(await post(p,base+'/active',{active:false}),404);
  assert.equal(await post(a,'/api/studies',{...publicSpec,tasks:[]}),400);
  const first={profile:{name:'Jamie Test',responsibility:'Example office admin'},seq:1,id:'a'.repeat(32),attempts:[{path:[{code:'dashboard',ms:0,raw:'ignored'}],firstHit:0}]};
  assert.equal(await post(p,results,first,'https://example.invalid'),403);
  assert.equal(await post(p,results,{...first,attempts:[{path:[{code:'keyboard input',ms:5}]}]}),400);
  assert.equal(await post(p,results,{...first,complete:true}),400);
  const falseSuccess={path:first.attempts[0].path,outcome:'automatic',rating:3,confidence:4,note:'Test',ms:100};
  assert.equal(await post(p,results,{...first,attempts:[falseSuccess]}),400);
  for (const profile of [null,{name:' ',responsibility:'Admin'},{name:'A',responsibility:''}]) {
    assert.equal(await post(p,results,{...first,profile}),400);
  }
  assert.equal(await post(p,results,first),200);
  assert.equal(await post(p,results,{...first,seq:2,profile:{...first.profile,name:'New'}}),409);
  let [record]=await get(a+results);
  assert.equal(record.attempts[0].firstHit,null);
  assert(!JSON.stringify(record).includes('ignored'));
  assert.equal(record.id,undefined);
  const event={code:'order:1060',ms:800};
  const next={...first,seq:3,attempts:[{path:[...first.attempts[0].path,event],outcome:'automatic',rating:3,confidence:4,ms:800,note:'OK'}]};
  for (const invalid of [{rating:null},{rating:0},{confidence:undefined},{confidence:6},{note:'  '},{outcome:'skipped'},{outcome:'done'}]) {
    assert.equal(await post(p,results,{...next,attempts:[{...next.attempts[0],...invalid}]}),400,JSON.stringify(invalid));
  }
  assert.equal(await post(p,results,next),200);
  assert.equal(await post(p,results,next),200);
  assert.equal(await post(p,results,{...first,seq:2}),409);
  assert.equal(await post(p,results,{...first,seq:4}),409);
  await app.close();
  app=await start({folder,port:0,teamPort:0,product:new Map()});
  [record]=await get(app.teamOrigin+results);
  assert.equal(record.attempts[0].firstHit,800);
  assert.equal(record.attempts[0].note,'OK');
});
