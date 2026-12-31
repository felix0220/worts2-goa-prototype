import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';

const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const out=resolve(process.argv[2]);
const local=process.argv[3]?null:await require(resolve('scripts/serve.cjs')).serve({port:0});
const base=new URL(process.argv[3]||local.url).origin;
mkdirSync(out,{recursive:true});
const browser=await chromium.launch();
const report={base,checks:[],problems:[]};
function check(ok,message){
  assert(ok,message);
  console.log('PASS',message);
  report.checks.push(message);
}
const state=page=>page.evaluate(async()=>JSON.stringify({
  local:{...localStorage},session:{...sessionStorage},db:(await indexedDB.databases()).map(d=>d.name).sort()
}));
const names = [
  'Submit a furniture request',
  'Check the progress of a request',
  'Respond to a request that needs attention',
  'Review and share a furniture proposal'
];
async function journey(width) {
  const phone=width<600;
  const p=await browser.newPage({viewport:{width,height:phone?844:860},hasTouch:phone,colorScheme:width===320?'dark':'light'});
  p.setDefaultTimeout(9500);
  const btn=name=>p.getByRole('button',{name,exact:true});
  const activate=el=>phone?el.tap():el.press('Enter');
  const snap=async name=>{
    await p.screenshot({path:join(out,width+'-'+name+'.png'),fullPage:true});
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Page overflows at '+name);
  };
  const normalize=s=>s.replace(/\s/g,'');
  async function screen(expected) {
    assert.equal(normalize(await p.locator('body').innerText()),normalize(expected.join(' ')));
    assert.equal(await p.locator('input, textarea, form, iframe, dialog, [contenteditable]').count(),0);
    assert.equal(await p.locator('#task').innerHTML(),'');
  }
  const overview=async()=>{
    await p.locator('#tasks a').first().waitFor();
    await screen(['Self-guided study',...names.flatMap((name,i)=>['0'+(i+1),name])]);
  };
  const requests=[];
  let observing=false;
  p.on('pageerror',e=>report.problems.push(e.message));
  p.on('request',r=>{if(observing)requests.push({method:r.method(),url:r.url()})});
  p.on('response',r=>{if(r.status()>=400 && r.url().startsWith(base+'/study'))report.problems.push(r.url())});
  try {
    await p.goto(base+'/');
    await btn('Continue as Kevin').waitFor();
    await btn('Self-guided study').waitFor();
    await snap('login');
    const before=await state(p);
    observing=true;
    await activate(btn('Self-guided study'));
    await overview();
    await snap('overview');
    for (const [index,name] of names.entries()) {
      await activate(p.locator('#tasks a').nth(index));
      await p.locator('h1').filter({hasText:name}).waitFor();
      await screen(['0'+(index+1),name]);
      assert.equal(await p.locator('#prev').isVisible(),index>0);
      assert.equal(await p.locator('#next').isVisible(),index<names.length-1);
      await snap('task-'+(index+1));
      await activate(p.locator('#back'));
      await overview();
    }
    await p.goto(base+'/study/?preview=0#t2');
    await p.locator('h1').filter({hasText:names[1]}).waitFor();
    await activate(p.locator('#next'));
    await p.locator('h1').filter({hasText:names[2]}).waitFor();
    await activate(p.locator('#prev'));
    await p.locator('h1').filter({hasText:names[1]}).waitFor();
    await activate(p.locator('#back'));
    await overview();
    check(before===await state(p),width+' unchanged product and session storage');
    check(requests.length>0 && requests.every(r=>r.method==='GET' && r.url.startsWith(base+'/study') && !r.url.includes('/api/')),width+' only same-site preview GETs');
    observing=false;
    await activate(p.locator('#back'));
    await activate(btn('Continue as Kevin'));
    await btn('Open PRISM Requests').waitFor();
    await btn('Self-guided study').waitFor();
    await snap('home');
    await activate(btn('Self-guided study'));
    await overview();
    await activate(p.locator('#back'));
    await activate(btn('Open PRISM Requests'));
    await activate(btn('Skip tour'));
    await p.locator('.dashboard-page').waitFor();
    check(true,width+' both PRISM entries, four empty tasks, return to dashboard');
    await p.goto(base+'/frc.html');
    await p.locator('#demo-signin').waitFor();
    check(await btn('Self-guided study').count()===0,width+' FRC entry preserved');
  } catch(err) {
    await p.screenshot({path:join(out,width+'-failure.png'),fullPage:true});
    throw err;
  } finally { await p.close(); }
}

try {
  for(const width of [1360,390,320]) await journey(width);
  check(!report.problems.length,'No page errors or missing study files');
} finally {
  writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2));
  await browser.close();
  if(local) await new Promise(r=>local.server.close(r));
}
