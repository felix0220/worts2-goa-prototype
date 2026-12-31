// Run on an isolated origin with the existing test runner. No saved profile is used.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const origin = process.env.DEMO_URL;
const out = path.join(process.env.TEST_OUT, 'information');
const evidence = [], errors = [];

function check(label, condition) {
  assert(condition, label);
  evidence.push(label);
  console.log('PASS ' + label);
}

async function open(browser, options = {}, policy = true) {
  const context = await browser.newContext({ timezoneId: 'America/Edmonton', reducedMotion: 'reduce', ...options });
  const page = await context.newPage();
  page.on('pageerror', err => errors.push(err.message));
  page.setDefaultTimeout(8000);
  await page.clock.setFixedTime(new Date('2026-12-28T20:00:00Z'));
  if (!policy) await page.route('**/timing-policy.json', route => route.abort());
  await page.goto(origin);
  for (const name of ['Continue as Kevin', 'Skip tour']) await button(page, name).click();
  await button(page, 'Create Work Order').first().waitFor();
  return page;
}

const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' });
const field = (root, name) => root.locator(`goa-input[name="${name}"] input,goa-textarea[name="${name}"] textarea`).first();
async function type(page, name, text) {
  const control = field(page, name);
  await control.fill(text);
  await control.press('Tab');
}
async function pick(root, name, value) {
  const host = root.locator(`goa-dropdown[name="${name}"]`);
  const label = await host.locator(`goa-dropdown-item[value="${value}"]`).getAttribute('label');
  await host.getByRole('combobox').click();
  await host.getByText(label, {exact: true}).first().click();
}

async function legacy(page) {
  const values = await page.evaluate(async () => {
    const D = FurnitureDemo, F = FurnitureFulfilment;
    const draft = { category: 'Furniture', subtype: 'Combination', guidedIntake: true, item: 'Task chair',
      quantity: 4, newItem: 'Meeting table', newQuantity: '2', files: [
        {id: 'one', name: 'Room.pdf', docType: 'floorplan'}, {id: 'two', name: 'Room.pdf', docType: 'photos'}] };
    const source = { id: 'test', facts: { subtype: 'Combination', quantity: 4,
      attachments: [{id:'two'}, {id:'one'}, {id:'unknown', name:'Room.pdf'}] } };
    const old = JSON.stringify([source, draft]);
    const projected = D.submittedFacts(source, draft);
    const [oldLine, newLine] = projected.items;
    const quote = (values) => {
      try { return D.estimateFor(newLine, values); }
      catch (e) { return e.field; }
    };
    const priced = quote({unit:'299.99', delivery:'0'});
    const total = lines => WORTS_PRICING.normalize({lines}).total;
    F.installSamples();
    const damaged = F.record('CMAC-2026-2105');
    const reported = F.receivingOverview(damaged);
    const ambiguous = structuredClone(damaged);
    ambiguous.fulfilment.issues.push({note:'Another open issue'});
    const wrong = structuredClone(damaged);
    wrong.fulfilment.deliveries[0].receipt.lines[0].accepted += 1;
    const links = {stage: 'shared', proposals: [{version:2}], handoffs: [
      {kind:'proposal', version:1, expires:'2027-02-14'},
      {kind:'proposal', version:2, expires:'2026-12-24'},
      {kind:'proposal', version:2, revoked:true, expires:'2027-02-14'},
      {kind:'proposal', version:2, recipient:'Current', expires:'2027-02-14'},
      {kind:'delivery', version:2, expires:'2027-02-14'}]};
    const active = D.proposalLinks(links).active.map(h => h.recipient);
    links.handoffs[3].expires = '';
    return {
      original: old === JSON.stringify([source, draft]),
      files: projected.attachments.map(file => file.docType || '-').join('/'),
      typed: projected.quantity === 6 && newLine.name === 'Meeting table' && newLine.quantity === 2,
      skip: !D.purchaseFor(D.submittedFacts(source, {...draft, intakeNeeds:['Move and rearrange']})) &&
        !D.purchaseFor(D.submittedFacts(source, {...draft, newQuantity:'1.5'})),
      source: Boolean(D.coverageIssue(projected, [oldLine, {...newLine, type:'Recycled'}])),
      kind: Boolean(D.coverageIssue(projected, [oldLine, {...newLine, kind:'Cabinet'}])),
      checks: [quote({unit:'0',delivery:0}), quote({unit:'1.005', delivery:0}), quote({unit:42,delivery:''}), quote({unit:42,delivery:0,depth:'-2'})],
      money: [total([oldLine]), total([oldLine,newLine]), total([oldLine, priced]),
        total([{...priced,delivery:''}]), total([{...oldLine,unit:42000,delivery:1}])],
      affected: reported?.affected?.map(x => [x.damaged, x.accepted]),
      uncertain: !F.receivingOverview(ambiguous) && !F.receivingOverview(wrong),
      active, expired: !!D.stageFor(links).needsProposalLink
    };
  });
  check('A pre-grid receipt projects the typed purchase without changing the files or original object', values.original && values.typed);
  check('Identical names are resolved by attachment id, with no fabricated purpose for unknown ids', values.files === 'photos/floorplan/-');
  check('An equal grand total cannot substitute a wrong source or furniture type', values.source && values.kind);
  check('Incomplete quantities do not create a purchase', values.skip);
  assert.deepEqual(values.checks, ['purchase-unit', 'purchase-unit', 'purchase-delivery', 'purchase-depth']);
  check('New items require a positive amount and valid optional measurements. Free delivery is explicit', true);
  assert.deepEqual(values.money, [0, null, 59998, null, 0]);
  check('Unknown amounts stay unknown. Recycled furniture stays free, including old estimates', true);
  check('One issue reconciles three accepted and one damaged. Conflicting receipts do not infer a count',
    values.affected?.[0]?.join('/') === '1/3' && values.uncertain);
  check('Only actionable links from this proposal count. Missing expiry returns action to CMAC',
    values.active.join() === 'Current' && values.expired);
}


async function mixed(page) {
  const next = page.locator('goa-button[data-action="continue"]:visible').first();
  await button(page, 'Create Work Order').first().click();
  await page.locator('[data-intake-card="Furniture"] .intake-description').click();
  await pick(page, 'furnitureNeed', 'Reuse some and buy the rest');
  await page.locator('#intake-apply').click();
  await next.click();
  // One route to each affected section. Detailed messages stay with real fields.
  await next.click();
  const summary = page.locator('[data-validation-summary]');
  await summary.waitFor();
  check('An empty mixed form groups corrections by location, contact, items and dates',
    await summary.locator('a').count() === 4 && await summary.locator('[data-action="error:quantity"]').count() === 0);
  assert.match(await page.locator('#field-item').getAttribute('error'),/inventory/);
  await summary.locator('[data-action="error:site"]').click();
  await page.waitForFunction(()=>document.activeElement?.getAttribute('name') === 'site');
  await summary.locator('[data-action="error:facility"]').click();
  const facility = page.locator('goa-dropdown[name="facility"] goa-dropdown-item[value*="McDougall"]').first();
  await pick(page, 'facility', await facility.getAttribute('value'));
  await type(page, 'floor', 'Floor 2, west office');
  await button(page, 'Use my details').click();
  const me = await page.evaluate(() => WORTS_PRODUCT.content.profile);
  assert.equal(await field(page, 'site').inputValue(),me.name);
  assert.equal(await field(page, 'sitePhone').inputValue(),me.phone);
  assert.equal(await field(page, 'siteEmail').inputValue(),me.email);
  await type(page, 'siteEmail','');
  await type(page, 'site', 'Taylor Singh');
  await type(page, 'sitePhone', '403-555-0130');
  await button(page, 'Use my details').click();
  await button(page.locator('#action-modal'),'Cancel').click();
  await page.locator('.alternate-contact goa-details').getByText('Alternate contact (recommended)', {exact:true}).click();
  await type(page,'alternate','Morgan Lee');
  await field(page,'alternatePhone').fill('403-555-0148');
  await button(page,'Remove alternate contact').click();
  await button(page.locator('#action-modal'),'Remove').click();
  check('Cancelling contact replacement and removing a backup leave the on-site name and number intact',
    await field(page,'site').inputValue()==='Taylor Singh' && await field(page,'sitePhone').inputValue()==='403-555-0130'
    && !await field(page,'alternate').inputValue() && !await field(page,'alternatePhone').inputValue());
  await page.locator('#furniture-demo-inventory [data-catalogue-group="seating"]').click();
  const preview = page.locator('[data-inventory-id="ST-CHR-122"] .catalogue-product-media');
  const drawer = page.locator('#inventory-detail');
  const qty = page.locator('[data-inventory-quantity="ST-CHR-122"] input');
  const quantity = drawer.locator('goa-input input');
  await preview.click();
  await quantity.fill('44');
  await drawer.getByText(/Above sample/).waitFor();
  await quantity.fill('0');
  await drawer.locator('[data-apply]').click();
  await drawer.locator('goa-form-item[error]').waitFor();
  await quantity.fill('4');
  await drawer.locator('[data-apply]').click();
  await drawer.waitFor({state:'detached'});
  assert.equal(await qty.inputValue(),'4');
  await preview.click();
  assert.equal(await quantity.inputValue(),'4');
  await quantity.fill('8');
  await page.keyboard.press('Escape');
  await drawer.waitFor({state:'detached'});
  check('The preview checks quantity and Escape preserves the four selected chairs',await qty.inputValue()==='4');
  await type(page, 'newItem','Meeting table');
  await type(page, 'newQuantity','2');
  const firstDate = page.locator('[data-date-trigger="dateRecycled"]');
  const secondDate = page.locator('[data-date-trigger="dateNew"]');
  const calendar = page.locator('#required-on-site-calendar');
  const choose = page.locator('[data-action="dialog:use-date"]');
  await firstDate.click();
  assert.equal(await choose.getAttribute('disabled'),'true');
  const day = calendar.getByText('18',{exact:true}).first();
  await day.click();
  await choose.locator('text=/Use .*18/').waitFor();
  assert.equal(await firstDate.getAttribute('data-value'),'');
  await page.keyboard.press('Escape');
  await calendar.waitFor({state:'hidden'});
  assert.equal(await firstDate.getAttribute('data-value'),'');
  await firstDate.click();
  await day.click();
  await choose.click();
  await calendar.waitFor({state:'hidden'});
  assert.match(await firstDate.getAttribute('data-value'),/-18$/);
  assert.equal(await secondDate.getAttribute('data-value'),'');
  await page.locator('[data-action="clear-date:dateRecycled"]').click();
  check('Selecting and cancelling never writes a date, and confirmation affects just one furniture source',
    await firstDate.getAttribute('data-value')==='' && await secondDate.getAttribute('data-value')==='');
  const suggested = page.getByText('Use suggested date', {exact:true});
  await suggested.first().click();
  await suggested.last().click();
  const dateValues = () => page.locator('#sec-timing [data-timing-date]').evaluateAll(fields=>fields.map(field=>{
    const control = field.firstElementChild;
    return control.dataset.value ?? control.getAttribute('value');
  }));
  const expected = await dateValues();
  await page.getByText('One date for all furniture', {exact:true}).first().click();
  await page.getByText('Separate dates for recycled and new furniture', {exact:true}).first().click();
  assert.deepEqual(await dateValues(), expected);
  check('Changing the date mode restores both source-specific dates', expected.length === 2 && expected.every(Boolean));
  await next.click();

  const file = page.locator('goa-file-upload-input[testid="request-upload"] input[type=file]');
  const cards = page.locator('#files .file');
  const plan = fs.readFileSync(path.join(__dirname, 'fixtures', 'A-201.pdf'));
  const files = [plan, Buffer.concat([plan, Buffer.from('\n% Another drawing\n')])];
  const purposes = ['floorplan', 'other'];
  for (let index = 0; index < files.length; index++) {
    await file.setInputFiles({name:'Room.pdf', mimeType:'application/pdf', buffer:files[index]});
    await pick(cards.nth(index), 'filePurpose', purposes[index]);
  }
  const key = await cards.evaluateAll(rows => rows.map(row => row.dataset.fileId));
  check('Two identically named attachments are distinct', key.length === 2 && key[0] !== key[1]);
  await file.setInputFiles({name:'Oversized.pdf',mimeType:'application/pdf',buffer:Buffer.alloc(10*1024*1024+1)});
  await page.getByText(/file must be less than 10\s?MB/i).first().waitFor();
  check('An oversize attachment cannot displace an existing file', await cards.count() === 2);
  await button(page, 'Save draft').click();
  await page.locator('#save-state').filter({hasText:/Saved/}).waitFor();
  await page.addInitScript(id=>{
    if (!location.hash.includes('draft') || sessionStorage.getItem('test-skip-recovery')) return;
    sessionStorage.setItem('test-skip-recovery', 'once');
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function(key) {
      if (this.name === 'files' && String(key).endsWith(':'+id)) {
        IDBObjectStore.prototype.get = get;
        throw new Error('Simulated read failure for one attachment');
      }
      return get.apply(this, arguments);
    };
  },key[0]);
  await page.reload();
  const failed = page.locator(`#files [data-file-id="${key[0]}"]`);
  const ready = page.locator(`#files [data-file-id="${key[1]}"]`);
  await button(failed, 'Retry loading').waitFor();
  await button(ready, 'Download').first().waitFor();
  await button(failed, 'Retry loading').click();
  await button(failed, 'Download').first().waitFor();
  check('A transient read failure and retry target one specific attachment, preserving the other', true);
  await cards.nth(1).locator('goa-dropdown[name="filePurpose"]').waitFor();
  for (let i = 0; i < key.length; i++) {
    const row = page.locator(`#files [data-file-id="${key[i]}"]`);
    assert.equal(await row.locator('goa-dropdown').getAttribute('value'), purposes[i]);
  }
  check('Saved draft restores both file purposes by id', true);
  await next.click();
  await page.getByRole('heading', {name:'Review & Submit',level:1}).waitFor();
  const snapshot = () => page.locator('[data-file-readonly="true"] .file-purpose-summary dd').allInnerTexts();
  const labels = await page.evaluate(keys => keys.map(key => WORTS_INTAKE.filePurposes[key]), purposes);
  assert.deepEqual(await snapshot(), labels);
  await page.locator('[data-action="edit-date:dateNew"]').click();
  const dates = page.locator('#sec-timing');
  await dates.locator('.date-kept time').waitFor();
  assert.deepEqual(await dateValues(),[expected[1]]);
  await dates.locator('[data-date-trigger="dateNew"]').click();
  await day.click();
  await choose.locator('text=/Use .*18/').waitFor();
  await button(page.locator('#action-modal'),'Cancel').click();
  await calendar.waitFor({state:'hidden'});
  assert.deepEqual(await dateValues(),[expected[1]]);
  await dates.locator('[data-action="clear-date:dateNew"]').click();
  assert.equal(await dates.locator('.date-kept time').getAttribute('datetime'), expected[0]);
  assert.deepEqual(await dateValues(),['']);
  await button(page,'Return to Review').click();
  await dates.locator('goa-form-item[data-field="dateNew"][error]:not([error=""])').waitFor();
  await dates.locator('[data-action="use-planning-date:dateNew"]').click();
  await button(page,'Return to Review').click();
  await page.locator('[data-action="edit-date:dateNew"]').waitFor();
  assert.deepEqual(await page.locator('.requested-by time').allTextContents(), expected);
  check('Editing one required date keeps the other visible and read-only, blocks a missing date, and returns directly to Review',true);
  await button(page, 'Edit Attachments').click();
  await button(page, 'Return to Review').click();
  await page.getByRole('heading', {name:'Review & Submit',level:1}).waitFor();
  assert.deepEqual(await snapshot(), labels);
  await next.click();
  await page.getByRole('heading', {name:'Request submitted',level:1}).waitFor();
  assert.deepEqual(await snapshot(), labels);
  check('Review and read-only receipt retain both purposes without receipt edit links', !(await page.locator('[data-action^="edit-date:"]').count()));

  await page.getByRole('link',{name:'Open work order'}).click();
  await page.locator('.work-order-process').waitFor();
  const ref = new URL(page.url()).hash.split('/')[2], workOrder = page.url();
  const staff = await page.context().newPage();
  await staff.clock.setFixedTime(new Date('2026-12-28T20:10:00Z'));
  staff.on('pageerror', e => errors.push(e.message));
  staff.setDefaultTimeout(8000);
  await staff.goto(origin + 'frc.html');
  await button(staff,'Continue as Jordan Bennett').click();
  await staff.evaluate(() => {location.hash = '/requests';});
  await staff.getByRole('link',{name:ref, exact:true}).first().click();
  await button(staff,'Start review').waitFor();
  const record = await staff.evaluate(async ref => {
    const r = FurnitureFulfilment.record(ref);
    const data = await Promise.all(r.facts.attachments.map(async x => [x.id, x.name, x.docType,
      Array.from(new Uint8Array(await (await FurnitureFulfilment.loadFile(ref,x)).arrayBuffer()))]));
    return {lines:r.facts.items.map(x=>[x.quantity,x.name]), data,
      timing: WORTS_TIMING.requiredRows(r.facts).map(row=>row[1])};
  }, ref);
  assert.deepEqual(record.data, files.map((buffer,i) => [key[i],'Room.pdf',purposes[i],Array.from(buffer)]));
  assert.deepEqual(record.lines, [[4,'Black mesh task chair'],[2,'Meeting table']]);
  check('FRC receives the two original byte sequences and two requested lines, with different dates',
    record.timing.length === 2 && record.timing[0] !== record.timing[1]);
  await button(staff,'Start review').click();
  const question = staff.getByText('Ask for more information', {exact:true});
  await question.click();
  const questionPanel=staff.locator('#frc-question-panel');
  await button(questionPanel, 'Request information').click();
  await questionPanel.locator('.furniture-error:not(:empty)').waitFor();
  assert.equal(await staff.evaluate(id=>FurnitureFulfilment.record(id).stage,ref),'reviewing');
  await button(questionPanel, 'Ask for desk widths').click();
  assert.match(await field(staff, 'frc-question').inputValue(),/millimetres/);
  await type(staff, 'frc-question', 'Confirm the opening?');
  const previousSize=staff.viewportSize();
  await staff.setViewportSize({width:320,height:844});
  await field(staff, 'frc-question').waitFor();
  await staff.evaluate(()=>document.fonts.ready);
  check('At 320 px the question, answer field and actions fit in front of the mobile menu',
    await questionPanel.evaluate(el=> document.elementFromPoint(32,40)===el &&
      [...el.querySelectorAll('goa-button,goa-textarea')].filter(n=>!n.hidden).every(n=>{
        const r=n.getBoundingClientRect();
        return r.width>0 && r.left>=0 && r.right<=innerWidth+1 && n.scrollWidth<=n.clientWidth+1;
      })));
  await staff.keyboard.press('Escape');
  await questionPanel.waitFor({state:'hidden'});
  await staff.locator('[data-question-open]:focus-within').waitFor();
  check('Both review actions fit inside the staff decision panel',await staff.locator('.frc-intake-actions').evaluate(el=>{
    const box=el.closest('.intake-decision').getBoundingClientRect();
    return [...el.querySelectorAll('goa-button')].every(b=>b.getBoundingClientRect().left>=box.left && b.getBoundingClientRect().right<=box.right+1);
  }));
  await staff.setViewportSize(previousSize);
  await question.click();
  check('Opening and closing the question preserves unsent text', await field(staff,'frc-question').inputValue() === 'Confirm the opening?');
  await type(staff, 'frc-question', '');
  await button(questionPanel,'Cancel').click();
  await questionPanel.waitFor({state:'hidden'});
  await button(staff, 'Assign to Furniture Coordinator').click();
  const prepare = button(staff,'Prepare proposal');
  await prepare.click();
  await staff.locator('.purchase-estimate goa-input[name="purchase-unit"][error]').waitFor();
  check('A missing estimate cannot publish a partial proposal',
    await staff.evaluate(ref => FurnitureFulfilment.record(ref).proposals.length === 0,ref));
  await type(staff,'purchase-unit','420');
  await type(staff,'purchase-delivery','0');
  await staff.locator('.purchase-estimate').getByText('Match to request (internal)',{exact:true}).click();
  await type(staff,'purchase-matchNote','Private purchase note');
  const chair = staff.getByLabel('Black mesh task chair quantity');
  await chair.fill('5');
  await chair.press('Tab');
  await staff.locator('#quote-estimate goa-badge[content="Above warehouse stock"]').waitFor();
  await prepare.click();
  check('Above-stock quantity cannot advance the request', await staff.evaluate(ref => FurnitureFulfilment.record(ref).stage === 'assigned',ref));
  await staff.locator('.frc-proposal-match:has([data-match-note="ST-CHR-122"])').getByText('Match to request (internal)',{exact:true}).click();
  await staff.locator('[data-match-note="ST-CHR-122"] textarea').fill('Private chair note');
  // Reproduce a fast correction and submit without giving the deferred _change
  // callback a chance to mask a stale quantity or a duplicate proposal.
  const prepareButton = await prepare.elementHandle();
  await chair.evaluate((input, action) => {
    input.value = '4';
    input.dispatchEvent(new Event('input', {bubbles:true, composed:true}));
    action.click();
  }, prepareButton);
  await prepareButton.dispose();
  check('Immediate submission after a stock correction uses the last quantity exactly once',
    await staff.evaluate(ref => {
      const proposals = FurnitureFulfilment.record(ref).proposals;
      return proposals.length === 1 && proposals[0].lines.find(line=>line.id === 'ST-CHR-122')?.quantity === 4;
    },ref));
  await staff.locator('.f03-proposal').first().waitFor();
  await page.goto(workOrder);
  // An open work order can keep the inspected chapter when a different tab updates it.
  await page.locator('[data-process-open="costed"][aria-current="step"]').click();
  const panel = page.locator('[data-history-panel="proposal"]').first();
  await panel.waitFor({state:'attached'});
  if (await panel.getAttribute('open') === null) await panel.locator(':scope > summary').click();
  await panel.getByText(/Private purchase note/).first().waitFor();
  check('CMAC sees the item notes and the estimate covers only the two purchased items',
    (await panel.innerText()).includes('Private chair note') && await page.evaluate(ref =>
      WORTS_PRICING.total(FurnitureFulfilment.record(ref).proposals.at(-1)) === 84000,ref));
  await button(page,'Share with client').click();
  const form = page.locator('#cmac-proposal-sharing');
  await form.locator('goa-checkbox[name="alex"] .f04-contact-name').click();
  await type(form,'handoff-note','Check the overall dimensions.');
  await button(form,'Create proposal links').click();
  await button(page,'View proposal links').click();
  const link = page.getByRole('link',{name:'Open response form'}).first();
  const href = new URL(await link.getAttribute('href'), page.url()).href;
  const exportState = await page.evaluate(ref => {
    const F = FurnitureFulfilment, r = F.record(ref);
    const latest = r.handoffs.at(-1);
    return [latest.snapshot, r.emails.at(-1)?.proposal, F.external(latest.token).snapshot].map(x => JSON.stringify(x));
  }, ref);
  check('Recipient snapshots omit both internal notes, source attachments and their names',
    exportState.every(text => text.includes('Meeting table') && !/Private|Room\.pdf/.test(text)));
  const client = await page.context().newPage();
  client.setDefaultTimeout(8000);
  client.on('pageerror', e => errors.push(e.message));
  await client.clock.setFixedTime(new Date('2026-12-28T20:20:00Z'));
  await client.goto(href);
  const external = client.locator('#external-content');
  await external.locator('form').waitFor();
  const visible = await external.innerText();
  check('External view preserves the recipient message and furniture, with no private text',
    visible.includes('Check the overall dimensions.') && visible.includes('Meeting table') &&
    visible.includes('Black mesh task chair') && !/Private|Room\.pdf/.test(visible));
  await button(client,'Go to response').click()
  check('Go to response moves focus to the decision heading', await client.locator('#client-decision h2:focus').count() === 1);
  await type(client,'external-person','Alex Rivera');
  await pick(client,'external-choice','changes');
  await button(client,'Submit response').click();
  await client.locator('.cmac-form-feedback').filter({hasText:'Describe'}).waitFor();
  check('A change request cannot be submitted without an explanation',
    await page.evaluate(ref=>FurnitureFulfilment.record(ref).stage === 'shared',ref));
  await type(client,'external-note','The desk opening is 630 mm wide.');
  await button(client,'Submit response').click();
  await client.getByRole('heading',{name:'Response received'}).waitFor();
  await page.locator('[data-client-feedback]').getByText(/630 mm/).first().waitFor();
  await staff.getByRole('heading',{name:'Prepare proposal', exact:true}).waitFor();
  const recordedTime = await page.locator('[data-client-feedback] time').first().innerText();
  check('The recipient, CMAC and FRC see one timestamp for the same feedback including the Alberta zone',
    recordedTime.includes('1:20') && recordedTime.includes('MST') &&
    (await external.innerText()).includes(recordedTime) &&
    (await staff.getByText(/Alex Rivera · Proposal v1/).first().innerText()).includes(recordedTime));
  check('CMAC and the coordinator receive the actual feedback, keeping the prior values for revision',
    (await field(staff,'purchase-unit').inputValue()) === '420.00' && (await field(staff,'purchase-delivery').inputValue()) === '0.00');
  await staff.close();
  await client.close();
}



async function workspace(browser) {
  const page = await open(browser,{viewport:{width:1024,height:768}});
  const metrics = page.locator('[data-dashboard-jump]:visible');
  const getCounts = () => metrics.evaluateAll(xs=>xs.map(x=>x.getAttribute('aria-label')));
  const monthly = await getCounts();
  await pick(page,'dashboardClosedPeriod','week');
  await page.locator('[data-dashboard-jump="closed"][aria-label*="week"]:visible').waitFor();
  const weekly = await getCounts();
  check('Closed period does not change the other three metrics',
    weekly.length === 4 && weekly[3] !== monthly[3] && weekly.slice(0,3).join() === monthly.slice(0,3).join());
  // Wait for GOA to return focus from the option popup to its own trigger
  // before starting the next keyboard interaction.
  await page.locator('goa-dropdown[name="dashboardClosedPeriod"]:focus-within').waitFor();
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  for (const area of ['active','attention','others','closed']) {
    const card = page.locator(`[data-dashboard-jump="${area}"]:visible`);
    await card.press('Enter');
    const heading = page.locator('#dashboard-orders-heading');
    await heading.waitFor();
    await page.locator('#dashboard-orders-heading:focus').waitFor();
    assert.equal(await card.getAttribute('aria-pressed'),'true',area);
  }
  check('All four queue views move keyboard focus to their destination', true);
  await page.getByRole('button',{name:'View all 3 drafts',exact:true}).press('Enter');
  await page.locator('#list-scopes [data-action="list-scope:drafts"][aria-pressed=true]').waitFor();
  check('Draft view opens directly',await page.locator('#search-feedback').innerText()==='3 requests');
  await page.evaluate(()=>location.hash='/dashboard');
  await page.locator('#dashboard-drafts').waitFor();
  await page.keyboard.press('Control+k');
  await field(page,'workspaceSearch').fill('chairs');
  const dialog = page.locator('#workspace-search-modal');
  await dialog.getByRole('link',{name:/DRAFT-2026-002/}).first().waitFor();
  await dialog.getByRole('link',{name:/PR-2026-1060/}).first().waitFor();
  await button(dialog,'Close the modal').click();
  await dialog.waitFor({state:'hidden'});
  await page.keyboard.press('Control+k');
  await field(page,'workspaceSearch').waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  check('Global search finds requests and drafts. Close and Escape both dismiss it', true);
  await page.evaluate(()=>{location.hash='/request/PR-2026-1060/activity'});
  const mismatch=page.locator('.record-summary .type-check');
  await mismatch.waitFor();
  const summaryText=await page.locator('.record-summary').innerText();
  const channels=await page.evaluate(()=>[
    WORTS_PRODUCT.initial('PR-2026-1060').order.snapshot.subtype,
    FurnitureFulfilment.record('PR-2026-1060').facts.subtype
  ]);
  check('A sourcing conflict appears once. The receipt and coordination record retain both original values',
    await mismatch.count()===1 && (await mismatch.innerText()).includes('Purchase New') &&
    (await mismatch.innerText()).includes('Recycle') && !summaryText.includes('Coordination record sourcing route') &&
    channels[0]==='Purchase New' && channels[1]==='Recycle');
  const visit = name => page.getByRole('menuitem',{name,exact:true}).click();
  await visit('My Requests');
  await field(page,'requestSearch').fill('no-such-record-4221');
  await button(page,'Clear search and filters').click();
  await page.getByRole('link',{name:/PR-2026-1027/}).first().waitFor();
  check('One reset restores the list and clears the empty search', await field(page,'requestSearch').inputValue() === '');
  await visit('Admin');
  await page.locator('goa-radio-item[name="workspaceTheme"][value="dark"]').click();
  await page.locator('html[data-theme="dark"]').waitFor();
  await button(page,'View account details').click();
  await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#demo-account-modal').waitFor({state:'detached'});
  await button(page,'View account details').click();
  await button(page,'Close the modal').click();
  await page.locator('#demo-account-modal').waitFor({state:'detached'});
  await visit('Get help');
  const disclosure = page.locator('goa-details[heading="How do I count workstations?"] summary');
  await disclosure.press('Enter');
  await page.getByText(/Count each workstation affected/).first().waitFor();
  await disclosure.press('Space');
  await page.getByText(/Count each workstation affected/).first().waitFor({state:'hidden'});
  await button(page, 'Replay five-step guide').click();
  await button(page,'Skip tour').click();
  check('Dark theme, account, accessible help and replay work together', true);
  await button(page,'Kevin · CMAC').click();
  await button(page,'Sign out').click();
  await button(page,'Continue as Kevin').click();
  await page.locator('#main .dashboard-greeting').waitFor();
  await button(page,'Create Work Order').first().waitFor();
  check('Returning after sign-out retains the chosen theme without forcing the tour',
    !await button(page,'Skip tour').isVisible() && await page.locator('html').getAttribute('data-theme') === 'dark');
  await page.context().close();
}

async function noPolicy(browser) {
  const page = await open(browser,{viewport:{width:390,height:844},hasTouch:true},false);
  await page.evaluate(()=> {location.hash='/draft/LOCAL-CHAIR14/2';});
  await page.getByText('Suggestions unavailable. Enter the date you need.',{exact:true}).first().waitFor();
  await page.setViewportSize({width:320,height:844});
  const groups=page.locator('.catalogue-group:visible');
  await groups.first().waitFor();
  await page.evaluate(()=>document.fonts.ready);
  check('At 320 px each category count is fully inside its touch target',
    await groups.evaluateAll(nodes=>nodes.length>=4 && nodes.every(el=>{
      const box=el.getBoundingClientRect(),count=el.querySelector('[data-group-count]').getBoundingClientRect();
      return box.height>=44 && count.right<=box.right && count.left>box.left && el.scrollWidth<=el.clientWidth+1;
    })));
  await page.locator('[data-catalogue-group="seating"]').tap();
  await page.setViewportSize({width:1024,height:844});
  const specs=page.locator('[data-inventory-id="ST-CHR-122"] goa-details');
  await specs.locator('summary').tap();
  await specs.locator('dt').first().waitFor();
  check('Labels fit the expanded tablet specifications', await specs.locator('dt').evaluateAll(nodes=>
    nodes.length>2 && nodes.every(el=>el.scrollWidth<=el.clientWidth+1)));
  await specs.locator('summary').tap();
  await page.setViewportSize({width:390,height:844});
  await button(page.locator('[data-inventory-id="ST-CHR-122"]'), /^Add .+ to your list$/).tap();
  await type(page,'inventory-quantity-ST-CHR-122','4');
  await page.locator('[data-catalogue-group="tables"]').tap();
  await button(page.locator('[data-inventory-id="ST-TBL-701"]'), /^Add .+ to your list$/).tap();
  await type(page,'inventory-quantity-ST-TBL-701','2');
  const stock = await page.locator('[data-inventory-quantity] input').evaluateAll(els=>els.map(e=>e.value));
  check('Touch selection retains four chairs and two recycled tables as two separate rows', stock.length===2 && stock.includes('4') && stock.includes('2'));
  const date = page.locator('#sec-timing goa-input[name="date"] input');
  await date.fill('2027-02-12');
  await date.press('Tab');
  await page.locator('[data-action="date-mode"]').tap();
  const picker=page.locator('#required-on-site-calendar');
  await picker.getByText('14',{exact:true}).first().tap();
  await page.locator('[data-action="dialog:use-date"]').filter({hasText:/Use .*14/}).waitFor();
  await button(page.locator('#action-modal'),'Cancel').tap();
  await picker.waitFor({state:'hidden'});
  check('With planning policy unavailable, a manually entered date remains usable without invented guidance',
    await date.inputValue() === '2027-02-12' && !await button(page,'Use suggested date').isVisible());
  await page.context().close();
}

(async () => {
  fs.mkdirSync(out,{recursive:true});
  const browser = await chromium.launch();
  try {
    await workspace(browser);
    await noPolicy(browser);
    const desktop = await open(browser);
    await legacy(desktop);
    await mixed(desktop);
    check('No runtime errors in the requester, staff and recipient pages', !errors.length);
    fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify({evidence, errors}, null, 2));
  } catch (error) {
    for (const context of browser.contexts()) for (const [i, p] of context.pages().entries()) {
      if (!p.isClosed()) await p.screenshot({path:path.join(out, 'unexpected-' + i + '.png')}).catch(() => {});
    }
    throw error;
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
