const{chromium}=require('playwright');const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const origin=process.env.DEMO_URL||'http://127.0.0.1:8911/',out=path.join(process.env.TEST_OUT||path.resolve(__dirname,'../test-results'),'interface');fs.mkdirSync(out,{recursive:true});
const checks=[],errors=[],ok=(name,value)=>{assert.ok(value,name);checks.push(name);console.log('PASS',name)};
(async()=>{const b=await chromium.launch({headless:true}),c=await b.newContext({viewport:{width:1440,height:1000}}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));try{
await p.goto(origin);await p.getByRole('button',{name:'Continue as Kevin',exact:true}).click();await p.getByRole('button',{name:'Skip tour',exact:true}).click();await p.evaluate(()=>WORTS_REQUEST_STATUS.ready);const saved=await p.evaluate(()=>[localStorage.getItem(WORTS_PRODUCT.key),localStorage.getItem(FurnitureDemo.key)]);
const card=p.locator('[data-card-kind="order"][data-card-reference="PR-2026-1027"]');await card.waitFor();ok('Cards omit next actor and instruction',await card.locator('.f02-next').count()===0&&!(await card.innerText()).includes('Next action by'));ok('Cards retain handler, current status and last update',await card.locator('.queue-owner').getAttribute('title')==='Joy · Furniture Coordinator'&&await card.locator('goa-badge[content="Awaiting client decision"]').count()===1&&!!await card.locator('time').getAttribute('datetime'));const time=await card.locator('time').getAttribute('datetime');
ok('Location is shown once in its own row',await card.locator('.request-card__description').innerText()==='Fourteen task chairs'&&(await card.locator('.request-card__location').innerText()).includes('McDougall Centre'));ok('Draft cards share the location hierarchy',await p.locator('[data-card-reference="DRAFT-2026-002"] .request-card__name').innerText()==='Six meeting-room chairs');await card.screenshot({path:path.join(out,'dashboard-card.png')});
const boundary=await p.evaluate(()=>{const original=JSON.parse(localStorage.getItem(WORTS_PRODUCT.key)).records['PR-2026-1027'];const render=title=>{const d=structuredClone(original);d.order.snapshot.title=title;const el=document.createElement('div');el.innerHTML=WORTS_REQUEST_CARD.order({id:d.order.reference,d});return el.querySelector('.request-card__description').textContent;};return[render('Ergonomic chairs – accessibility review'),render('Height-adjustable desks – Floor 2 – McDougall Centre'),render('Desks – Floor 20')];});ok('Title deduplication preserves purpose and unmatched location text',boundary[0]==='Ergonomic chairs – accessibility review'&&boundary[1]==='Height-adjustable desks'&&boundary[2]==='Desks – Floor 20');
await p.evaluate(()=>location.hash='/requests');await p.waitForTimeout(100);await p.locator('goa-input[name="requestSearch"] input').fill('PR-2026-1027');const row=p.locator('tr[data-reference="PR-2026-1027"]');ok('Collapsed row shows a single stage without the next actor',await row.locator('goa-badge').count()===1&&!(await row.innerText()).includes('Next action by'));
await row.locator('.queue-expand').press('Enter');
const detail=p.locator('.queue-expanded');
ok('Expansion retains full next-action context',await detail.locator('.f02-next').count()===1&&(await detail.innerText()).includes('Next action by'));
await row.locator('.queue-expand').press('Space');
ok('Expansion closes with Space',await detail.count()===0);ok('Desktop and Dashboard timestamp agree',await row.locator('time').getAttribute('datetime')===time);
await row.locator('a').first().focus();
for (const width of [901, 900, 1280]) {
  await p.setViewportSize({width, height:960});
  const list = width === 1280 ? '.requests-table-region' : '.requests-card-region';
  await p.locator(list+' a:focus').first().waitFor();
  ok('List keeps focus on the same request at '+width,
    (await p.locator(list+' a:focus').first().innerText()).includes('PR-2026-1027'));
}
for(const width of[320,390,768,1440]){await p.setViewportSize({width,height:1000});await p.waitForTimeout(80);ok('No page/workspace overflow at '+width,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('#main').scrollWidth<=document.querySelector('#main').clientWidth+1));if(width===390){const m=p.locator('.requests-card-region [data-card-reference="PR-2026-1027"]');ok('Mobile card has the same title/status/time without next-action detail',await m.locator('.request-card__description').innerText()==='Fourteen task chairs'&&await m.locator('time').getAttribute('datetime')===time&&await m.locator('.f02-next').count()===0);await m.screenshot({path:path.join(out,'mobile-card.png')});}}
ok('Rendering cards and lists does not rewrite saved records',await p.evaluate(x=>JSON.stringify([localStorage.getItem(WORTS_PRODUCT.key),localStorage.getItem(FurnitureDemo.key)])===JSON.stringify(x),saved));await p.evaluate(()=>location.hash='/request/PR-2026-1027/activity');await p.locator('#furniture-coordination').waitFor();ok('Opened detail retains next actor and complete instruction',(await p.locator('.f02-next-actor').innerText()).includes('Morgan Lee · Client')&&(await p.locator('.cmac-next').innerText()).includes('confirm the selection or request changes')&&(await p.locator('.f02-overview').innerText()).includes('Joy · Furniture Coordinator'));await p.evaluate(()=>location.hash='/request/PR-2026-1027/receipt');await p.waitForTimeout(100);ok('Original submitted title is retained',(await p.locator('#main').innerText()).includes('Furniture required – Floor 2 – McDougall Centre'));await p.evaluate(()=>{
  const store=JSON.parse(localStorage.getItem(WORTS_PRODUCT.key));
  store.records['PR-2026-1027'].order.deliveryTiming={
    estimated:{date:'2026-10-10',source:'Sample estimate'},
    confirmed:{status:'confirmed',date:'2026-10-20',by:'Sample coordinator',source:'Sample booking'}
  };
  localStorage.setItem(WORTS_PRODUCT.key,JSON.stringify(store));
  location.hash='/request/PR-2026-1027/activity';
});
await p.locator('#furniture-coordination').waitFor();
await p.locator('[data-process-open="reported"]').click();
const dates=await p.locator('.f01-timing-summary').innerText();
ok('Coordinated detail displays saved native estimate and attributed confirmation',dates.includes('2026-10-10 · Sample estimate')&&dates.includes('2026-10-20 · Sample coordinator · Sample booking'));
const otherTab = await c.newPage();
await otherTab.goto(new URL('timing-policy.json', origin).href);
const keys = await p.evaluate(() => ({orders:WORTS_PRODUCT.key, coordination:FurnitureDemo.key}));
await otherTab.evaluate(keys => {
  const orders = JSON.parse(localStorage.getItem(keys.orders));
  delete orders.records['PR-2026-1027'].order.deliveryTiming.confirmed;
  localStorage.setItem(keys.orders,JSON.stringify(orders));
  const state = JSON.parse(localStorage.getItem(keys.coordination));
  const r = state.requests.find(r => r.id === 'PR-2026-1027');
  (r.fulfilment ||= {}).deliveryTiming = {confirmed:{status:'confirmed',date:'2020-12-02',by:'Joy',source:'Warehouse booking 27'}};
  localStorage.setItem(keys.coordination,JSON.stringify(state));
},keys);
const summary = p.locator('.record-summary .f01-timing-summary');
await summary.getByText('2020-12-02 · Joy · Warehouse booking 27',{exact:true}).waitFor();
await p.locator('goa-callout[heading="Confirmed delivery overdue"]').waitFor();
ok('Stored warehouse booking and its overdue alert survive a separate estimate',
  (await summary.innerText()).includes('2026-10-10 · Sample estimate'));
await summary.screenshot({path:path.join(out,'confirmed-booking.png')});

await p.evaluate(()=>location.hash='/request/PR-2026-1016/proposal');
const proposalDate = p.locator('.proposal-side [data-confirmed-ref="PR-2026-1016"]');
await proposalDate.waitFor();
await otherTab.evaluate(key => {
  const data = JSON.parse(localStorage.getItem(key));
  data.records['PR-2026-1016'].order.deliveryTiming = {confirmed:{status:'confirmed',date:'2020-12-03',by:'Scheduling desk',source:'Revised booking'}};
  localStorage.setItem(key,JSON.stringify(data));
},keys.orders);
await proposalDate.getByText('2020-12-03 · Scheduling desk · Revised booking',{exact:true}).waitFor();
ok('The open proposal, summary and alert agree after a booking update',
  (await p.locator('.record-summary [data-confirmed-ref]').textContent()) === await proposalDate.innerText() &&
  await p.locator('goa-callout[heading="Confirmed delivery overdue"]').count() === 1);
await otherTab.evaluate(key => {
  const data = JSON.parse(localStorage.getItem(key));
  data.records['PR-2026-1016'].order.deliveryTiming.confirmed = {status:'withdrawn'};
  localStorage.setItem(key,JSON.stringify(data));
},keys.orders);
await proposalDate.getByText('Not confirmed',{exact:true}).waitFor();
ok('Withdrawing a booking clears the date and alert together',
  (await p.locator('.record-summary [data-confirmed-ref]').textContent()) === 'Not confirmed' &&
  await p.locator('goa-callout[heading="Confirmed delivery overdue"]').count() === 0);
await otherTab.close();
await p.evaluate(()=>location.hash='/request/PR-2026-1038/activity');
const main=p.locator('.process-main'),resources=p.locator('.request-resources');
const controls=resources.locator('[data-resource-toggle]');
const replyShortcut = main.getByRole('button',{name:'Reply in Messages',exact:true});
await replyShortcut.waitFor();
ok('The legacy work order has one breadcrumb and one root link',
  await p.locator('#main nav.breadcrumb').count()===1 &&
  await p.locator('#main nav.breadcrumb a[href="#/dashboard"]').count()===1);
ok('Information requests show who acts and one Messages shortcut with its unread marker',
  await main.locator('goa-badge[content="Action required from you"]').count() === 1 &&
  await main.locator('.f02-next-actor').innerText() === 'You · CMAC' &&
  await p.locator('[data-resource-toggle="messages"]').count() === 1 &&
  await p.locator('.work-order-message-unread').isVisible());
ok('Milestones are the only section selector',await p.locator('.process-tiles [role="tab"]').count()===8 && await p.locator('#request-tabs,.process-shortcuts').count()===0);
ok('Reply is in the status area and Files starts collapsed',
  await main.locator('.process-status').getByRole('button',{name:'Reply in Messages'}).count()===1 &&
  await controls.count()===1 && await resources.locator('[data-resource-panel]:visible').count()===0);
for(const width of [1440,1024,768,390,320]){
  await p.setViewportSize({width,height:980});
  // A workspace resize can reflow between two Playwright calls. Measure both
  // parts of the same frame, then check again after the responsive layout.
  const aligned=await controls.evaluateAll(async nodes=>{
    const measure=()=>{
      const end=document.querySelector('.process-main').getBoundingClientRect().bottom;
      const boxes=nodes.map(n=>n.getBoundingClientRect());
      return boxes.length===1 && boxes.every(b=>b.width>0 && b.height>0 && b.top>=end-1);
    };
    const first=measure();
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return first && measure();
  });
  ok('Files control follows the action at '+width,aligned);
  const contained=await p.locator('.process-tile.is-current').evaluate(tile=>{
    const mark=tile.querySelector('.process-icon').getBoundingClientRect(),bounds=tile.getBoundingClientRect();
    return mark.left>=bounds.left+1 && mark.right<=bounds.right-1;
  });
  ok('Recorded check stays inside the tile at '+width,contained);
}
await p.locator('[data-process-open="costed"]').click();
ok('Inspecting another milestone preserves the true current step',await p.locator('[data-process-record="costed"]').isVisible() && await p.locator('.process-tile.is-current').getAttribute('data-process-open')==='reported');
ok('The inspected milestone has a separate marker from the current step',
  await p.locator('[data-process-open="costed"] [data-inspecting]').isVisible() &&
  await p.locator('.process-tile.is-current').count()===1);
await replyShortcut.press('Enter');
await resources.locator('.clarification-question:focus').waitFor();
await resources.locator('goa-textarea[name="reply"] textarea').waitFor();
const historical=p.locator('#activity-events .message').filter({hasText:'We need the workstation count and layout information'});
ok('Message history keeps the original note and the reply shows the full question once',await historical.count()===1 && (await resources.locator('.clarification-question').innerText()).includes('attach a marked-up layout') && !(await historical.innerText()).includes('attach a marked-up layout'));
await resources.getByRole('button',{name:'Close',exact:true}).click();
await p.locator('[data-process-open="reported"]').click();
ok('Distinct pending note remains available in request details',(await p.locator('[data-process-record="reported"] .record-pending').innerText()).includes('Workstation count and marked-up layout'));
await replyShortcut.click();
ok('Reply opens only Messages and uses the single composer',await p.locator('.composer').count()===1 && await resources.locator('[data-resource-panel]:visible').count()===1);
await p.keyboard.press('Escape');
await resources.getByRole('dialog',{name:'Messages',exact:true}).waitFor({state:'hidden'});
await p.locator('[data-reply-shortcut]:focus').waitFor();
await resources.getByRole('button',{name:'Files',exact:true}).click();
ok('Files remains available after closing Messages',await resources.locator('[data-resource-panel="files"]').isVisible() && !(await resources.locator('[data-resource-panel="messages"]').isVisible()));
await resources.getByRole('button',{name:'Files',exact:true}).click();
ok('A second activation collapses the panel',await resources.locator('[data-resource-panel]:visible').count()===0);
await replyShortcut.click();
const messages = resources.getByRole('dialog',{name:'Messages',exact:true});
await messages.waitFor();
const closedAfterNavigation = await messages.evaluate(dialog => {
  const closed = new Promise(resolve => dialog.addEventListener('close', () => resolve(!dialog.isConnected), {once:true}));
  dialog.close();
  // Run the real route handler before the queued close event, without racing a frame.
  history.pushState(null, '', '#/request/PR-2026-1027/activity');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  return closed;
});
assert.ok(closedAfterNavigation, 'The previous work order must be gone when close fires');
assert.deepEqual(errors, []);
const marker = p.locator('.work-order-message-unread');
for (const id of ['PR-2026-1027','PR-2026-1060']) {
  if (id.endsWith('1060')) await p.evaluate(id => location.hash = '/request/'+id+'/activity', id);
  const trigger = p.locator('#furniture-coordination[data-ref="'+id+'"] [data-resource-toggle="messages"]');
  await trigger.waitFor();
  const incoming = await p.evaluate(id => WORTS_PRODUCT.initial(id).order.inbound[0], id);
  ok(id+' has an unread original message', await marker.isVisible() &&
    await trigger.getAttribute('aria-describedby') === await marker.getAttribute('id'));
  await trigger.click();
  await messages.waitFor();
  const body = messages.getByText(incoming.text, {exact:true});
  ok(id+' shows its real incoming message and sender once',
    await body.count()===1 && await body.isVisible() &&
    (await messages.innerText()).includes(incoming.author) &&
    !await messages.getByText('No messages about this work order.').count());
  await p.keyboard.press('Escape');
  await p.locator('#furniture-coordination [data-resource-toggle="messages"][aria-expanded="false"]:focus').waitFor();
  ok(id+' marks the opened conversation read', !await marker.isVisible() && !(await trigger.getAttribute('aria-describedby')));
  await trigger.click();
  await body.waitFor();
  await p.keyboard.press('Escape');
  await messages.waitFor({state:'hidden'});
}
const projection = await p.evaluate(() => {
  const q = {actor:'Test FRC',at:'2026-10-01T12:00:00Z',text:'Which room?',kind:'question'};
  const item = {author:q.actor,time:q.at,text:q.text};
  const thread = [q, {...q,kind:'reply',actor:'Kevin',text:'East'}];
  const order = {inbound:[item],events:[{...item,kind:'information-requested'},{...item,kind:'updated',text:'Status update'}]};
  const history = WORTS_PROCESS.messageHistory(order,thread);
  return history.length===2 && history[0]===q && history[1]===thread[1] && thread.length===2;
});
ok('Mirrored question appears once, with its original reference and separate reply',projection);
const canReopen = await p.evaluate(() => {
  const id = 'PR-2026-1060';
  const at = new Date(Number(localStorage.getItem('work-order-messages-read:'+id)) + 60000).toISOString();
  const note = {author:'FRC',time:at,text:'Please confirm the room.'};
  const display = (order,thread=[]) => {
    const el = document.createElement('div');
    el.innerHTML = WORTS_PROCESS.messageButton(id,WORTS_PROCESS.messageHistory(order,thread));
    return !el.querySelector('.work-order-message-unread').hidden;
  };
  return display({inbound:[note]}) &&
    display({events:[{...note,kind:'information-requested'}]}) &&
    display({},[{actor:'FRC',at,text:'Another question',kind:'question'}]) &&
    !display({inbound:[{...note,text:'  '}],events:[{...note,kind:'status'}]},
      [{actor:'Kevin',at,text:'My reply',kind:'reply'}]);
});
ok('Only a new incoming message or question restores the reminder', canReopen);
ok('Closing Messages while switching work orders keeps the next dialog usable',errors.length===0);
ok('No interface runtime errors',errors.length===0);
}finally{fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({checks,errors,scope:'Disposable browser context; no participant profile'},null,2));await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
