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
async function answer(p) {
  await p.locator('[name=rating][value="4"]').check();
  await p.locator('[name=confidence][value="3"]').check();
  await p.locator('#note').fill('TEST-NO-SEND-97');
}
async function journey(width,dark=false) {
  const phone=width<600;
  const p=await browser.newPage({viewport:{width,height:phone?844:860},hasTouch:phone,reducedMotion:phone?'reduce':'no-preference',colorScheme:dark?'dark':'light'});
  p.setDefaultTimeout(9500);
  const btn=(name,root=p)=>root.getByRole('button',{name,exact:true});
  const activate=el=>phone?el.tap():el.press('Enter');
  const snap=async name=>{
    await p.screenshot({path:join(out,width+'-'+name+'.png'),fullPage:true});
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Page overflows at '+name);
  };
  const requests=[];
  let observing=false;
  p.on('pageerror',e=>report.problems.push(e.message));
  p.on('request',r=>{
    if(observing && !['data:','blob:'].includes(new URL(r.url()).protocol))
      requests.push({method:r.method(),url:r.url()});
  });
  p.on('response',r=>{
    if(r.status()>=400 && r.url().startsWith(base+'/study'))report.problems.push('HTTP '+r.status()+' '+r.url());
  });
  try {
    await p.goto(base+'/');
    await btn('Continue as Kevin').waitFor();
    await btn('Preview study').waitFor();
    await snap('login');
    const before=await state(p);
    observing=true;
    await activate(btn('Preview study'));
    await btn('Start preview').waitFor();
    check(p.url().startsWith(base+'/study'),width+' login → public study');
    await snap('welcome');
    await activate(btn('Start preview'));
    assert.equal(await p.locator('iframe').count(),0);
    await p.locator('#participantName').fill('TEST-NO-SEND-97');
    await activate(btn('Start preview'));
    check(await p.locator('iframe').count()===0,width+' both sample profile fields are required');
    await p.locator('#responsibility').fill('TEST-NO-SEND-97');
    await activate(btn('Start preview'));
    const frame=p.frameLocator('iframe');
    const target=frame.locator('[data-card-reference="PR-2026-1060"] a').first();
    await target.waitFor();
    await snap('first');
    const completed = n=>p.getByRole('dialog',{name:'Task '+n+' complete',exact:true});
    if (phone) {
      await activate(target);
    } else {
      await activate(frame.locator('[data-card-reference="PR-2026-1011"] a').first());
      await frame.locator('#main[data-request-ref="PR-2026-1011"]').waitFor();
      await frame.locator('#workspace-search').click();
      await frame.locator('goa-input[name="workspaceSearch"] input').fill('Camrose');
      const result=frame.locator('#workspace-search-results a').filter({hasText:'PR-2026-1060'});
      await result.waitFor();
      await snap('results');
      check(await btn('Skip task').isVisible() && !await completed(1).isVisible(),'Wrong order and search result are not completion');
      await activate(result);
    }
    await frame.locator('#main[data-request-ref="PR-2026-1060"]').waitFor();
    await completed(1).waitFor();
    check(await p.locator('[name=outcome]').count()===0,width+' correct work order automatically opens confirmation without self-report');
    const motion=await p.locator('.success-mark path').evaluate(el=>getComputedStyle(el).animationName);
    check(motion===(phone?'none':'draw-check'),width+' checkmark respects motion preference');
    await p.waitForTimeout(490);
    await snap('success');
    const next=btn('Next task',completed(1));
    await activate(next);
    check(await completed(1).isVisible(),width+' cannot advance with missing task feedback');
    await answer(p);
    await snap('review');
    if (!phone) {
      await activate(btn('Back to task'));
      await activate(btn('Give feedback'));
      assert.equal(await p.locator('#note').inputValue(),'TEST-NO-SEND-97');
      assert(await p.locator('[name=confidence][value="3"]').isChecked());
    }
    await activate(next);
    await frame.locator('#main[data-request-ref="PR-2026-1038"]').waitFor();
    check(await btn('Skip task').isVisible() && !await completed(2).isVisible(),width+' work order 1038 alone does not complete task 2');
    await activate(frame.locator('[data-resource-toggle="messages"]').first());
    await frame.locator('dialog[open] .clarification-question').waitFor();
    await completed(2).waitFor();
    await p.waitForTimeout(480);
    await snap('messages');
    await activate(btn('Back to task'));
    await frame.locator('.composer textarea').fill('TEST-NO-SEND-97');
    await p.waitForTimeout(550);
    check(!await completed(2).isVisible() && await btn('Give feedback').isVisible(),width+' the completion persists without reopening or advancing');
    await snap('completed-bar');
    await activate(btn('Give feedback'));
    await answer(p);
    await activate(btn('Final feedback'));
    await p.locator('#feedback').fill('TEST-NO-SEND-97');
    await activate(btn('Finish preview'));
    await p.locator('#restart').waitFor();
    await snap('complete');
    check(before===await state(p),width+' study left existing product and session storage unchanged');
    check(requests.length>0 && requests.every(r=>r.method==='GET' && r.url.startsWith(base+'/study') && !r.url.includes('TEST-NO-SEND-97') && !r.url.includes('/api/')),width+' only same-site preview GETs, no answer sent');
    writeFileSync(join(out,width+'-network.json'),JSON.stringify(requests,null,2));
    observing=false;
    await activate(p.locator('main').getByRole('link',{name:'Back to PRISM'}));
    await activate(btn('Continue as Kevin'));
    await btn('Open PRISM Requests').waitFor();
    await btn('Preview study').waitFor();
    await snap('home');
    await activate(btn('Preview study'));
    await btn('Start preview').waitFor();
    await activate(p.getByRole('link',{name:'Back to PRISM'}));
    await activate(btn('Open PRISM Requests'));
    await activate(btn('Skip tour'));
    await p.locator('.dashboard-page').waitFor();
    check(true,width+' signed-in home → preview → home → original dashboard');
    await p.goto(base+'/frc.html');
    await p.locator('#demo-signin').waitFor();
    check(await btn('Preview study').count()===0,width+' FRC entry preserved');
  } catch(err) {
    await p.screenshot({path:join(out,width+'-failure.png'),fullPage:true});
    console.log(p.url(),(await p.locator('body').innerText()).slice(0,550));
    throw err;
  } finally { await p.close(); }
}

try{
  for(const width of [1360,390]) await journey(width);
  const narrow=await browser.newPage({viewport:{width:320,height:680},colorScheme:'dark'});
  narrow.setDefaultTimeout(7000);
  await narrow.goto(base+'/');
  await narrow.getByRole('button',{name:'Preview study'}).waitFor();
  await narrow.screenshot({path:join(out,'narrow-login.png'),fullPage:true});
  await narrow.goto(base+'/study/?preview=0');
  await narrow.locator('#participantName').fill('Example tester');
  await narrow.locator('#responsibility').fill('Sample facilities role');
  await narrow.getByRole('button',{name:'Start preview'}).click();
  await narrow.frameLocator('iframe').locator('.dashboard-page').waitFor();
  await narrow.getByRole('button',{name:'Skip task'}).click();
  check(await narrow.locator('[value=done]').count()===0,'No manual success on guided tasks');
  await narrow.screenshot({path:join(out,'narrow-review.png'),fullPage:true});
  check(await narrow.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth+1 && !document.querySelector('#preview').hidden),'320px direct link remains preview even with preview=0');
  await narrow.locator('[name=outcome][value=skipped]').check();
  await answer(narrow);
  await narrow.locator('dialog [type=submit]').click();
  await narrow.frameLocator('iframe').locator('#main[data-request-ref="PR-2026-1038"]').waitFor();
  await narrow.frameLocator('iframe').locator('[data-resource-toggle="messages"]').first().click();
  await narrow.getByRole('dialog',{name:'Task 2 complete'}).waitFor();
  await narrow.waitForTimeout(500);
  await narrow.screenshot({path:join(out,'narrow-success.png'),fullPage:true});
  await answer(narrow);
  await narrow.locator('dialog').filter({hasText:'Task 2 complete'}).getByRole('button',{name:'Final feedback'}).click();
  await narrow.locator('#feedback').waitFor();
  await narrow.close();
  check(!report.problems.length,'No page errors or missing study files');
} finally {
  writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2));
  await browser.close();
  if(local) await new Promise(r=>local.server.close(r));
}
