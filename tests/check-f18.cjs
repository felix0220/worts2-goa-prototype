const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function checkReplyLayout(form, phone) {
  await form.page().evaluate(() => document.fonts.ready);
  const layout = await form.evaluate(el => {
    const context = el.querySelector('.reply-context').getBoundingClientRect();
    const fields = el.querySelector('.reply-fields').getBoundingClientRect();
    const files = el.querySelector('.question-files');
    return {
      fits: files.scrollWidth <= files.clientWidth + 1 && el.scrollWidth <= el.clientWidth + 1,
      stacked: fields.top >= context.bottom,
      leftAligned: Math.abs(fields.left - context.left) < 2,
      dialogWidth: el.closest('dialog').getBoundingClientRect().width,
      rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
      screen: innerWidth
    };
  });
  assert.ok(layout.fits, 'Question files and form must fit without horizontal scrolling');
  assert.ok(layout.stacked && layout.leftAligned, 'Question and reply use the same column on both screens');
  assert.ok(Math.abs(layout.dialogWidth - Math.min(layout.screen,36*layout.rem)) < 2,
    'Opening a clarification keeps the same drawer width as an ordinary conversation');
  assert.ok(phone || layout.dialogWidth < layout.screen * 0.6, 'The work order remains visible beside the desktop drawer');
}

async function checkMessageDialogs(form, phone) {
  const page = form.page();
  const messages = page.getByRole('dialog', {name:'Messages', exact:true});
  const modal = page.locator('#action-modal');
  const click = control => phone ? control.tap() : control.click();
  const button = (scope, name) => scope.getByRole('button', {name, exact:true});
  const preview = button(form.locator('.question-files'), 'Preview');
  const discard = button(form, 'Discard draft');
  const reply = form.locator('textarea');

  // A dialog behind Messages still has visible text. Exercise its controls.
  await click(preview);
  assert.match(await modal.locator('.text-preview').innerText(), /Mark the affected desks/);
  if (!phone) {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      click(button(modal, 'Download'))
    ]);
    assert.equal(download.suggestedFilename(), 'East-office-layout-notes.txt');
  }
  await click(button(modal, 'Close'));
  await modal.waitFor({state:'detached'});
  await messages.waitFor();
  if (!phone) await form.locator('[data-action^="preview:"]:focus-within').waitFor();

  await click(preview);
  await modal.locator('.text-preview').waitFor();
  await page.keyboard.press('Escape');
  await modal.waitFor({state:'detached'});
  await messages.waitFor();
  await page.keyboard.press('Escape');
  await messages.waitFor({state:'hidden'});
  await click(button(page, 'Reply in Messages'));

  const draft = 'Check the east office layout.';
  await reply.fill(draft);
  await form.locator('#reply-upload input[type=file]').setInputFiles({
    name:'draft.txt', mimeType:'text/plain', buffer:Buffer.from('Draft layout notes')
  });
  const attachment = form.locator('#reply-files [data-file-operation="ready"]').filter({hasText:'draft.txt'});
  await attachment.waitFor();
  await click(discard);
  await click(button(modal, 'Keep draft'));
  await modal.waitFor({state:'detached'});
  assert.equal(await reply.inputValue(), draft);
  assert.equal(await attachment.isVisible(), true);
  if (!phone) await form.locator('[data-action="discard-reply"]:focus-within').waitFor();

  await click(discard);
  await click(button(modal, 'Discard draft'));
  await modal.waitFor({state:'detached'});
  await messages.waitFor();
  await form.locator('textarea:focus').waitFor();
  assert.equal(await reply.inputValue(), '');
  assert.equal(await form.locator('#reply-files [data-file-id]').count(), 0);
  await preview.waitFor();
  console.log('PASS Messages preview, Escape, keep and discard draft at', page.viewportSize().width);
}

async function pending(page, phone) {
  const activate = element => phone ? element.tap() : element.press('Enter');
  await page.goto(process.env.DEMO_URL, {waitUntil:'domcontentloaded',timeout:30000});
  for (const name of ['Continue as Kevin', 'Skip tour']) {
    await page.getByRole('button', {name, exact:true}).click();
  }
  const before = await page.evaluate(() => WORTS_PRODUCT.initial('PR-2026-1038').order.snapshot);
  await page.locator('[data-dashboard-jump="attention"]:visible').click();
  const queue = page.locator('#dashboard-orders');
  await queue.locator('[aria-pressed="true"][aria-label="Needs you: 2"]').waitFor();
  const idsOnOneLine = await queue.locator('.request-card__reference').evaluateAll(async labels => {
    await document.fonts.ready;
    return labels.length === 2 && labels.every(label => {
      const range = document.createRange();
      range.selectNodeContents(label.firstChild);
      return range.getClientRects().length === 1;
    });
  });
  assert.ok(idsOnOneLine, 'Each pending reference fits on one line');
  await queue.locator('.queue-head goa-button').click();
  const rows = page.locator(phone ? '.requests-card-region a' : '.requests-table-region tbody a');
  const filter = page.locator('#list-scopes [data-action="list-scope:attention"]');
  const toggle = async () => {
    const control = await filter.getAttribute('aria-pressed')==='true' ? page.locator('#list-scopes [data-action="list-scope:all"]') : filter;
    if(phone) await control.tap(); else await control.press('Space');
  };
  await filter.waitFor();
  assert.equal(await filter.getAttribute('aria-pressed'), 'true');
  assert.equal(await rows.count(), 2);
  await toggle();
  await rows.nth(2).waitFor();
  await toggle();
  await rows.nth(2).waitFor({state:'detached'});
  assert.equal(await rows.count(), 2);
  assert.match(await rows.filter({hasText:'1016'}).getAttribute('href'), /\/proposal\//);
  await activate(rows.filter({hasText:'1038'}));
  const form = page.locator('.composer');
  await form.locator('.clarification-question:focus').waitFor();
  await checkReplyLayout(form, phone);
  await checkMessageDialogs(form, phone);
  await form.locator('textarea').fill('Four workstations near the east door.');
  await form.getByRole('button', {name:'Save to outbox'}).click();
  await page.getByText('Reply saved on this device', {exact:true}).first().waitFor();
  await page.waitForFunction(() => {
    const box = document.querySelector('#reply-feedback')?.getBoundingClientRect();
    return box && box.height > 0 && box.top > 60 && box.bottom <= innerHeight;
  });
  assert.match(await page.locator('#activity-events').textContent(), /Message saved to outbox — not sent/);
  assert.equal(await page.locator('#activity-events').getByText('East-office-layout-notes.txt', {exact:true}).count(), 1);
  assert.deepEqual(await page.evaluate(() => WORTS_PRODUCT.initial('PR-2026-1038').order.snapshot), before);
  await page.evaluate(() => {location.hash = '/dashboard';});
  await page.locator('[data-dashboard-jump="attention"]:visible').click();
  await queue.locator('[aria-pressed="true"][aria-label="Needs you: 1"]').waitFor();
  assert.doesNotMatch(await queue.innerText(), /1038/);
  await page.locator('[data-dashboard-jump="active"]:visible').click();
  const savedCard = queue.locator('[data-card-reference="PR-2026-1038"]');
  await savedCard.locator('goa-badge[content="Reply saved on this device"]').waitFor();
  assert.doesNotMatch(await savedCard.innerText(), /Awaiting delivery|Messaging service/);
  await page.evaluate(() => { location.hash = '/requests'; });
  await filter.waitFor();
  if (await filter.getAttribute('aria-pressed')==='true') await toggle();
  const savedRow = rows.filter({hasText:'1038'});
  await savedRow.waitFor();
  const result = phone ? savedRow.locator('xpath=ancestor::*[@data-card-reference="PR-2026-1038"]')
    : page.locator('tr[data-reference="PR-2026-1038"]:visible');
  await result.locator('goa-badge[content="Reply saved on this device"]').waitFor();
  assert.doesNotMatch(await result.innerText(), /Awaiting delivery|Messaging service/);
  if (!phone) {
    await result.locator('.queue-expand').click();
    const context=page.locator('.queue-expanded');
    assert.match(await context.innerText(), /The furniture team has not received your reply/);
    assert.doesNotMatch(await context.innerText(), /Next action by/);
  }
  console.log('PASS Local reply status agrees across detail, My Requests and Dashboard', phone ? 'touch' : 'keyboard');
  console.log('PASS Pending filter, question preview, local outbox, unchanged receipt and pending count', phone ? 'touch' : 'keyboard');
}

async function coordinated(page) {
  await page.evaluate(async () => {
    const id = 'PR-2026-1060';
    FurnitureDemo.act(id, 'claim');
    FurnitureDemo.act(id, 'ask', {message:'How wide is the reception area?'});
    // Simulate an incoming file using the product's existing file store.
    const file = new File(['3.4 metres'], 'Reception.txt', {type:'text/plain'});
    const files = await FurnitureFulfilment.storeFiles(id, [file]);
    const demo = FurnitureDemo.get();
    demo.requests.find(r => r.id === id).thread.at(-1).files = files;
    localStorage.setItem(FurnitureDemo.key, JSON.stringify(demo));
    location.hash = '/request/' + id + '/activity';
  });
  const next = page.locator('.process-status');
  assert.equal(await next.locator('goa-badge[content="Action required from you"]').count(), 1);
  assert.match(await next.innerText(), /Next action by\s+You · CMAC/);
  assert.equal(await page.locator('[data-resource-toggle="messages"]').count(), 1);
  const shortcut = next.getByRole('button', {name:'Reply in Messages', exact:true});
  await shortcut.click();
  const messages = page.locator('#cmac-messages');
  await messages.locator('.clarification-question').waitFor();
  assert.equal(await messages.getByText('How wide is the reception area?', {exact:true}).count(), 1);
  await checkReplyLayout(messages.locator('form'), page.viewportSize().width < 500);
  const download = messages.locator('a[download="Reception.txt"]');
  await download.waitFor();
  assert.equal(await download.evaluate(async a => (await fetch(a.href)).text()), '3.4 metres');
  await messages.locator('textarea').fill('The width is 3.4 metres.');
  await messages.getByRole('button',{name:'Submit reply'}).click();
  await messages.locator('[data-sent-message]:focus').waitFor();
  assert.match(await messages.innerText(), /Message sent · Demo/);
  assert.match(await messages.locator('[data-sent-message]:focus .reply-outcome').innerText(), /FRC will review/);
  assert.match(await next.innerText(), /Furniture Request Coordinator will review your reply in the demo/);
  assert.equal(await next.locator('goa-badge[content="Action required from you"]').count(), 0);
  // The new thread gets focus before IndexedDB finishes restoring its files.
  await download.waitFor();
  assert.equal(await download.count(), 1);
  assert.equal(await download.evaluate(async a => (await fetch(a.href)).text()), '3.4 metres');
  assert.equal(await page.evaluate(() => FurnitureFulfilment.record('PR-2026-1060').stage), 'response');
  await page.evaluate(() => {location.hash = '/dashboard';});
  await page.getByRole('button',{name:'View updates',exact:true}).click();
  const recent = page.locator('.dashboard-activity');
  await recent.getByText('Message sent · Demo', {exact:true}).waitFor();
  assert.equal(await recent.getByText('Message sent · Demo', {exact:true}).count(), 1);
  const events = await recent.locator('.request-card').filter({hasText:'1060'}).allInnerTexts();
  assert.doesNotMatch(events.join(' '), /not sent/i);
  console.log('PASS Matching question file, demo response and consistent activity across surfaces');
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  try {
    for (const width of [1440,390,320]) {
      const phone = width <= 390;
      const page = await browser.newPage({viewport:{width,height:phone ? 844 : 920}, hasTouch:phone, reducedMotion:'reduce'});
      page.setDefaultTimeout(12000);
      page.on('pageerror', e => errors.push(e.message));
      await pending(page, phone);
      await coordinated(page);
      await page.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch(e => {console.error(e);process.exitCode=1;});
