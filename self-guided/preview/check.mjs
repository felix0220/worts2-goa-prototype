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
const sample='TEST-NO-SEND-97';
async function journey(width) {
  const phone=width<600;
  const p=await browser.newPage({viewport:{width,height:phone?844:860},hasTouch:phone,
    reducedMotion:phone?'reduce':'no-preference',colorScheme:width===320?'dark':'light'});
  p.setDefaultTimeout(9500);
  const frame=p.frameLocator('iframe');
  const btn=(name,root=p)=>root.getByRole('button',{name,exact:true});
  const activate=el=>phone?el.tap():el.press('Enter');
  const completed=n=>p.getByRole('dialog',{name:'Task '+n+' complete',exact:true});
  const snap=async name=>{
    await p.screenshot({path:join(out,width+'-'+name+'.png'),fullPage:true});
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1 &&
      [...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth+1)),'Overflow at '+name);
  };
  async function answer() {
    await p.locator('[name=rating][value="4"]').check();
    await p.locator('[name=confidence][value="3"]').check();
    await p.locator('#note').fill(sample);
  }
  async function pending(n) {
    check(await btn('Skip task').isVisible() && !await completed(n).isVisible(),width+' task '+n+' awaits its actual outcome');
  }
  async function review(n) {
    const dialog=completed(n);
    await dialog.waitFor();
    check(await dialog.locator('[name=outcome]').count()===0,width+' task '+n+' completes automatically');
    const next=btn(n===names.length?'Final feedback':'Next task',dialog);
    const motion=await dialog.locator('.success-mark path').evaluate(el=>getComputedStyle(el).animationName);
    assert.equal(motion,phone?'none':'draw-check');
    await snap('task-'+n+'-complete');
    await activate(next);
    assert(await dialog.isVisible(),'Task '+n+' feedback must be required');
    await answer();
    if(n===1 && !phone) {
      await activate(btn('Back to task',dialog));
      await activate(btn('Give feedback'));
      assert.equal(await p.locator('#note').inputValue(),sample);
      assert(await p.locator('[name=confidence][value="3"]').isChecked());
    }
    await activate(next);
  }
  async function overview() {
    await btn('Start preview').waitFor();
    const text=await p.locator('main').innerText();
    for(const name of names) assert(text.includes(name),'Missing task title '+name);
  }
  const requests=[];
  let observing=false;
  p.on('pageerror',e=>report.problems.push(e.message));
  p.on('request',r=>{
    if(observing && !['data:','blob:'].includes(new URL(r.url()).protocol))
      requests.push({method:r.method(),url:r.url()});
  });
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
    await activate(btn('Start preview'));
    assert.equal(await p.locator('iframe').count(),0);
    await p.locator('#participantName').fill(sample);
    await activate(btn('Start preview'));
    check(await p.locator('iframe').count()===0,width+' both sample profile fields required');
    await p.locator('#responsibility').fill(sample);
    await activate(btn('Start preview'));

    const submit=frame.locator('goa-button[data-action="continue"]:visible').first();
    await submit.waitFor();
    await pending(1);
    await snap('task-1');
    await submit.click();
    await frame.locator('#main[data-route-page="receipt"][data-request-ref="LOCAL-CHAIR14"]').waitFor();
    await review(1);

    const order=frame.locator('[data-card-reference="PR-2026-1060"] a').first();
    await order.waitFor();
    await pending(2);
    if(phone) {
      await activate(order);
    } else {
      await frame.locator('#workspace-search').click();
      await frame.locator('goa-input[name="workspaceSearch"] input').fill('Camrose');
      const result=frame.locator('#workspace-search-results a').filter({hasText:'PR-2026-1060'});
      await result.waitFor();
      await snap('results');
      await pending(2);
      await activate(result);
    }
    await frame.locator('#main[data-request-ref="PR-2026-1060"] .process-status').waitFor();
    await review(2);

    await frame.locator('#main[data-request-ref="PR-2026-1038"]').waitFor();
    await activate(frame.locator('[data-resource-toggle="messages"]').first());
    await frame.locator('dialog[open] .clarification-question').waitFor();
    await frame.locator('.composer textarea').fill('Four workstations. Layout notes available. Floor plan pending.');
    await pending(3);
    await btn('Save to outbox',frame).click();
    await frame.locator('.outbox-reply').first().waitFor({state:'attached'});
    await review(3);

    await frame.locator('#main[data-request-ref="PR-2026-1027"]').waitFor();
    const proposal=frame.locator('[data-history-panel="proposal"]');
    await proposal.waitFor({state:'attached'});
    if(!await proposal.isVisible()) await frame.locator('[data-process-open="costed"]').click();
    if(await proposal.getAttribute('open')===null) await proposal.locator(':scope > summary').click();
    await btn('Share with client',frame).click();
    const modal=frame.locator('#cmac-proposal-sharing');
    const share=btn('Create proposal links',modal);
    await share.click();
    await modal.getByRole('alert').getByText('Select a client from the permitted demo contacts.').waitFor();
    await pending(4);
    await modal.locator('goa-checkbox[name="cameron"] .f04-contact-name').click();
    await share.click();
    const active=frame.locator('.proposal-links .proposal-recipient').filter({hasText:'Cameron Brooks'});
    await active.locator('goa-badge[content="Active link"]').waitFor({state:'attached'});
    await review(4);
    await p.locator('#feedback').fill(sample);
    await activate(btn('Finish preview'));
    await p.locator('#restart').waitFor();
    await snap('complete');

    if(width===320) {
      await p.goto(base+'/study/?preview=0');
      await overview();
      await p.locator('#participantName').fill(sample);
      await p.locator('#responsibility').fill(sample);
      await activate(btn('Start preview'));
      await submit.waitFor();
      await activate(btn('Skip task'));
      assert.equal(await p.locator('[value=done]').count(),0);
      await p.locator('[name=outcome][value=skipped]').check();
      await snap('skip');
      await answer();
      await activate(p.locator('#dialog [type=submit]'));
      await order.waitFor();
      await pending(2);
      check(await p.locator('#preview').isVisible(),'320px skip advances and preview stays isolated');
    }
    check(before===await state(p),width+' unchanged product and session storage');
    check(requests.length>0 && requests.every(r=>r.method==='GET' && r.url.startsWith(base+'/study') &&
      !r.url.includes(sample) && !r.url.includes('/api/')),width+' only same-site preview GETs, no answers sent');
    writeFileSync(join(out,width+'-network.json'),JSON.stringify(requests,null,2));
    observing=false;
    await activate(p.locator('#preview a'));
    await activate(btn('Continue as Kevin'));
    await btn('Open PRISM Requests').waitFor();
    await btn('Self-guided study').waitFor();
    await snap('home');
    await activate(btn('Self-guided study'));
    await overview();
    await activate(p.locator('#preview a'));
    await activate(btn('Open PRISM Requests'));
    await activate(btn('Skip tour'));
    await p.locator('.dashboard-page').waitFor();
    check(true,width+' both PRISM entries, four guided tasks, return to dashboard');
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
