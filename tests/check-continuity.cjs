// Cross-role checks for the revision. Every run uses disposable browser storage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const url = process.env.DEMO_URL;
const out = path.join(process.env.TEST_OUT,'continuity');
const button = (root,name) => root.getByRole('button',{name,exact:true});
const errors = [];
const shot = async (page,key) => {
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:path.join(out, key+'-'+page.viewportSize().width+'.png'),animations:'disabled'});
};
const fits = async (scope,desc) => {
  const result = await scope.evaluate(el=>{
    const rect = el.getBoundingClientRect();
    return {width:el.clientWidth,scroll:el.scrollWidth,left:rect.left,right:rect.right,screen:innerWidth};
  });
  assert(result.width>0 && result.scroll<=result.width+1 && result.left>=-1 && result.right<=result.screen+1,
    desc+' '+JSON.stringify(result));
};
async function inbox(page) {
  const ref = 'PR-2026-1060';
  // A quick reply can share the question's timestamp. Only independent
  // read markers keep that reply unread for the other workspace.
  await page.clock.setFixedTime(new Date('2026-12-28T20:00:00Z'));
  await page.evaluate(id=>{
    FurnitureDemo.act(id,'claim');
    FurnitureDemo.act(id,'ask',{message:'How wide is the opening under each desk?'});
    location.hash='/request/'+id+'/activity';
  },ref);
  const messages=page.getByRole('dialog',{name:'Messages',exact:true});
  await page.locator('.work-order-message-unread').waitFor();
  await button(page,'Reply in Messages').click();
  const reply=messages.locator('textarea');
  const original='I checked both desks.';
  await reply.fill(original);
  const tool=messages.locator('.manual-width');
  await messages.getByText('Compare chair widths',{exact:true}).click();
  await tool.waitFor();
  const room=tool.locator('[data-room] input');
  const width=tool.locator('[data-opening] input');
  const result=tool.locator('output');
  assert.match(await tool.locator('.chair-source').innerText(),/ST-CHR-207 · 520 mm wide/);
  await room.first().fill('Desk A');
  await width.first().fill('520.1');
  await result.first().filter({hasText:'0.1 mm wider'}).waitFor();
  const chair=tool.locator('goa-dropdown');
  await chair.getByRole('combobox').click();
  await chair.getByText(/Black mesh task chair/).first().click();
  await result.first().filter({hasText:'129.9 mm narrower'}).waitFor();
  await width.first().fill('680');
  await result.first().filter({hasText:'30 mm wider'}).waitFor();
  await button(tool,'Add opening').click();
  await room.last().fill('Desk B');
  await width.last().fill('630');
  await result.last().filter({hasText:'20 mm narrower'}).waitFor();
  assert.equal(await reply.inputValue(),original);
  await chair.getByRole('combobox').click();
  await chair.getByText(/Upholstered task chair/).first().click();
  await result.last().filter({hasText:'10 mm narrower'}).waitFor();
  assert.match(await result.first().innerText(),/40 mm wider/);
  await width.last().fill('640');
  await result.last().filter({hasText:'Same width'}).waitFor();
  await width.last().fill('-1');
  await button(tool,'Add widths to reply').click();
  assert.equal(await reply.inputValue(),original);
  await tool.locator('.width-note').filter({hasText:'positive width'}).waitFor();
  await width.last().fill('630');
  await result.last().filter({hasText:'10 mm narrower'}).waitFor();
  assert.doesNotMatch(await tool.locator('.width-note').innerText(),/positive width/);
  await tool.evaluate(el=>el.scrollIntoView({block:'center'}));
  await fits(tool,'Width comparison');
  await fits(tool.locator('.opening-measure').last(),'Desk B');
  await shot(page,'compare');
  await button(tool,'Add widths to reply').click();
  const text = original+'\nDesk A · clear width 680 mm\nDesk B · clear width 630 mm';
  await page.waitForFunction(value=>document.querySelector('goa-textarea[name="message-note"]').dataset.currentValue===value,text,{timeout:3000});
  assert.equal(await reply.inputValue(),text);
  await button(messages,'Activity').click();
  await button(messages,'Conversation').click();
  assert.equal(await reply.inputValue(),text);
  assert.equal(await page.evaluate(id=>FurnitureFulfilment.record(id).stage,ref),'information');
  await button(messages,'Submit reply').click();
  await messages.locator('[data-sent-message]:focus').waitFor();
  assert.equal(await page.evaluate(id=>FurnitureFulfilment.record(id).thread.at(-1).text,ref),text);
  assert((await messages.locator('[data-sent-message]').last().innerText()).includes(text),
    'CMAC should see each desk on its own line');
  assert.equal(await page.locator('.work-order-message-unread:visible').count(),0);
  const staff=await page.context().newPage();
  staff.on('pageerror',e=>errors.push(e.message));
  staff.setDefaultTimeout(7000);
  await staff.goto(url+'frc.html');
  await button(staff,'Continue as Jordan Bennett').click();
  await staff.evaluate(id=>location.hash='/request/'+id,ref);
  await staff.locator('.staff-order').waitFor();
  assert(await staff.locator('.work-order-message-unread').isVisible(),
    'The requester reading the question must not mark the staff reply as read');
  await button(staff,'Messages').click();
  const thread=staff.getByRole('dialog',{name:'Messages',exact:true});
  await thread.getByText(/Desk B · clear width 630 mm/).first().waitFor();
  assert.doesNotMatch(await thread.innerText(),/mm narrower|mm wider|fits under/);
  assert((await thread.locator('.furniture-thread li:visible').filter({hasText:'Desk B'}).last().innerText()).includes(text),
    'FRC should see each desk on its own line');
  await staff.keyboard.press('Escape');
  await thread.waitFor({state:'hidden'});
  assert.equal(await staff.locator('.work-order-message-unread:visible').count(),0);
  await staff.close();
  console.log('PASS Manual chair comparison, two openings, switching chairs, neutral equality, invalid width, explicit plain-text sharing and separate read states',page.viewportSize().width);
}
async function scanAndInspect(page) {
  await page.evaluate(()=>{
    FurnitureFulfilment.installSamples();
    location.hash='/requests';
  });
  await page.reload();
  const stage = page.locator('.request-filters ~ * .queue-stage:visible').first();
  await stage.waitFor();
  const oldWidth = page.viewportSize().width;
  // Exercise the real queue cell, not just the page's scrollWidth. A long
  // label can collide with Updated while the entire table still fits.
  const widths = oldWidth===1440 ? [1440,1240,1080,768] : [oldWidth];
  for (const width of widths) {
    await page.setViewportSize({width,height:840});
    await stage.waitFor();
    // The wide grid and compact rows exchange places at this breakpoint.
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
    const label = 'Awaiting confirmation from the receiving site and the furniture coordinator for a replacement chair, delivery of the missing table and follow-up inspection';
    await stage.evaluate((el,value)=>{
      const state=WORTS_REQUEST_STATUS.forReference(el.dataset.f02Ref);
      const test=document.createElement('template');
      test.innerHTML=WORTS_REQUEST_STATUS.compactStage({...state,status:value});
      el.replaceChildren(...test.content.firstElementChild.childNodes);
    },label);
    const visible = stage.locator('worts-queue-label[data-wrap] > span').first();
    await visible.waitFor();
    assert.equal(await visible.innerText(),label);
    await fits(visible,'Wrapped status');
    assert(await visible.evaluate(el=>{
      const text=el.getBoundingClientRect();
      const cell=el.closest('td,.queue-card-foot').getBoundingClientRect();
      return cell.left-1<=text.left && text.right<=cell.right+1 && text.bottom<=cell.bottom+1;
    }),'A long stage stays inside its cell at '+width);
  }
  await page.setViewportSize({width:oldWidth,height:620});
  const rows=page.locator(oldWidth>=1200?'[data-request-row]:visible':'.queue-mobile:visible');
  const last=rows.last();
  await last.locator('.queue-expand').click();
  const lastLink=last.locator('a').first();
  await lastLink.scrollIntoViewIfNeeded();
  const ref=await last.evaluate(n=>n.dataset.reference||n.dataset.cardReference);
  // Playwright can scroll again between scrollIntoViewIfNeeded and click.
  // Compare the actual activation point, including the workspace's top inset.
  await lastLink.evaluate(link=>link.addEventListener('click',()=>{
    window.clickedQueueY=link.getBoundingClientRect().top;
  },{capture:true,once:true}));
  await lastLink.click();
  const top=await page.evaluate(()=>window.clickedQueueY);
  assert(Number.isFinite(top));
  await page.locator('.work-order-process').waitFor();
  await page.goBack();
  await page.locator('[data-request-row] a:focus,.queue-mobile a:focus').first().waitFor();
  assert.equal(await last.evaluate(n=>n.dataset.reference||n.dataset.cardReference),ref);
  assert.equal(await last.locator('.queue-expand').getAttribute('aria-expanded'),'true');
  await page.waitForFunction(y=>{
    const focused=document.querySelector('[data-request-row] a:focus,.queue-mobile a:focus');
    return focused && Math.abs(focused.getBoundingClientRect().top-y)<5;
  },top);
  assert(await lastLink.evaluate(el=>el.matches(':focus')),'The original link should regain keyboard focus');
  await page.setViewportSize({width:oldWidth,height:840});
  await page.evaluate(()=>location.hash='/request/PR-2026-1027/activity');
  await page.locator('[data-process-record="costed"]:visible .estimate-brief').waitFor();
  await button(page,'Messages').click();
  const proposal=page.locator('.work-order-messages[open] .message-proposal');
  await proposal.locator('summary').click();
  const split=proposal.locator('.estimate-brief');
  await split.waitFor();
  assert.equal(await split.locator('.focus-amount').innerText(),await page.locator('[data-process-record="costed"] .focus-amount').innerText());
  for(const value of ['No charge','$6,500.00','$780.00','$7,280.00']) assert((await split.innerText()).includes(value));
  await fits(split,'Message estimate');
  await proposal.locator('summary').evaluate(el=>el.scrollIntoView({block:'start'}));
  await shot(page,'message-estimate');
  await page.keyboard.press('Escape');
  await page.locator('.work-order-messages[open]').waitFor({state:'detached'});
  // Exercise the first controls offered by the route, without waiting for a second render.
  const early=await page.evaluate(()=>new Promise(resolve=>{
    window.addEventListener('hashchange',()=>{
      document.querySelector('[data-process-open="tender"]')?.click();
      document.querySelector('[data-resource-toggle="messages"]')?.click();
      requestAnimationFrame(()=>requestAnimationFrame(()=>resolve([
        document.querySelector('[data-process-open][aria-selected="true"]')?.dataset.processOpen,
        !!document.querySelector('.work-order-messages[open]')
      ])));
    },{once:true});
    location.hash='/request/CMAC-2026-2104/activity';
  }));
  assert.deepEqual(early,['tender',true],'The first two interactions must survive the initial work order render');
  await page.keyboard.press('Escape');
  await page.locator('.work-order-messages[open]').waitFor({state:'hidden'});
  await button(page,'Back to current step').click();
  const current=page.locator('[data-process-open="closed"][aria-current="step"]');
  await current.waitFor();
  const shortcut=button(page,'Messages');
  await shortcut.waitFor();
  const original=await shortcut.boundingBox();
  await page.locator('[data-process-open="tender"]').click();
  await page.locator('[data-process-record="tender"]:visible').waitFor();
  assert.equal(await current.getAttribute('aria-selected'),'false');
  assert.equal(await current.getAttribute('aria-current'),'step');
  const viewed=await shortcut.boundingBox();
  assert(Math.abs(original.x-viewed.x)<1,'Messages must keep its position when inspecting a previous step');
  await shortcut.click();
  const dialog=page.getByRole('dialog',{name:'Messages',exact:true});
  await button(dialog,'Activity').click();
  await dialog.locator('[id$="-activity"]:visible').waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  await button(page,'Back to current step').click();
  assert.equal(await current.getAttribute('aria-selected'),'true');
  await page.locator('[data-process-record="closed"]:visible').waitFor();
  console.log('PASS Queue stage stays within the cell. Closure, historical step and Messages remain independent at',oldWidth);
}
async function resumeLegacyDraft(page) {
  const draftID = 'DRAFT-2026-001';
  const original = await page.evaluate(id=>WORTS_PRODUCT.initial(id).draft,draftID);
  assert.equal(original.inventorySelections,undefined);
  await page.evaluate(id=>location.hash='/draft/'+id+'/2',draftID);
  await page.locator('[data-action="continue"]:visible').first().click();
  await page.locator('[data-validation-summary]').waitFor();
  assert(!await page.locator('#field-item').getAttribute('error'));
  assert.equal(await page.locator('[data-action="error:quantity"]').count(),0);
  const preserved = await page.evaluate(id=>{
    const draft=JSON.parse(localStorage.getItem(WORTS_PRODUCT.key)).records[id].draft;
    return [draft.item,draft.quantity,draft.files,draft.inventorySelections??null];
  },draftID);
  assert.deepEqual(preserved,[original.item,original.quantity,original.files,null]);
  const defaults=await page.evaluate(()=>{
    const inspect=request=>{
      const template=document.createElement('template');
      template.innerHTML=WORTS_WIDTHS.render(request);
      return template.content.querySelector('.chair-source')?.textContent || '';
    };
    return [
      inspect({facts:{item:'Meeting table'}}),
      inspect({facts:{item:'Chair'}}),
      inspect({facts:{item:'Chair'},preference:'ST-CHR-207',preferenceSnapshot:{id:'ST-CHR-207',name:'Visitor chair',width:535}}),
      inspect({proposal:{lines:[{name:'One chair',width:540},{name:'Other chair',width:625}]}})
    ];
  });
  assert.deepEqual(defaults,['','Choose the chair you want to compare.','Request · ST-CHR-207 · 535 mm wide','Choose the chair you want to compare.']);
  console.log('PASS Old draft keeps its typed quantity. Only a single recorded chair is preselected. Stored dimensions take precedence over current inventory.');
}
async function journey(browser,width) {
  const context=await browser.newContext({viewport:{width,height:width>600?920:812},hasTouch:width<600,reducedMotion:'reduce',timezoneId:'America/Edmonton'});
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(6000);
  try {
    await page.goto(url);
    for(const name of ['Continue as Kevin','Skip tour'])await button(page,name).click();
    await button(page,'Create Work Order').first().waitFor();
    await inbox(page);
    await scanAndInspect(page);
    await resumeLegacyDraft(page);
  } catch(error) {
    for(const [i,p] of page.context().pages().entries()) await shot(p,'error-'+i).catch(()=>{});
    throw error;
  } finally { await page.context().close(); }
}

(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch();
  try {
    for (const width of [1440,390,320]) await journey(browser,width);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e,errors);process.exitCode=1;});
