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
      paired: fields.left >= context.right && Math.abs(fields.top - context.top) < 2
    };
  });
  assert.ok(layout.fits, 'Question files and form must fit without horizontal scrolling');
  assert.ok(phone ? layout.stacked : layout.paired, 'Answer stays next to the question or below it on a phone');
}

async function pending(page, phone) {
  const activate = element => phone ? element.tap() : element.press('Enter');
  await page.goto(process.env.DEMO_URL, {waitUntil:'domcontentloaded',timeout:30000});
  for (const name of ['Continue as Kevin', 'Open PRISM Requests', 'Skip tour']) {
    await page.getByRole('button', {name, exact:true}).click();
  }
  const before = await page.evaluate(() => WORTS_PRODUCT.initial('PR-2026-1038').order.snapshot);
  await page.locator('[data-dashboard-jump="attention"]:visible').click();
  const queue = page.locator('#dashboard-orders');
  await queue.getByText('2 waiting for you').waitFor();
  const idsOnOneLine = await queue.locator('.request-card__reference').evaluateAll(async labels => {
    await document.fonts.ready;
    return labels.length === 2 && labels.every(label => {
      const range = document.createRange();
      range.selectNodeContents(label.firstChild);
      return range.getClientRects().length === 1;
    });
  });
  assert.ok(idsOnOneLine, 'Each pending reference fits on one line');
  await queue.locator('[slot="actions"] goa-button').click();
  const rows = page.locator(phone ? '.requests-card-region a' : '.requests-table-region tbody a');
  const filter = page.locator('goa-checkbox[name="requestAttention"]');
  const check = filter.getByRole('checkbox');
  const toggle = () => phone ? filter.tap() : check.press('Space');
  await filter.waitFor();
  assert.equal(await check.isChecked(), true);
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
  await form.getByRole('button',{name:'Preview',exact:true}).click();
  const preview = page.locator('.text-preview');
  await preview.waitFor();
  assert.match(await preview.textContent(), /Mark the affected desks/);
  await page.keyboard.press('Escape');
  await preview.waitFor({state:'hidden'});
  await form.locator('textarea').fill('Four workstations near the east door.');
  await form.getByRole('button', {name:'Save to outbox'}).click();
  await page.getByText('Reply saved · Awaiting delivery', {exact:true}).first().waitFor();
  await page.waitForFunction(() => {
    const box = document.querySelector('#reply-feedback')?.getBoundingClientRect();
    return box && box.height > 0 && box.top > 60 && box.bottom <= innerHeight;
  });
  assert.match(await page.locator('#activity-events').textContent(), /Message saved to outbox — not sent/);
  assert.equal(await page.locator('#activity-events').getByText('East-office-layout-notes.txt', {exact:true}).count(), 1);
  assert.deepEqual(await page.evaluate(() => WORTS_PRODUCT.initial('PR-2026-1038').order.snapshot), before);
  await page.evaluate(() => {location.hash = '/dashboard';});
  await page.locator('[data-dashboard-jump="attention"]:visible').click();
  await queue.getByText('1 waiting for you').waitFor();
  assert.doesNotMatch(await queue.innerText(), /1038/);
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
  const action = page.locator('.cmac-next');
  await action.getByRole('link', {name:'Download'}).waitFor();
  assert.match(await action.innerText(), /Kevin · CMAC/);
  await page.locator('[data-cmac-action="jump"][data-value="message"]').click();
  const messages = page.locator('#cmac-messages');
  await messages.locator('.clarification-question:focus').waitFor();
  await checkReplyLayout(messages.locator('form'), page.viewportSize().width < 500);
  const download = messages.locator('a[download="Reception.txt"]');
  await download.waitFor();
  assert.equal(await download.evaluate(async a => (await fetch(a.href)).text()), '3.4 metres');
  await messages.locator('textarea').fill('The width is 3.4 metres.');
  await messages.getByRole('button',{name:'Submit reply'}).click();
  await messages.locator('[data-sent-message]:focus').waitFor();
  assert.match(await messages.innerText(), /Message sent · Demo/);
  assert.match(await messages.locator('[data-sent-message]:focus .reply-outcome').innerText(), /FRC will review/);
  // The new thread gets focus before IndexedDB finishes restoring its files.
  await download.waitFor();
  assert.equal(await download.count(), 1);
  assert.equal(await download.evaluate(async a => (await fetch(a.href)).text()), '3.4 metres');
  assert.equal(await page.evaluate(() => FurnitureFulfilment.record('PR-2026-1060').stage), 'response');
  await page.evaluate(() => {location.hash = '/dashboard';});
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
