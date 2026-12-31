const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const out = process.env.CMAC_TEST_OUT || path.resolve(__dirname, '../test-results/workflows');
fs.mkdirSync(out, { recursive: true });
const checks = [], errors = [];
const origin = process.env.DEMO_URL || 'http://127.0.0.1:8911/';
const check = (name, value) => { assert.ok(value, name); checks.push(name); console.log('PASS', name); };
const listen = p => p.on('pageerror', e => errors.push(e.message));
async function signIn(p, staff = false) {
  await p.goto(origin + (staff ? 'frc.html' : ''));
  await p.getByRole('button', {name: staff ? 'Continue as Jordan Bennett' : 'Continue as Kevin', exact: true}).click();
  if (!staff) {
    await p.getByRole('button', {name: 'Skip tour', exact: true}).click();
  }
  await p.locator('#main h1,#main goa-text[as="h1"]').first().waitFor();
}
async function open(p, id) { await p.evaluate(id => location.hash = '/request/' + id + '/activity', id); await p.locator('#furniture-coordination[data-ref="' + id + '"]').waitFor(); }
async function input(form, name, value) { const host = form.locator('goa-input[name="' + name + '"],goa-textarea[name="' + name + '"]'); await host.locator('input,textarea').fill(String(value)); }
async function select(form, name, value) { const host=form.locator('goa-dropdown[name="'+name+'"]'); const label=await host.locator('goa-dropdown-item[value="'+value+'"]').getAttribute('label'); await host.getByRole('combobox').click(); await host.getByText(label,{exact:true}).click(); }

async function shot(p, name) { await p.screenshot({ path: path.join(out, name + '.png') }); }
async function openHistoryPanel(p, key) {
  const panel = p.locator('[data-history-panel="' + key + '"]');
  const milestone = await panel.evaluate(node => node.closest('[data-process-record]')?.dataset.processRecord);
  if (milestone) await p.locator('[data-process-open="' + milestone + '"]').click();
  const resource = panel.locator(':scope > summary');
  if (!await resource.isVisible()) await p.locator('[data-process-open="reported"]').click();
  if (await panel.getAttribute('open') !== null) return;
  await resource.click();
}
async function expand(p, heading) {
  const host = p.locator('goa-details[heading="' + heading + '"]');
  const key = await host.evaluate(node => node.closest('[data-history-panel]')?.dataset.historyPanel);
  const milestone = await host.evaluate(node => node.closest('[data-process-record]')?.dataset.processRecord);
  if (key) await openHistoryPanel(p, key);
  else if (milestone) await p.locator('[data-process-open="' + milestone + '"]').click();
  else if (!await host.isVisible() && await host.locator('xpath=ancestor::*[@data-resource-panel="details"]').count()) {
    await p.locator('[data-process-open="reported"]').click();
  }
  await host.locator('summary').filter({ hasText: heading }).click();
  return host.locator('form');
}
async function receipt(p, accepted, damaged, file = false) {
  await p.locator('.cmac-next').getByRole('button', { name: 'Confirm receipt', exact: true }).click();
  const form = p.locator('[data-history-panel="delivery"] .cmac-delivery form').first();
  await input(form, 'receipt-date', new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' }));
  await input(form, 'accepted-ST-CHR-122', accepted);
  await input(form, 'damaged-ST-CHR-122', damaged);
  const reported=Number(await form.locator('[data-receipt-line="ST-CHR-122"]').getAttribute('data-reported'));
  await form.locator('.receiving-balance').filter({hasText:accepted+' accepted · '+damaged+' damaged · '+(reported-accepted-damaged)+' missing'}).waitFor();
  const note = form.locator('goa-form-item:has(goa-textarea[name="receipt-note"])');
  check('Receiving preview uses this delivery and flags evidence only for a discrepancy',
    (await note.getAttribute('requirement')==='required') === (Number(accepted)!==reported));
  await input(form, 'receipt-note', damaged ? 'One chair has a broken caster; replacement required.' : 'All reported chairs checked at the receiving site.');
  await input(form, 'proof-person', 'Taylor Singh');
  await input(form, 'proof-source', 'Site confirmation email, 23 November');
  if (file) await form.locator('input[type="file"]').setInputFiles({ name: 'receipt-proof.txt', mimeType: 'text/plain', buffer: Buffer.from('Receiving site accepted the chairs. Work-order-specific proof.') });
  await form.getByRole('button', { name: 'Confirm receipt', exact: true }).click();
  await p.locator('.cmac-delivery goa-callout[heading="Receiving-site confirmation"]').last().waitFor();
}
async function share(p, kind, name, email) {
  let form;
  if (kind === 'proposal') {
    await openHistoryPanel(p, 'proposal');
    await p.getByRole('button', { name: 'Share with client', exact: true }).click();
    form = p.locator('#cmac-proposal-sharing');
    const contact = await p.evaluate(name => FurnitureDemo.proposalRecipients.find(item => item.name === name), name);
    await form.locator('goa-checkbox[name="' + contact.id + '"] .f04-contact-name').click();
  } else {
    form = await expand(p, 'Request information or a delivery update');
    await select(form, 'handoff-kind', kind);
    await input(form, 'handoff-recipient', name);
    await input(form, 'handoff-email', email);
  }
  await input(form, 'handoff-note', 'Please provide the requested decision or update.');
  await form.getByRole('button', { name: kind === 'proposal' ? 'Create proposal links' : 'Create response link' }).click();
  const responseLinks = p.locator('.cmac-external [data-f04-handoff]').filter({ hasText: name }).getByRole('link', { name: 'Open response form', exact: true });
  await responseLinks.last().waitFor();
  return responseLinks.last().getAttribute('href');
}
async function verifyProposalCoverage(requester, coordinator) {
  const orders = await requester.evaluate(() => {
    const records = JSON.parse(localStorage.getItem(WORTS_PRODUCT.key)).records;
    return Object.values(records).flatMap(({ order }) => {
      const proposal = WORTS_PRICING.forOrder(order);
      if (!proposal) return [];
      return [{
        id: order.reference,
        coordinated: !!FurnitureFulfilment.record(order.reference)?.proposals.length,
        lines: proposal.lines.map(line => ({
          title: line.quantity + ' × ' + line.name,
          image: line.image?.src || (line.photo ? 'assets/' + line.photo + '.jpg' : null),
          match: line.matchNote?.trim() || 'No matching or suitability note was supplied.'
        }))
      }];
    });
  });
  assert.ok(orders.some(order => order.coordinated) && orders.some(order => !order.coordinated));
  for (const { id, coordinated, lines } of orders) {
    const tab = coordinated ? 'activity' : 'proposal';
    await requester.goto(origin + 'requester.html#/request/' + id + '/' + tab);
    await requester.waitForFunction(ref => WORTS_PRODUCT.ref === ref, id);
    const region = requester.locator(coordinated ? '.cmac-record .f03-proposal' : '.proposal-layout .f03-proposal');
    await region.waitFor({state:'attached'});
    const cards = region.locator('article.furniture-line');
    assert.equal(await cards.count(), lines.length, id);
    for (const [i, expected] of lines.entries()) {
      const card = cards.nth(i);
      assert.equal(await card.getByRole('heading', { level: 3, includeHidden: true, name: expected.title, exact: true }).count(), 1, id);
      assert.equal(await card.locator('img').evaluateAll(imgs => imgs[0]?.getAttribute('src') ?? null), expected.image, id);
      assert.equal(await card.getByText('No image shown', { exact: true }).count(), expected.image ? 0 : 1, id);
      assert.ok((await card.locator('.furniture-line-info .furniture-copy').textContent()).includes(expected.match), id);
    }
    if (coordinated) {
      await open(coordinator, id);
      const staffView = coordinator.locator('#furniture-coordination .f03-proposal');
      await staffView.waitFor({state:'attached'});
      const content = el => Array.from(el.querySelectorAll('dt,dd,.furniture-copy,img,h3,goa-text[as="h3"]'), node =>
        node.getAttribute('src') || node.textContent.trim());
      assert.deepEqual(await staffView.evaluate(content), await region.evaluate(content), id);
    }
    check('Shared F03 proposal uses the items and evidence for ' + id, true);
  }
}
async function flow(b) {
  const c = await b.newContext({ viewport: { width: 1440, height: 1000 } }), p = await c.newPage(); listen(p);
  await signIn(p);
  check('CMAC opens directly without a role switch controller, Client inbox or iframe', await p.locator('#demo-options,iframe').count() === 0);
  const original = await p.evaluate(() => ({ furniture: localStorage.getItem(FurnitureDemo.key), native: localStorage.getItem(WORTS_PRODUCT.key) }));
  await p.evaluate(() => FurnitureFulfilment.installSamples()); await p.reload();
  const preserve = await p.evaluate(original => {
    const old = JSON.parse(original.furniture), current = FurnitureDemo.get();
    const native = JSON.parse(original.native), next = JSON.parse(localStorage.getItem(WORTS_PRODUCT.key));
    return old.requests.every(r => JSON.stringify(r) === JSON.stringify(current.requests.find(x => x.id === r.id))) && Object.entries(native.records).every(([id, r]) => JSON.stringify(r) === JSON.stringify(next.records[id]));
  }, original);
  check('Loading optional examples preserves all existing native and furniture records', preserve);
  const once = await p.evaluate(() => JSON.stringify(FurnitureDemo.get())); await p.evaluate(() => FurnitureFulfilment.installSamples());
  check('Loading examples twice does not overwrite or duplicate any furniture record', once === await p.evaluate(() => JSON.stringify(FurnitureDemo.get())));
  check('Dashboard counts a dated closure from the coordination record',await p.getByRole('button',{name:/Closed: 1\. This month/}).count()===1);
  const receiptCard = p.locator('#dashboard-orders [data-card-reference="CMAC-2026-2102"]');
  check('Dashboard shows an unrecorded handler for the fulfilment sample', (await receiptCard.innerText()).includes('Handler not recorded'));
  await shot(p, 'after-dashboard-1440');
  await open(p, 'CMAC-2026-2102'); await shot(p, 'after-detail-1440');
  check('Receipt detail agrees with Dashboard and distinguishes the CMAC next actor',
    (await p.locator('.process-status').innerText()).includes('Handler not recorded') &&
    await p.locator('.process-status .f02-next-actor').innerText() === 'You · CMAC');
  check('Current stage leads the page: status panel with next action, eight milestones and eight records', await p.locator('.process-status .process-now-next .cmac-next').count() === 1 && (await p.locator('.process-tile-name').allTextContents()).join() === 'Request,Cost,Tender,Clearance,Delivery,Verification,Claim,Closure' &&
    (await p.locator('.process-tile').evaluateAll(nodes=>nodes.map(n=>n.dataset.recordName))).join() === 'Reported,Costed,Tender,Cleared to start,Work done,Verified,Claimed,Closed' && await p.locator('[data-process-record]').count() === 8);
  for (const [key, headings] of [['details',['Request Summary']],['messages',['Messages','Activity']],['files',['Documents and evidence']]]) {
    await p.locator(key === 'details' ? '[data-process-open="reported"]' : `[data-resource-toggle="${key}"]`).click();
    for (const h of headings) {
      if (h === 'Activity') {
        await p.getByRole('button',{name:'Activity',exact:true}).click();
        check('The selected Activity view shows a dated update', await p.locator('.work-order-messages [id$="-activity"] .furniture-thread li time:visible').first().isVisible());
        check('Message views switch without leaving the order', !(await p.locator('[data-stream="conversation"]').getAttribute('aria-pressed') === 'true'));
      }
      check('Detail preserves ' + h, await p.getByRole('heading', {name:h,exact:true}).isVisible());
    }
    if (key === 'messages') await p.getByRole('dialog', {name:'Messages',exact:true}).getByRole('button',{name:'Close',exact:true}).click();
  }
  check('Timeline opens with the underlying delivery details collapsed',
    !await p.getByRole('heading',{name:'Delivery and receipt',exact:true}).isVisible());
  check('Request submitted does not contain controls for later events',
    await p.locator('.request-history > ol > li').filter({
      has: p.getByRole('heading', { name: 'Request submitted', exact: true, includeHidden: true })
    }).locator('details').count() === 0);
  check('A recorded sourcing decision has no duplicate details panel',
    await p.locator('.request-history > ol > li').filter({
      has: p.getByRole('heading', { name: 'Sourcing decision recorded', exact: true, includeHidden: true })
    }).locator('details').count() === 0);
  check('The sample proposal names its recorded coordinator',
    (await p.locator('.request-history > ol > li').filter({
      has: p.getByRole('heading', { name: 'Furniture proposal prepared', exact: true, includeHidden: true })
    }).innerText()).includes('Joy · Furniture Coordinator'));
  await openHistoryPanel(p, 'delivery');
  await p.getByRole('heading',{name:'Delivery and receipt',exact:true}).waitFor();
  check('Detail preserves Delivery and receipt',await p.getByRole('heading',{name:'Delivery and receipt',exact:true}).isVisible());
  await receipt(p, 3, 1, true);
  check('Damage creates an open issue and does not close the request', await p.evaluate(() => FurnitureFulfilment.summary(FurnitureFulfilment.record('CMAC-2026-2102'))[0].outstanding === 1 && !FurnitureFulfilment.data(FurnitureFulfilment.record('CMAC-2026-2102')).closure));
  await p.reload(); await p.locator('[data-resource-toggle="files"]').click(); await p.locator('[data-resource-panel="files"] [data-evidence-status]').filter({ hasText: 'Available' }).first().waitFor();
  check('Actual proof bytes restore and remain downloadable after reload', await p.locator('[data-evidence-controls] a[download="receipt-proof.txt"]').count() >= 1);
  const fileURL = await p.locator('[data-evidence-controls] a[download="receipt-proof.txt"]').first().getAttribute('href');
  check('Restored file has its original bytes', await p.evaluate(async url => (await (await fetch(url)).text()).includes('Work-order-specific proof'), fileURL));
  check('The status reports the exception once. Verification keeps all three counts',
    (await p.locator('.process-status').innerText()).includes('1 chair damaged') &&
    (await p.locator('[data-process-record="verified"]').innerText()).includes('3 accepted · 1 damaged · 0 missing'));
  await shot(p, 'after-receipt-with-issue');
  await p.locator('[data-process-open="verified"]').click();
  const history = p.locator('[data-process-record="verified"] .request-history');
  check('One work-order timeline records receipt and damage with supporting evidence',
    await history.count() === 1 &&
    await history.getByRole('heading', { name: 'Receiving-site confirmation recorded', exact: true }).count() === 1 &&
    await history.getByRole('heading', { name: 'Delivery issue recorded', exact: true }).count() === 1 &&
    await history.locator('a[download="receipt-proof.txt"]').count() > 0);
  await history.screenshot({ path: path.join(out, 'request-history-desktop.png') });
  const desktopViewport = p.viewportSize();
  await p.setViewportSize({ width: 390, height: 844 });
  check('Request history fits a phone viewport', await history.evaluate(node =>
    node.scrollWidth <= node.clientWidth + 1 && node.getBoundingClientRect().right <= innerWidth));
  await history.screenshot({ path: path.join(out, 'request-history-phone.png') });
  await p.setViewportSize(desktopViewport);
  await openHistoryPanel(p, 'issues');
  check('Opening an issue reveals its details within the recorded event',
    await history.locator('li').filter({
      has: p.getByRole('heading', { name: 'Delivery issue recorded', exact: true })
    }).getByRole('heading', { name: 'Delivery issues', exact: true }).isVisible());
  const vendorURL = await share(p, 'delivery', 'Warehouse contact', 'warehouse@example.test');
  const vendor = await c.newPage(); listen(vendor); await vendor.goto(vendorURL);
  check('Vendor opens only a single-purpose external form', await vendor.getByRole('heading', { name: 'Report a delivery' }).count() === 1 && await vendor.locator('goa-work-side-menu,#demo-signin').count() === 0);
  let form = vendor.locator('form');
  await input(form, 'external-person', 'Warehouse contact');
  await input(form, 'external-date', new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' }));
  await input(form, 'external-quantity-ST-CHR-122', '2');
  await input(form, 'external-source', 'REPLACEMENT-DELIVERY-1');
  await input(form, 'external-note', 'Replacement chair delivered.');
  await vendor.getByRole('button', { name: 'Submit response' }).click();
  await form.locator('.cmac-form-feedback').filter({ hasText: 'exceed' }).waitFor();
  check('External vendor cannot over-report the outstanding replacement quantity', true);
  await input(form, 'external-quantity-ST-CHR-122', '1');
  await vendor.getByRole('button', { name: 'Submit response' }).click();
  await vendor.getByRole('heading', { name: 'Response received', exact: true }).waitFor();
  await p.reload(); await p.locator('.cmac-next').getByRole('button', { name: 'Confirm receipt' }).waitFor();
  check('External delivery response returns to the same CMAC work order', await p.getByText('REPLACEMENT-DELIVERY-1', { exact: false }).count() > 0);
  await receipt(p, 1, 0);
  check('Replacement delivery brings accepted quantity to four without double counting', await p.evaluate(() => FurnitureFulfilment.summary(FurnitureFulfilment.record('CMAC-2026-2102'))[0].accepted === 4));
  form = await expand(p, 'Confirm this issue is resolved'); await input(form, 'proof-person', 'Taylor Singh'); await input(form, 'proof-source', 'Replacement checked by receiving site'); await input(form, 'resolve-note', 'Replacement is acceptable.');
  await form.getByRole('button', { name: 'Confirm resolution' }).click();
  await p.locator('goa-badge[content="Resolved"]').waitFor();
  check('CMAC records resolution but does not invent coordinator closure or payment', await p.evaluate(() => !FurnitureFulfilment.data(FurnitureFulfilment.record('CMAC-2026-2102')).closure && FurnitureFulfilment.state(FurnitureFulfilment.record('CMAC-2026-2102')).label.includes('Closure pending')));
  check('Accepted recycled items stay at Verified until a closure is recorded', await p.locator('.process-tile.is-current').getAttribute('data-process-open') === 'verified');
  await open(p, 'CMAC-2026-2103');
  check('An unconfirmed handoff stays at pending clearance despite the original Fulfilling stage',
    await p.locator('[data-process-open="clearance"].is-current[aria-selected="true"]').count() === 1 &&
    (await p.locator('[data-process-record="clearance"]').innerText()).includes('No clearance has been recorded.') &&
    await p.locator('.work-order-process').getAttribute('data-process-current') === '4');
  await openHistoryPanel(p, 'arrangements');
  await openHistoryPanel(p, 'settlement');
  check('Mixed request clearly waits for purchasing authorisation and has no payment confirmation', (await p.locator('#main').innerText()).includes('purchasing authorisation') && (await p.locator('#main').innerText()).includes('No payment confirmation recorded'));
  const guard = await p.evaluate(() => { try { FurnitureFulfilment.share('CMAC-2026-2103', { revision: 0, kind: 'delivery', recipient: 'Vendor', email: 'vendor@example.test' }); return false; } catch(e) { return /arrangements/.test(e.message); } });
  check('Purchasing authorisation pending cannot be bypassed by an external delivery link', guard);
  await open(p, 'CMAC-2026-2106');
  await openHistoryPanel(p, 'settlement');
  check('Invoice receipt remains distinct from payment and shows a dated source', (await p.locator('#main').innerText()).includes('SAMPLE-INV-2106') && (await p.locator('#main').innerText()).includes('No payment confirmation recorded'));
  await p.locator('[data-process-open="reported"]').click();
  const inspection = await p.locator('[data-process-announcement]').textContent();
  check('Milestone status announces both the viewed step and the actual current step',
    inspection.startsWith('Viewing Request. Current milestone: ') &&
    inspection.includes(await p.locator('.process-tile.is-current .process-tile-name').innerText()));
  await open(p, 'CMAC-2026-2104');
  check('Opening a different work order removes the previous milestone announcement',
    !(await p.locator('#announcer').textContent()).includes(inspection) &&
    !(await p.locator('[data-process-announcement]').textContent()).includes(inspection));
  const closedMilestone = p.locator('[data-process-record="closed"]');
  check('Recorded closure appears in Closed without a second history section',
    await closedMilestone.getByRole('heading', { name: 'Work order closed', exact: true }).count() === 1 &&
    (await closedMilestone.innerText()).includes('Sample coordinator closure record') &&
    await p.getByRole('heading', { name: 'Request history', exact: true }).count() === 0);
  check('Closed example is read-only and retains closure source', await p.locator('.cmac-form').count() === 0 && (await p.locator('#main').innerText()).includes('Sample coordinator closure record'));
  await shot(p, 'after-closed');
  await open(p, 'PR-2026-1027');await shot(p,'after-original-detail-1440');
  const costed = p.locator('[data-process-record="costed"] .request-history');
  check('A historical proposal share without a response link has no link controls',
    await costed.locator(':scope > ol > li').filter({
      has: p.getByRole('heading', { name: 'Proposal shared', exact: true })
    }).locator('details').count() === 0 &&
    await costed.locator('goa-details[heading="Request information or a delivery update"]').count() === 0);
  const proposalEntry = costed.locator(':scope > ol > li').filter({
    has: p.getByRole('heading', { name: 'Furniture proposal prepared', exact: true, includeHidden: true })
  });
  check('The current proposal expands within its own timeline entry',
    await proposalEntry.locator('[data-history-panel="proposal"]').count() === 1 &&
    !await proposalEntry.getByRole('button', { name: 'Share with client', exact: true }).isVisible());
  check('Proposal history attributes the original version to its recorded preparer',
    (await proposalEntry.innerText()).includes('Joy'));
  await openHistoryPanel(p, 'proposal');
  const proposalForm = p.locator('#cmac-proposal-sharing');
  const shareDialog = p.getByRole('dialog', { name: 'Share proposal with client' });
  await shareDialog.waitFor({ state: 'hidden' });
  await p.getByRole('button', { name: 'Share with client', exact: true }).click();
  await shareDialog.waitFor();
  await proposalForm.getByRole('button', { name:/close/i }).click();
  await shareDialog.waitFor({ state: 'hidden' });
  await p.getByRole('button', { name: 'Share with client', exact: true }).click();
  await shareDialog.waitFor();
  await p.keyboard.press('Escape');
  await shareDialog.waitFor({ state: 'hidden' });
  await p.getByRole('button', { name: 'Share with client', exact: true }).click();
  await shareDialog.waitFor();
  await proposalForm.getByRole('button', { name: 'Cancel', exact: true }).click();
  await shareDialog.waitFor({ state: 'hidden' });
  await p.getByRole('button', { name: 'Share with client', exact: true }).click();
  await shareDialog.waitFor();
  for (const width of [1440, 390, 320]) {
    await p.setViewportSize({ width, height: 1000 });
    const recipients = proposalForm.locator('goa-checkbox');
    check('Recipient names and emails have separate, spaced lines at ' + width,
      await recipients.evaluateAll(labels => labels.length > 0 && labels.every(label => {
        const name = label.querySelector('.f04-contact-name').getBoundingClientRect();
        const email = label.querySelector('.f04-contact-email').getBoundingClientRect();
        return name.height > 0 && email.height > 0 && email.top >= name.bottom + 3 &&
          email.right <= document.documentElement.clientWidth &&
          email.bottom <= label.closest('form').querySelector('.f04-share-document').getBoundingClientRect().top &&
          email.bottom <= label.closest('form').querySelector('goa-textarea').getBoundingClientRect().top;
      })));
    if (width < 500) check('The mobile menu is below the share drawer at ' + width,
      await p.evaluate(()=>document.elementFromPoint(32,40)?.id==='cmac-proposal-sharing'));
    await shareDialog.screenshot({ path: path.join(out, 'proposal-recipients-' + width + '.png') });
  }
  await p.setViewportSize({ width: 1440, height: 1000 });
  await proposalForm.getByRole('button', { name: 'Create proposal links' }).click();
  await proposalForm.getByRole('alert').getByText('Select a client from the permitted demo contacts.').waitFor();
  check('Proposal links require selection from the permitted demo contacts', true);
  await proposalForm.locator('goa-checkbox[name="cameron"]').getByRole('checkbox').press('Space');
  check('Selecting a client clears the validation message', !await proposalForm.getByRole('alert').isVisible());
  await input(proposalForm, 'handoff-note', 'Please review this proposal.');
  const popupEvent = p.waitForEvent('popup');
  await proposalForm.getByRole('button', { name: 'Preview proposal PDF' }).click();
  const pdfView = await popupEvent;
  await pdfView.getByRole('heading', { name: 'Furniture proposal', exact: true }).waitFor();
  check('The preview icon opens the selected proposal PDF for the chosen recipient',
    await pdfView.getByText('Cameron Brooks', { exact: true }).count() === 1 &&
    await pdfView.getByText('PR-2026-1027', { exact: true }).count() >= 1 &&
    await pdfView.getByText('Please review this proposal.', { exact: true }).count() === 0);
  check('The print document itemizes the proposal without repeating the email message',
    await pdfView.getByRole('table').getByText('Estimated delivery', { exact: true }).count() === 1 &&
    await pdfView.getByText('What is requested', { exact: true }).count() === 0);
  const proposalImages = p.locator('.cmac-record .f03-proposal .furniture-photo img');
  const previewImages = pdfView.locator('.f04-line-items img');
  await previewImages.first().waitFor();
  await previewImages.evaluateAll(images => Promise.all(images.map(image => image.decode())));
  const sources = images => images.map(image => image.getAttribute('src'));
  assert.deepEqual(await previewImages.evaluateAll(sources), await proposalImages.evaluateAll(sources));
  check('Print preview uses the same furniture photos as the work order',
    await previewImages.evaluateAll(images => images.length === 2 && images.every(image => image.naturalWidth > 0)));
  await pdfView.getByRole('button', { name: 'Print / save as PDF' }).waitFor();
  await pdfView.locator('.f04-pdf-header').getByRole('img', { name: 'Alberta' }).first().waitFor();
  await pdfView.locator('.f04-pdf-footer').getByText('Government of Alberta', { exact: true }).waitFor();
  await pdfView.pdf({path:path.join(out,'pre-share-proposal.pdf'),format:'A4',printBackground:true});
  check('The client proposal can be printed to PDF before a link exists',
    fs.statSync(path.join(out,'pre-share-proposal.pdf')).size > 1000 &&
    await p.locator('.cmac-external [data-f04-handoff]').count() === 0);
  await pdfView.close();
  const downloadEvent = p.waitForEvent('download');
  await proposalForm.getByRole('button', { name: 'Download proposal PDF' }).click();
  const download = await downloadEvent;
  await download.saveAs(path.join(out, 'downloaded-proposal.pdf'));
  check('The download icon saves a PDF file', download.suggestedFilename() === 'Furniture proposal PR-2026-1027.pdf' &&
    fs.readFileSync(await download.path()).subarray(0, 5).toString() === '%PDF-');
  const printEvent = p.waitForEvent('popup');
  await proposalForm.getByRole('button', { name: 'Print proposal PDF' }).click();
  const printView = await printEvent;
  await printView.getByRole('heading', { name: 'Furniture proposal', exact: true }).waitFor();
  await printView.close();
  await proposalForm.locator('goa-checkbox[name="morgan"] .f04-contact-name').click();
  await proposalForm.getByRole('button', { name: 'Create proposal links' }).click();
  const shareEvent = costed.locator(':scope > ol > li').filter({
    has: p.getByRole('heading', { name: 'Proposal links created', exact: true })
  });
  const recipients = shareEvent.locator('.proposal-recipient');
  await recipients.last().getByRole('link', {name:'Open response form'}).waitFor();
  check('The sharing event owns two usable recipient links and one Alberta timestamp',
    await recipients.count() === 2 && await shareEvent.locator('time[datetime]').count() === 1 &&
    (await shareEvent.locator('time[datetime]').innerText()).match(/M[SD]T/) !== null &&
    await recipients.locator('goa-badge[content="Active link"]').count() === 2 &&
    await recipients.getByText(/Expires .*M[SD]T/).count() === 2 &&
    await recipients.getByRole('link', {name:'Open response form'}).count() === 2);
  const confirmationText = await shareEvent.innerText();
  check('One message and one first-decision rule apply to both recipients',
    await shareEvent.locator('.f04-share-confirmation').count() === 1 &&
    await shareEvent.getByText('Please review this proposal.', { exact: true }).count() === 1 &&
    ['Morgan Lee', 'Cameron Brooks', '2 of 2 links active','in this browser', 'does not record client approval',
      'No email sent','first decision closes'].every(fragment => confirmationText.includes(fragment)) &&
    (await p.locator('.process-status').innerText()).includes('2 active proposal links'));
  const morganCard = recipients.filter({hasText:'Morgan Lee'});
  const cameronCard = recipients.filter({hasText:'Cameron Brooks'});
  await openHistoryPanel(p,'proposal');
  await p.getByRole('button',{name:'Share with client',exact:true}).click();
  await proposalForm.locator('goa-checkbox[name="morgan"] .f04-contact-name').click();
  const existing = proposalForm.getByRole('button',{name:'View active link for Morgan Lee',exact:true});
  await existing.waitFor();
  await proposalForm.getByRole('button',{name:'Create proposal links'}).click();
  await existing.click();
  await shareDialog.waitFor({state:'hidden'});
  check('A repeat recipient leads to the active link without creating or revoking another one',
    await morganCard.evaluate(el=>el.contains(document.activeElement)) && await recipients.count()===2 &&
    await recipients.locator('goa-badge[content="Active link"]').count()===2);
  await expand(p,'Record a decision received outside WORTS 2');
  const record = p.locator('form[aria-label="Record the decision and its source"]');
  const save = record.getByRole('button',{name:'Save record'});
  await save.click();
  await record.getByText('Choose a decision type.',{exact:true}).waitFor();
  await select(record,'decision-type','client');
  await save.click();
  await record.getByText('Choose the client’s decision.',{exact:true}).waitFor();
  await select(record,'decision-type','sourcing');
  check('There is no default approval. Sourcing hides the client result and both links remain active',
    !await record.locator('[data-client-result]').isVisible() && await recipients.locator('goa-badge[content="Active link"]').count()===2);
  await record.locator('xpath=ancestor::goa-details').locator('summary').click();
  await morganCard.getByRole('button',{name:'Preview email'}).click();
  await morganCard.locator('.cmac-email-preview').getByText(/Morgan Lee/).first().waitFor();
  await cameronCard.getByRole('button',{name:'Preview email'}).click();
  check('Switching email previews shows the selected recipient only',
    await recipients.locator('.cmac-email-preview:visible').count() === 1 &&
    (await cameronCard.locator('.cmac-email-preview').innerText()).includes('Cameron Brooks') &&
    !await morganCard.locator('.cmac-email-preview').isVisible());
  await cameronCard.getByRole('button',{name:'Hide preview'}).click();
  check('A mail preview can be collapsed without revoking a link',
    await recipients.locator('.cmac-email-preview:visible').count() === 0 &&
    await recipients.locator('goa-badge[content="Active link"]').count() === 2);
  const revokeLinks = p.locator('.cmac-external [data-cmac-action="revoke"]');
  await revokeLinks.last().click();
  await p.getByRole('button',{name:'Keep link',exact:true}).click();
  check('Cancelling revocation leaves both response links active',
    await recipients.locator('goa-badge[content="Active link"]').count() === 2 && !await p.locator('[data-confirm-revoke]').count());
  for (const remaining of [1,0]) {
    await revokeLinks.last().click();
    await p.getByRole('button',{name:'Confirm revocation',exact:true}).click();
    await p.waitForFunction(n=>document.querySelectorAll('.cmac-external [data-cmac-action="revoke"]').length===n,remaining);
  }
  await p.locator('.cmac-next').getByRole('button', { name: 'Share proposal' }).waitFor();
  check('A revoked proposal needs a new link from CMAC', await p.locator('.f02-next-actor').innerText() === 'You · CMAC');
  const clientURL = await share(p, 'proposal', 'Alex Rivera', 'alex@example.test');
  await p.locator('.f02-next-actor').getByText('Alex Rivera · Client', {exact:true}).waitFor();
  check('Reissued proposal assigns the actual recipient and retains the case handler',
    (await p.locator('.f02-overview').innerText()).includes('Joy · Furniture Coordinator') &&
    (await p.locator('.cmac-next').innerText()).includes('No email was sent'));
  const proposalShortcut = p.locator('.process-status').getByRole('button', {name:'View proposal links'});
  await proposalShortcut.press('Enter');
  const activeCard = p.locator('[data-f04-handoff]:focus');
  await activeCard.getByRole('link', {name:'Open response form'}).waitFor();
  const proposalStatus = p.locator('.process-status');
  const proposalInstructions = await proposalStatus.innerText();
  check('The direct shortcut focuses the current recipient and explains how to show the local proposal before waiting',
    (await activeCard.innerText()).includes('Alex Rivera') &&
    (await activeCard.locator('xpath=..').innerText()).includes('Open the response form for your client in this demo browser') &&
    proposalInstructions.includes('Client decision not recorded') &&
    proposalInstructions.includes('Open the link for your client in this demo browser, then wait for their decision. No email was sent.') &&
    await proposalStatus.locator('goa-badge[content="Action required from you"]').count() === 0);
  await p.locator('.process-status').screenshot({path:path.join(out, 'after-shared-proposal-recipient.png')});
  await p.evaluate(() => location.hash='/requests');
  await p.locator('goa-input[name="requestSearch"] input').fill('PR-2026-1027');
  const row = p.locator('tr[data-reference="PR-2026-1027"]');
  await row.locator('.queue-expand').click();
  const people = await p.locator('.queue-expanded').innerText();
  check('Expanded order shows Alex as next actor and Joy as handler',
    people.includes('Alex Rivera · Client') && people.includes('Joy · Furniture Coordinator'));
  await open(p, 'PR-2026-1027');
  const staff = await c.newPage(); listen(staff); await signIn(staff, true);
  await open(staff, 'PR-2026-1027');
  check('FRC shows the current proposal recipient in its existing status without CMAC-specific instructions',
    (await staff.locator('.furniture-status').innerText()).includes('Alex Rivera · Client') &&
    await staff.locator('.process-status, .work-order-message-control--reply').count() === 0 &&
    await staff.getByRole('button', {name:'View proposal links',exact:true}).count() === 0);
  check('Other response forms and previous versions cannot take the client action', await p.evaluate(() => {
    const r = FurnitureFulfilment.record('PR-2026-1027'), link = r.handoffs.at(-1);
    r.handoffs.push({...link, recipient:'Other contact', kind:'information'}, {...link, recipient:'Former client', version:0});
    const correct = FurnitureDemo.stageFor(r).owner === 'Alex Rivera · Client';
    link.expires = '2000-01-01T00:00:00.000Z';
    return correct && FurnitureDemo.stageFor(r).needsProposalLink;
  }));
  const client = await c.newPage(); listen(client); await client.goto(clientURL);
  const clientText = await client.locator('#external-content').innerText();
  check('External client gets photos and dimensions without internal notes or site contacts', clientText.includes('650 × 650 mm') && !clientText.includes('Taylor Singh') && !clientText.includes('Messages') && await client.locator('.furniture-photo img').count() === 2);
  check('Proposal is addressed to Alex', clientText.includes('For Alex Rivera'));
  await client.getByRole('button',{name:'Go to response'}).click();
  check('Response keeps its own version and selection', (await client.locator('#client-decision').innerText()).includes('Proposal v1') &&
    await client.locator('.decision-selection li').count() === 2);
  await client.getByRole('button',{name:'Back to proposal'}).click();
  check('Back to proposal restores the recipient review heading', await client.locator('.f04-client-proposal h1:focus').count()===1);
  form = client.locator('form'); await input(form, 'external-person', 'Alex R.'); await select(form, 'external-choice', 'changes');
  await client.getByRole('button', { name: 'Submit response' }).click(); await form.locator('.cmac-form-feedback').filter({ hasText: 'Describe' }).waitFor();
  check('External changes request requires meaningful feedback', true);
  await form.locator('input[type="file"]').setInputFiles({name:'proposal-notes.txt',mimeType:'text/plain',buffer:Buffer.from('Please check fabric instead of mesh.')});
  await shot(client,'after-external-proposal');
  await input(form, 'external-note', 'Please use fabric chairs.'); await client.getByRole('button', { name: 'Submit response' }).click(); await client.getByRole('heading', { name: 'Response received', exact: true }).waitFor();
  await client.reload(); check('External response receipt persists across reload', await client.getByRole('heading', { name: 'Response received', exact: true }).count() === 1);
  await p.reload(); await p.locator('[data-resource-toggle="files"]').click(); await p.locator('[data-resource-panel="files"] a[download="proposal-notes.txt"]').waitFor(); check('External client files return with real downloadable bytes',true); check('Client response is attached to the correct proposal and visible in CMAC', (await p.locator('#main').innerText()).includes('Please use fabric chairs.'));
  check('Completed external link cannot submit a second response', await client.getByRole('button', { name: 'Submit response' }).count() === 0);
  // Preserve the original internal preparation path through the independent FRC link.
  const beforeStaffRevision=await p.evaluate(()=>FurnitureFulfilment.record('PR-2026-1027').revision||0);
  await staff.reload();
  check('Changes return the next action to the coordinator', await p.locator('.f02-next-actor').innerText() === 'Joy · Furniture Coordinator');
  check('FRC decision history uses the submitted name', (await staff.locator('goa-callout[heading="Changes requested"]').innerText()).includes('Alex R. · Proposal v1'));
  await staff.locator('[data-resource-toggle="messages"]').click();
  await staff.locator('[data-stream="activity"]').click();
  check('Activity credits the respondent', await staff.locator('.activity-history').isVisible() &&
    (await staff.locator('.activity-history').innerText()).includes('Alex R. · External response'));
  await staff.keyboard.press('Escape');
  await staff.getByRole('heading', { name: 'Prepare proposal', exact: true }).waitFor();
  await staff.getByLabel('Black mesh task chair quantity').fill('0');
  const alternative = staff.getByLabel('Upholstered task chair quantity');
  if (!await alternative.isVisible()) await staff.getByText(/^Other furniture options/).click();
  await alternative.fill('4');
  const matchNote = 'Fabric option differs from the original mesh preference.';
  const alternateNote=staff.locator('[data-match-note="ST-CHR-123"] textarea');
  if (!await alternateNote.isVisible())
    await staff.locator('.frc-proposal-match:has([data-match-note="ST-CHR-123"])').getByText('Match to request (internal)',{exact:true}).click();
  await alternateNote.fill(matchNote);
  await staff.getByRole('button', { name: 'Prepare proposal', exact: true }).click();
  check('An existing FRC action invalidates a stale CMAC form revision',await p.evaluate(revision=>{try{FurnitureFulfilment.act('PR-2026-1027','message',{revision,note:'stale form'});return false;}catch(e){return /changed/.test(e.message);}},beforeStaffRevision));
  await p.reload(); check('FRC and CMAC use independent links and sessions with shared work-order updates', await p.locator('html[data-demo-auth="in"]').count() === 1 && await staff.locator('html[data-demo-auth="in"]').count() === 1);
  await openHistoryPanel(p, 'proposal');
  await p.locator('.f03-proposal').getByText(matchNote, { exact: false }).waitFor();
  check('A revised proposal shows the coordinator’s matching note on the proposed item',
    (await p.locator('.f03-proposal article').filter({ hasText: matchNote }).innerText()).includes('Upholstered task chair'));
  await client.goto(clientURL); await client.getByRole('heading', { name: 'This response link is closed' }).waitFor(); check('Old proposal link cannot act on a newer version', true);
  const v2URL = await share(p, 'proposal', 'Morgan Lee', 'morgan.lee@example.test'); await client.goto(v2URL);
  check('Shared item cards use the F03 layout and expose only recipient timing', await client.locator('.furniture-quote.f03-proposal article.furniture-line').count() === 2 &&
    await client.locator('.f03-item-timing dt').allTextContents().then(rows => rows.length === 2 && rows.every(row => row === 'Estimated delivery')) &&
    await client.getByText('Match to request', {exact:true}).count() === 0);
  check('The existing recipient view keeps its original proposal content', await client.getByText(matchNote, { exact: false }).count() === 0);
  check('A revised proposal uses its own recipient', await p.locator('.f02-next-actor').innerText() === 'Morgan Lee · Client');
  const siblingURL = await share(p, 'proposal', 'Cameron Brooks');
  check('Multiple active links identify both clients', await p.locator('.f02-next-actor').innerText() === 'Morgan Lee, Cameron Brooks · Clients');
  form = client.locator('form'); await input(form, 'external-person', 'Morgan Lee'); await select(form, 'external-choice', 'accepted'); await client.getByRole('button', { name: 'Submit response' }).click(); await client.getByRole('heading', { name: 'Response received', exact: true }).waitFor();
  await p.reload(); check('Selection confirmation does not automatically deliver, pay or close', await p.evaluate(()=>FurnitureFulfilment.record('PR-2026-1027').stage==='accepted'&&!FurnitureFulfilment.data(FurnitureFulfilment.record('PR-2026-1027')).closure));
  await client.goto(siblingURL);
  await client.getByRole('heading', { name: 'This response link is closed' }).waitFor();
  // Use the same link as the recipient view. History order can change after reload.
  const siblingToken = new URL(siblingURL).hash.slice(1);
  const siblingCard = p.locator('.cmac-external [data-f04-handoff="' + siblingToken + '"]');
  await siblingCard.locator('goa-badge').waitFor({state:'attached'});
  check('The other client link in request history records the decision',
    (await siblingCard.textContent()).includes('Cameron Brooks') &&
    await siblingCard.locator('goa-badge[content="Decision recorded"]').count() === 1 &&
    await siblingCard.locator('a[href*="external.html"]').count() === 0);
  const costedEvidence = p.locator('[data-milestone="costed"]');
  await costedEvidence.waitFor({state:'attached'});
  check('Costed does not duplicate the other client link',
    await costedEvidence.locator('.process-history li').filter({ hasText: 'Cameron Brooks' }).count() === 0);
  check('Confirmation returns the next action to the coordinator', await p.locator('.f02-next-actor').innerText() === 'Joy · Furniture Coordinator');
  await open(p, 'CMAC-2026-2101');
  const plannedDelivery = p.locator('.process-status');
  await plannedDelivery.getByRole('heading',{name:'Delivery being arranged',exact:true}).waitFor();
  await p.locator('[data-process-open="reported"]').click();
  const deliveryDates = p.locator('.record-summary .f01-timing-summary');
  await deliveryDates.waitFor();
  const timingCopy = 'See Requested and delivery dates for the latest timing.';
  for (const [date, overdue] of [['2099-01-01',false], ['2020-01-01',true], [null,false]]) {
    await p.evaluate(date => {
      const store = FurnitureDemo.get();
      const record = store.requests.find(item => item.id === 'CMAC-2026-2101');
      record.deliveryTiming = {
        estimated:{date:'2020-02-01',source:'Sample planning window'},
        ...(date ? {confirmed:{status:'confirmed',date,by:'Scheduling desk',source:'Sample warehouse booking'}} : {})
      };
      localStorage.setItem(FurnitureDemo.key,JSON.stringify(store));
      dispatchEvent(new Event('cmac-refresh'));
    },date);
    const expectedBooking = date ? date+' · Scheduling desk · Sample warehouse booking' : 'Not confirmed';
    await deliveryDates.getByText(expectedBooking,{exact:true}).waitFor();
    const guidance = await plannedDelivery.locator('.action-instruction').innerText();
    check('Delivery being arranged agrees with F02 for '+(overdue ? 'an overdue booking' : date ? 'a future booking' : 'an estimate only'),
      guidance.includes(timingCopy) && !guidance.includes('window is an estimate') &&
      (await deliveryDates.innerText()).includes('2020-02-01 · Sample planning window') &&
      (await plannedDelivery.locator('goa-callout[heading="Confirmed delivery overdue"]').count() === 1) === overdue &&
      await plannedDelivery.locator('goa-badge[content="Action required from you"]').count() === 0);
  }
  const closedMarkup = await p.evaluate(() => {
    const saved = FurnitureDemo.get();
    const index = saved.requests.findIndex(order => order.id === 'CMAC-2026-2104');
    const original = localStorage.getItem(FurnitureDemo.key);
    const order = saved.requests[index];
    const version = order.proposals.at(-1).version;
    const link = {token:'legacy-link',kind:'proposal',version,recipient:'Old recipient',email:'archived@example.test',
      snapshot:{ref:order.id},at:'2026-01-01T00:00:00Z',expires:'2099-01-01T00:00:00Z'};
    const template = document.createElement('template');
    try {
      return ['ready','shared'].map(stage => {
        const fixture = {...order,stage,handoffs:[link]};
        saved.requests[index] = fixture;
        localStorage.setItem(FurnitureDemo.key, JSON.stringify(saved));
        template.innerHTML = FurnitureCmacUI.request(fixture);
        return [...template.content.querySelectorAll('.process-status goa-button')].map(node => node.textContent);
      });
    } finally {
      localStorage.setItem(FurnitureDemo.key, original);
    }
  });
  check('Closed records with stale proposal states show no sharing action', closedMarkup.every(actions => actions.length === 0));
  const revokeURL = await share(p, 'information', 'Supplier', 'supplier@example.test'); await p.locator('[data-cmac-action="revoke"]').last().click();
  await p.getByRole('button',{name:'Confirm revocation',exact:true}).click();
  await client.goto(revokeURL); await client.getByRole('heading', { name: 'This response link is closed' }).waitFor(); check('Revoked links cannot submit', true);
  const informationURL = await share(p, 'information', 'Information contact', 'info@example.test');
  const deliveryURL = await share(p, 'delivery', 'Warehouse contact', 'warehouse@example.test');
  const information = p.locator('[data-f04-handoff]').filter({hasText:'Information contact'});
  const delivery = p.locator('[data-f04-handoff]').filter({hasText:'Warehouse contact'});
  check('Independent external tasks have their own instructions and leave the case action alone',
    (await information.textContent()).includes('provide the requested information') &&
    (await delivery.textContent()).includes('report what was delivered') &&
    await p.locator('.process-status goa-badge[content="Action required from you"]').count() === 0);
  await p.evaluate(token => {
    const saved = FurnitureDemo.get();
    const record = saved.requests.find(item => item.id === 'CMAC-2026-2101');
    record.handoffs.find(link => link.token === token).expires = '2000-01-01T00:00:00Z';
    localStorage.setItem(FurnitureDemo.key, JSON.stringify(saved));
  }, new URL(informationURL).hash.slice(1));
  await p.reload();
  await information.waitFor({state:'attached'});
  await delivery.waitFor({state:'attached'});
  check('An expired information card loses its action while a concurrent delivery link stays open',
    await information.locator('goa-badge[content="Expired"]').count() === 1 &&
    await information.getByRole('link', {name:'Open response form', includeHidden:true}).count() === 0 &&
    await delivery.getByRole('link', {name:'Open response form', includeHidden:true}).getAttribute('href') === deliveryURL);
  await client.goto(informationURL);
  await client.getByRole('heading', {name:'This response link is closed'}).waitFor();
  // Meaningful guard checks against the same persisted model, without bypassing browser flows above.
  const guards = await p.evaluate(()=>{
    const F=FurnitureFulfilment,r=F.record('CMAC-2026-2101'),result={};
    try{F.act(r.id,'issue',{revision:-1,note:'stale'});result.stale=false;}catch{result.stale=true;}
    const closed=F.record('CMAC-2026-2104');try{F.act(closed.id,'message',{revision:closed.revision||0,note:'edit closed'});result.closed=false;}catch{result.closed=true;}
    return result;
  });check('Stale saves and edits to closed work orders are rejected',guards.stale&&guards.closed);
  await verifyProposalCoverage(p, staff);
  await p.goto(origin + 'requester.html#/request/PR-2026-1011/proposal');
  await p.getByRole('button', { name: 'Share with client', exact: true }).click();
  const outbox = p.locator('#share-modal');
  await outbox.locator('goa-checkbox[name="alex"] .f04-contact-name').click();
  await outbox.locator('goa-checkbox[name="cameron"] .f04-contact-name').click();
  await outbox.getByRole('button', { name: 'Save to outbox' }).click();
  await outbox.getByRole('button', { name: 'Done' }).waitFor();
  const saved = await outbox.locator('.f04-share-confirmation').innerText();
  check('Saving to outbox keeps the approved decision and pairs each name with its address',
    ['Approved', 'Alex Rivera · alex.rivera@example.test', 'Cameron Brooks · cameron.brooks@example.test'].every(value => saved.includes(value)));
  await outbox.getByRole('button',{name:'Done',exact:true}).click();
  await p.goto(origin+'requester.html#/dashboard');
  const attention = p.locator('[data-dashboard-jump="attention"]:visible');
  await attention.waitFor();
  const priorCount = await attention.getAttribute('aria-label');
  await p.goto(origin+'requester.html#/request/PR-2026-1016/proposal');
  await p.getByRole('button',{name:'Share with client',exact:true}).click();
  for (const id of ['alex','cameron']) await outbox.locator('goa-checkbox[name="'+id+'"] .f04-contact-name').click();
  await outbox.getByRole('button',{name:'Save to outbox',exact:true}).click();
  await outbox.getByRole('button',{name:'Done',exact:true}).click();
  const localStatus = p.locator('.process-status');
  await localStatus.getByText('Sharing saved on this device',{exact:true}).waitFor();
  check('A saved proposal identifies both recipients and leaves CMAC follow-up actionable',
    (await localStatus.innerText()).includes('No email was sent. Share the proposal with Alex Rivera and Cameron Brooks through your usual channel.') &&
    await localStatus.locator('goa-badge[content="Action required from you"]').count() === 1);
  await localStatus.getByRole('button',{name:'View outbox'}).click();
  const savedRecord = p.locator('[data-latest-outbox] .outbox-content');
  await savedRecord.waitFor();
  const savedDetails = await savedRecord.innerText();
  check('The current outbox preserves both addresses for later follow-up',
    ['alex.rivera@example.test','cameron.brooks@example.test'].every(email=>savedDetails.includes(email)));
  const outboxViewport = p.viewportSize();
  await p.setViewportSize({width:320,height:844});
  await savedRecord.getByRole('button',{name:'View saved proposal'}).waitFor();
  check('The saved proposal action fits the 320 px outbox',
    await savedRecord.evaluate(el=>el.clientWidth>0 && el.scrollWidth<=el.clientWidth+1));
  const [savedPaper] = await Promise.all([
    p.waitForEvent('popup'),
    savedRecord.getByRole('button',{name:'View saved proposal'}).click()
  ]);
  await savedPaper.waitForLoadState();
  const savedPrint = await savedPaper.locator('body').innerText();
  check('Reopening the saved proposal retains the original recipients and work order',
    ['Alex Rivera','Cameron Brooks','PR-2026-1016'].every(name=>savedPrint.includes(name)));
  await savedPaper.close();
  await p.setViewportSize(outboxViewport);
  await p.goto(origin+'requester.html#/dashboard');
  await attention.click();
  const proposalCard = p.locator('#dashboard-orders [data-card-reference="PR-2026-1016"]');
  const savedLabel = 'goa-badge[content="Sharing saved on this device"]:visible, worts-queue-label[data-wrap] > span:text-is("Sharing saved on this device"):visible';
  await proposalCard.locator(savedLabel).waitFor();
  check('Saving a proposal locally keeps it in the pending queue without changing the Dashboard count',await attention.getAttribute('aria-label')===priorCount);
  await p.locator('#dashboard-orders').getByRole('button',{name:'My Requests',exact:true}).click();
  const localRow = p.locator('tr[data-reference="PR-2026-1016"]:visible');
  await localRow.locator(savedLabel).waitFor();
  await localRow.locator('.queue-expand').click();
  check('My Requests agrees with the outbox detail and Dashboard pending queue',
    (await p.locator('.queue-expanded').innerText()).includes('Share the proposal with Alex Rivera and Cameron Brooks'));
  await c.close();
}
async function creation(b) {
  const c=await b.newContext({viewport:{width:1440,height:1000}}),p=await c.newPage();listen(p);await signIn(p);
  await p.evaluate(()=>location.hash='/draft/LOCAL-CHAIR14/2'); await p.locator('#furniture-demo-inventory').waitFor();
  check('Original creation Checklist is present',await p.locator('.product-legacy-checklist').count()===1);
  await p.locator('#furniture-demo-inventory [data-catalogue-group="seating"]').click();await p.locator('.furniture-inventory-card').first().getByRole('button',{name:/^Add .+ to your list$/}).click();
  const next=p.locator('goa-button[data-action="continue"]').filter({visible:true}).first();
  await next.click();
  const uploader=p.locator('goa-file-upload-input[testid="request-upload"] input[type="file"]');
  const fixtures=[
    {name:'IMG_0042.jpg',purpose:'photos',label:'Room photo',mimeType:'image/jpeg',file:'../app/assets/mesh.jpg'},
    {name:'A-201.pdf',purpose:'floorplan',label:'Floor plan',mimeType:'application/pdf',file:'fixtures/A-201.pdf'}
  ];
  for(const f of fixtures){
    await uploader.setInputFiles({name:f.name,mimeType:f.mimeType,buffer:fs.readFileSync(path.join(__dirname,f.file))});
    const row=p.locator('#files .file').filter({has:p.locator('.file-card-name').getByText(f.name,{exact:true})});
    await select(row,'filePurpose',f.purpose);
  }
  await p.reload();
  for(const f of fixtures){
    const item=p.locator('[data-checklist-item="'+f.purpose+'"]');
    check('Checklist restores '+f.label+' with its original filename',await item.getAttribute('data-complete')==='true' && (await item.textContent()).includes(f.name));
  }
  async function verifyPurposes(stage){
    for(const f of fixtures){
      const row=p.locator('.review-sections .file').filter({has:p.locator('.file-card-name').getByText(f.name,{exact:true})});
      await row.waitFor();
      check(stage+' shows '+f.name+' with its saved purpose',await row.locator('.file-purpose-summary dd').textContent()===f.label && await row.locator('goa-dropdown,[data-action^="remove:"]').count()===0);
    }
  }
  await next.click();
  await verifyPurposes('Review');
  await next.click();
  await p.getByRole('heading',{name:'Request submitted',exact:true,level:1}).waitFor();
  await p.reload();
  await verifyPurposes('Submitted receipt');
  check('Creation still submits a demo request and produces a read-only receipt',await p.getByText('Read-only snapshot',{exact:true}).count()===1);
  await p.getByRole('link',{name:'Open work order',exact:true}).click();await p.locator('#furniture-coordination').waitFor();
  await p.evaluate(()=>{FurnitureDemo.act('LOCAL-CHAIR14','claim');FurnitureDemo.act('LOCAL-CHAIR14','ask',{message:'Please confirm desk clearance.'});});await p.reload();
  if (!(await p.locator('[data-resource-panel="messages"]').isVisible())) await p.locator('[data-resource-toggle="messages"]').click();
  const f=p.getByRole('dialog', {name:'Messages', exact:true}).getByRole('form', {name:'Reply to FRC'});
  await f.getByText('Please confirm desk clearance.',{exact:true}).waitFor();
  await input(f,'message-note','740 mm clearance confirmed.');
  await f.getByRole('button',{name:'Submit reply',exact:true}).click();
  await p.getByRole('heading',{name:'Reply submitted',exact:true}).waitFor();
  check('CMAC reply retains the original information-request transition',await p.evaluate(()=>FurnitureDemo.get().requests.find(x=>x.id==='LOCAL-CHAIR14').stage==='response'));
  await p.reload();await p.locator('.f02-overview').getByRole('heading',{name:'Reply submitted',exact:true}).waitFor();await p.locator('[data-resource-toggle="messages"]').click();await p.locator('#cmac-messages').getByText('740 mm clearance confirmed.',{exact:true}).waitFor();check('Reply persists after reopening', (await p.locator('#main').innerText()).includes('740 mm clearance confirmed.'));
  await c.close();
}
async function checklistFollowing(browser, type) {
  const ctx = await browser.newContext({viewport:{width:1440,height:1000}, reducedMotion:'reduce'});
  const page = await ctx.newPage();
  listen(page);
  try {
    await signIn(page);
    await page.getByRole('button', {name:'Create Work Order', exact:true}).first().click();
    await page.locator('[data-intake-card="Furniture"] .intake-description').click();
    await page.locator('[data-intake-card="'+type+'"] .intake-description').click();
    await page.locator('goa-button[data-action="continue"]').click();
    await page.locator('[data-catalogue-group="seating"]').click();
    const chair = page.locator('[data-inventory-id="ST-CHR-122"]');
    await chair.getByRole('button',{name:/Add .+ to your list/}).click();
    const chairs = page.locator('[data-inventory-quantity="ST-CHR-122"] input');
    await chairs.fill('4');
    let lastQuantity = chairs, units = '4';
    if (type === 'Combination') {
      await input(page, 'newItem', 'Meeting table');
      lastQuantity = page.locator('goa-input[name="newQuantity"] input');
      units = '2';
    }
    await lastQuantity.fill('');
    await page.locator('[data-checklist-item="held"][data-complete="false"]').waitFor({state:'attached'});
    await lastQuantity.fill(units);

    // Leave the input focused, then scroll over the form rather than the Checklist.
    const form = await page.locator('.work-column').boundingBox();
    const height = page.viewportSize().height;
    const x = form.x + form.width / 2;
    await page.mouse.move(x, height / 2);
    const timing = page.locator('#sec-timing');
    const delta = (await timing.boundingBox()).y - height * 0.25;
    await page.mouse.wheel(0, Math.round(delta));
    const current = id => page.locator('[data-subgroup="'+id+'"][aria-current="location"]');
    await current('date').waitFor({state:'attached',timeout:3500});
    check(type+' scroll selects Timing with quantity still focused',
      await lastQuantity.evaluate(el=>el.getRootNode().activeElement===el));
    await page.locator('#subhead-furniture[aria-expanded="false"]').waitFor({state:'attached'});
    check(type+' collapses completed furniture details', await page.locator('[data-checklist-item="held"]').getAttribute('data-complete')==='true');
    await shot(page,'follow-timing-'+type.toLowerCase());

    const body = page.locator('#guide-body');
    const panel = await body.boundingBox();
    await page.mouse.move(panel.x + panel.width / 2, panel.y + panel.height / 2);
    const previousTop = await body.evaluate(el=>el.scrollTop);
    assert.ok(previousTop>0, 'The Checklist can scroll back up from Timing');
    await page.mouse.wheel(0, -100);
    await page.waitForFunction(top=>document.querySelector('#guide-body').scrollTop<top,previousTop);
    await page.getByText('Browsing checklist',{exact:true}).waitFor();
    const pausedTop = await body.evaluate(el=>el.scrollTop);
    await page.mouse.move(x, height / 2);
    await page.mouse.wheel(0,-Math.round(height*0.8));
    await current('furniture').waitFor({state:'attached'});
    check(type+' keeps the manual Checklist scroll position', Math.abs((await body.evaluate(el=>el.scrollTop))-pausedTop)<=1);
    await page.getByRole('button',{name:'Follow form',exact:true}).click();
    await page.getByText('Following form',{exact:true}).waitFor();
    await page.mouse.move(x,height / 2);
    await page.mouse.wheel(0,Math.round((await timing.boundingBox()).y-height*0.25));
    await current('date').waitFor({state:'attached'});
    await page.waitForFunction(() => {
      const head=document.querySelector('#subhead-date').getBoundingClientRect();
      const body=document.querySelector('#guide-body').getBoundingClientRect();
      return head.top>=body.top-1 && head.bottom<=body.bottom+1;
    });
    const head = await page.locator('#subhead-date').boundingBox();
    check(type+' brings Timing back into view after resuming follow',head.y>=panel.y-1 && head.y+head.height<=panel.y+panel.height+1);
  } finally {
    await ctx.close();
  }
}

async function resilience(b) {
  const c=await b.newContext({viewport:{width:1440,height:1000}}),p=await c.newPage();listen(p);await signIn(p);await p.evaluate(()=>FurnitureFulfilment.installSamples());await p.reload();await open(p,'CMAC-2026-2102');
  const guardResults=await p.evaluate(()=>{
    const F=FurnitureFulfilment,r=F.record('CMAC-2026-2102'),id=r.id,batch=r.fulfilment.deliveries[0].id,date=new Date().toLocaleDateString('en-CA',{timeZone:'America/Toronto'});
    const base={revision:r.revision||0,batch,date,person:'Site contact',source:'Receiving email',quantities:{'ST-CHR-122':{accepted:4,damaged:0}}};
    const cases=[['future actual date',{date:'2099-01-01'}],['invalid calendar date',{date:'2026-02-31'}],['negative quantity',{quantities:{'ST-CHR-122':{accepted:-1,damaged:0}}}],['fractional quantity',{quantities:{'ST-CHR-122':{accepted:1.5,damaged:0}}}],['excess quantity',{quantities:{'ST-CHR-122':{accepted:5,damaged:0}}}],['missing confirmation person',{person:''}],['missing evidence source',{source:''}]];
    return cases.map(([name,change])=>{const before=JSON.stringify(F.record(id));try{F.act(id,'receipt',{...base,...change});return[name,false];}catch{return[name,before===JSON.stringify(F.record(id))];}});
  });for(const [name,ok]of guardResults)check('Reject '+name+' without changing the record',ok);
  await p.locator('.cmac-next').getByRole('button',{name:'Confirm receipt',exact:true}).click();let form=p.locator('[data-history-panel="delivery"] .cmac-delivery form').first();
  await input(form,'receipt-date',new Date().toLocaleDateString('en-CA',{timeZone:'America/Toronto'}));await input(form,'accepted-ST-CHR-122',4);await input(form,'proof-person','Taylor Singh');await input(form,'proof-source','Receiving site email');
  await form.locator('input[type="file"]').setInputFiles({name:'quota-retry.txt',mimeType:'text/plain',buffer:Buffer.from('Proof retained after a simulated quota error.')});
  await p.evaluate(()=>{window._originalPut=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(){throw new DOMException('Simulated quota exceeded','QuotaExceededError');};});
  await form.getByRole('button',{name:'Confirm receipt',exact:true}).click();await form.locator('.cmac-form-feedback').filter({hasText:'quota'}).waitFor();
  check('File write failure preserves the receiving form and does not save a false receipt',await form.locator('goa-input[name="accepted-ST-CHR-122"] input').inputValue()==='4'&&await p.evaluate(()=>!FurnitureFulfilment.record('CMAC-2026-2102').fulfilment.deliveries[0].receipt));
  await shot(p,'after-file-write-recovery');
  await p.evaluate(()=>{IDBObjectStore.prototype.put=window._originalPut;delete window._originalPut;});await form.getByRole('button',{name:'Confirm receipt',exact:true}).click();await p.locator('[data-resource-toggle="files"][aria-expanded="false"]').click();await p.locator('[data-resource-panel="files"] [data-evidence-status]').filter({hasText:'Available'}).first().waitFor();check('Retry saves the same selected evidence after a file write failure',true);
  await p.evaluate(()=>{window._originalLoad=FurnitureFulfilment.loadFile;FurnitureFulfilment.loadFile=async(...args)=>{await new Promise(r=>setTimeout(r,1200));return window._originalLoad(...args);};dispatchEvent(new Event('cmac-refresh'));});
  check('Pending file recovery is shown as loading, never missing',await p.locator('[data-resource-panel="files"] [data-evidence-status]').first().innerText()==='Loading saved file…');await p.locator('[data-resource-panel="files"] [data-evidence-status]').filter({hasText:'Available'}).first().waitFor();
  await p.evaluate(()=>{FurnitureFulfilment.loadFile=window._originalLoad;delete window._originalLoad;});
  await open(p,'CMAC-2026-2101');check('Evidence does not leak into another work order',await p.locator('a[download="quota-retry.txt"]').count()===0);
  const external=await c.newPage();listen(external);await external.goto(origin+'external.html#missing-token');await external.getByRole('heading',{name:'Response link unavailable'}).waitFor();check('Unknown external links expose no form or internal workspace',await external.locator('form,goa-work-side-menu').count()===0);
  const link=await share(p,'information','Recipient','recipient@example.test');await p.evaluate(()=>{const s=FurnitureDemo.get();s.requests.find(r=>r.id==='CMAC-2026-2101').handoffs.at(-1).expires='2000-01-01T00:00:00Z';localStorage.setItem(FurnitureDemo.key,JSON.stringify(s));});await external.goto(link);await external.getByRole('heading',{name:'This response link is closed'}).waitFor();check('Expired external links cannot submit',true);
  // Use the actual keyboard to activate the account action and close the search dialog.
  await p.locator('#workspace-search').evaluate(el=>{const target=el.shadowRoot?.querySelector('button,a,[tabindex="0"]')||el;target.focus();});await p.keyboard.press('Enter');await p.locator('#workspace-search-modal').waitFor({state:'attached'});await p.locator('#workspace-search-modal').getByRole('dialog').waitFor();await input(p.locator('#workspace-search-modal'),'workspaceSearch','CMAC-2026-2106');await p.locator('#workspace-search-results a').filter({hasText:'CMAC-2026-2106'}).waitFor();check('Typed global search returns the matching new work order only',await p.locator('#workspace-search-results a').count()===1);await p.keyboard.press('Escape');await p.locator('#workspace-search-modal').waitFor({state:'detached'});check('Keyboard can open search and Escape returns to the work order',true);
  await p.evaluate(()=>location.hash='/requests');await p.getByRole('heading',{name:'My Requests',exact:true,level:1}).waitFor();await input(p.locator('#main'),'requestSearch','CMAC-2026-2103');await p.locator('.requests-table-region tbody tr[data-reference="CMAC-2026-2103"]').waitFor();check('My Requests search filters to the correct work order',await p.locator('.requests-table-region tbody tr').count()===1);await p.locator('.requests-table-region').getByRole('link',{name:'CMAC-2026-2103',exact:true}).click();await p.locator('#furniture-coordination[data-ref="CMAC-2026-2103"]').waitFor();check('Query result opens its own current stage and details',await p.locator('.f02-overview').getByRole('heading',{name:'Authorisation / arrangements pending',exact:true}).count()===1 && (await p.locator('.f02-stage').innerText()).includes('Reviewing'));
  const marker = p.locator('.process-print-milestone');
  check('Screen uses the existing milestone navigation', !(await marker.isVisible()));
  const currentTile = p.locator('.process-tile.is-current');
  const currentStep = (await currentTile.locator('.process-tile-num').innerText()).split(' · ')[0];
  const currentName = await currentTile.locator('.process-tile-name').innerText();
  await p.locator('[data-process-open="closed"]').click();
  await p.emulateMedia({media:'print'});
  check('Print identifies the actual current step even while inspecting a different milestone',
    await marker.isVisible() && await marker.innerText() === 'Current milestone · ' + currentStep + ' of 8 · ' + currentName);
  await p.pdf({path:path.join(out,'sample-record.pdf'),format:'A4',printBackground:true});check('Browser PDF output produces a nonempty record document',fs.statSync(path.join(out,'sample-record.pdf')).size>1000);
  await c.close();
}
async function widths(b) {
  for(const width of [1440,1024,768,390,320]){
    const c=await b.newContext({viewport:{width,height:width<400?844:900},hasTouch:width<400,isMobile:width<400}),p=await c.newPage();listen(p);await signIn(p);await p.evaluate(()=>FurnitureFulfilment.installSamples());await p.reload();
    await shot(p,'after-dashboard-'+width);await open(p,'CMAC-2026-2102');
    check('No page or content overflow at '+width,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('#main').scrollWidth<=document.querySelector('#main').clientWidth+1));
    await shot(p,'after-detail-'+width);
    if(width===390){await p.locator('.cmac-next').getByRole('button',{name:'Confirm receipt',exact:true}).tap();check('Receipt action opens its form with touch',await p.locator('[data-history-panel="delivery"] .cmac-delivery form').first().isVisible());await shot(p,'after-touch-receipt');await p.getByRole('button',{name:'Open menu',exact:true}).tap();await p.locator('[data-workspace-action="theme"]').click();await p.keyboard.press('Escape');await shot(p,'after-dark-390');check('Dark mode retains the fulfilment content',await p.locator('#furniture-coordination').isVisible());}
    await c.close();
  }
  const c=await b.newContext({viewport:{width:844,height:390},hasTouch:true}),p=await c.newPage();listen(p);await signIn(p);await p.evaluate(()=>FurnitureFulfilment.installSamples());await p.reload();await open(p,'CMAC-2026-2102');await shot(p,'after-low-height');check('Low-height view retains a scrollable workspace',await p.locator('#main').isVisible());await c.close();
}
async function network(b){
  const c=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),p=await c.newPage();listen(p);const cd=await c.newCDPSession(p);await cd.send('Network.enable');await cd.send('Network.emulateNetworkConditions',{offline:false,downloadThroughput:200*1024,uploadThroughput:90*1024,latency:400});
  await signIn(p);await p.evaluate(()=>FurnitureFulfilment.installSamples());await p.reload();await open(p,'CMAC-2026-2102');await p.locator('.cmac-next').getByRole('button',{name:'Confirm receipt',exact:true}).tap();await shot(p,'after-3g');check('Throttled 3G reaches a working CMAC receipt form',await p.locator('[data-history-panel="delivery"] .cmac-delivery form').first().isVisible());
  await receipt(p,4,0,true);await p.reload();await p.locator('[data-resource-toggle="files"]').click();await p.locator('[data-resource-panel="files"] [data-evidence-status]').filter({hasText:'Available'}).first().waitFor();check('Evidence saves and recovers under throttled 3G',true);
  await c.close();
}
(async()=>{const b=await chromium.launch({headless:true});try{await flow(b);await creation(b);await checklistFollowing(b,'Combination');await checklistFollowing(b,'Recycle');await resilience(b);await widths(b);await network(b);check('No browser runtime errors',errors.length===0);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({at:new Date().toISOString(),checks,errors,widths:[320,390,768,1024,1440],touch:'Chromium emulation',network:'400ms latency; 200KB/s download, 90KB/s upload',published:false},null,2));}finally{await b.close();}})().catch(e=>{fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({checks,errors,error:e.stack},null,2));console.error(e);process.exitCode=1;});
