const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('playwright');

const origin = process.env.DEMO_URL;
const out = path.join(process.env.TEST_OUT, 'f06');
const checks = [];
const errors = [];

function pass(name) {
  checks.push(name);
  console.log('PASS', name);
}

async function signIn(page, route = '/dashboard') {
  await page.goto(origin + 'requester.html#' + route, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Continue as Kevin', exact: true }).click();
  if (route === '/dashboard') await page.locator('#f17-guide').waitFor();
  const skip = page.getByRole('button', { name: 'Skip tour', exact: true });
  if (await skip.isVisible()) await skip.click();
  await page.locator('html[data-demo-auth="in"]').waitFor();
}

function go(page, route) {
  return page.evaluate(route => { location.hash = route; }, route);
}

function shot(page, name) {
  return page.screenshot({ path: path.join(out, name + '.png'), animations: 'disabled', timeout: 30000 });
}

async function search(page, phone) {
  const requests = page.locator('goa-input[name="requestSearch"] input');
  const feedback = page.locator('#search-feedback');
  const result = page.locator(phone ? '.requests-card-region a' : '.requests-table-region tbody a');
  await signIn(page);
  const dashboard = page.locator('.dashboard-queue [data-card-reference="PR-2026-1027"]');
  await dashboard.waitFor();
  assert.equal(await dashboard.locator('.request-card__description').textContent(), 'Fourteen task chairs');
  assert.equal(await dashboard.locator('.queue-owner').getAttribute('title'),'Joy · Furniture Coordinator');
  assert.match(await dashboard.locator('.request-card__location').textContent(),/McDougall Centre/);
  assert.equal(await dashboard.locator('.request-card__location').isVisible(),!phone);
  assert.equal(await dashboard.locator('goa-badge[content="Awaiting client decision"]').count(), 1);
  if (phone) await page.getByRole('button', { name: 'Open menu', exact: true }).tap();
  const trigger = page.locator('#workspace-search');
  if (phone) await trigger.tap();
  else await page.keyboard.press('Control+k');
  const workspace = page.locator('goa-input[name="workspaceSearch"] input');
  await workspace.fill('Fourteen task chairs West Office');
  const workspaceResult = page.locator('#workspace-search-results a').filter({ hasText: 'PR-2026-1027' });
  await workspaceResult.waitFor();
  const workspaceRow = workspaceResult.locator('xpath=ancestor::li[1]');
  assert.match(await workspaceRow.innerText(), /Fourteen task chairs.*McDougall Centre.*west office/s);
  assert.equal((await workspaceRow.innerText()).match(/McDougall Centre/g).length, 1);
  assert.equal(await workspaceRow.locator('goa-badge[content="Awaiting client decision"]').count(), 1);
  if (phone) {
    await workspace.fill('McDougall');
    await workspaceResult.waitFor();
    await shot(page, 'mobile-workspace-search');
    const title = await workspaceRow.locator('.workspace-search-title').boundingBox();
    await page.touchscreen.tap(title.x + title.width / 2, title.y + title.height / 2);
    await page.getByRole('heading', { name: 'Fourteen task chairs', exact: true }).waitFor();
    const identity = await page.locator('.order-identity').innerText();
    assert.match(identity, /McDougall Centre.*west office/);
    assert.equal(identity.match(/McDougall Centre/g)?.length,1);
    await page.getByRole('button', { name: 'Open menu', exact: true }).tap();
    await trigger.tap();
    await page.getByRole('button', { name: 'Close the modal', exact: true }).tap();
    await workspace.waitFor({ state: 'detached' });
    await page.setViewportSize({ width: 844, height: 390 });
    await page.keyboard.press('Control+k');
    await page.locator('goa-drawer#workspace-search-modal').getByRole('button', { name: /close/i }).click();
    await workspace.waitFor({ state: 'detached' });
    await page.setViewportSize({ width: 390, height: 664 });
  } else {
    await workspace.fill('DRAFT-2026-001');
    await page.locator('#workspace-search-results a').filter({ hasText: 'DRAFT-2026-001' }).waitFor();
    await page.keyboard.press('Escape');
    await workspace.waitFor({ state: 'detached' });
    assert.equal(await trigger.evaluate(host => document.activeElement === host), true);
  }
  await go(page, '/requests');
  await requests.waitFor();
  if (!phone) {
    await page.locator('#request-pagination').getByRole('button', { name: 'Next', exact: true }).click();
    await page.locator('#search-feedback[aria-label="Page 2 of 2"]').waitFor();
    assert.match(await feedback.innerText(),/^6 of 6 requests$/);
    assert.equal(await result.first().innerText(), 'PR-2026-0984');
  }
  await requests.fill('Floor 3');
  await result.filter({hasText:'DRAFT-2026-002'}).waitFor();
  if (phone) assert.match(await result.filter({hasText:'DRAFT-2026-002'}).innerText(),/Draft · DRAFT-2026-002.*Floor 3, meeting room 301/s);
  assert.deepEqual(await result.evaluateAll(nodes=>nodes.map(node=>node.closest('[data-card-reference],[data-reference]').dataset).map(data=>data.cardReference||data.reference).sort()),
    ['DRAFT-2026-002','PR-2026-1016'], 'Floor 3 must not match Floor 7 via a 3 in the reference');
  assert.equal(await page.evaluate(()=>WORTS_PRODUCT.matchesRequest({searchText:'Room 301'},'Room 30')),false);
  for (const query of ['  pr-2026-1027  ', 'Furniture required McDougall', 'Fourteen task chairs West Office']) {
    await requests.fill(query);
    await result.filter({ hasText: /^PR-2026-1027$/ }).waitFor();
    const sharedTitle = query.includes('West Office');
    await feedback.getByText(sharedTitle ? '2 requests' : '1 request',{exact:true}).waitFor();
    assert.equal(await result.count(), sharedTitle ? 2 : 1);
    if (sharedTitle) {
      await result.and(page.locator('a[href*="draft/LOCAL-CHAIR14"]')).waitFor();
      const draft=page.locator(phone?'.requests-card-region [data-card-kind="draft"]':'tr[data-reference="LOCAL-CHAIR14"]');
      assert.match(await draft.innerText(),/Fourteen task chairs/);
    }
    const pagination = page.locator('#request-pagination');
    assert.equal(await pagination.getAttribute('pagenumber'), '1');
    assert.equal(await pagination.getAttribute('itemcount'), sharedTitle?'2':'1');
    assert.equal(await pagination.isHidden(), true);
  }
  if (phone) {
    assert.equal(await page.locator('.requests-card-region .request-card__description').textContent(), 'Fourteen task chairs');
    await result.filter({hasText:'PR-2026-1027'}).tap();
    await page.getByRole('heading', { name: 'Fourteen task chairs', exact: true }).waitFor();
    const identity = await page.locator('.order-identity').innerText();
    assert.match(identity, /McDougall Centre.*west office/);
    assert.equal(identity.match(/McDougall Centre/g)?.length,1);
    pass('390 px touch search opens the matching work order from both entry points');
    return;
  }
  const tableRow = page.locator('.requests-table-region tr[data-reference="PR-2026-1027"]');
  assert.match(await tableRow.innerText(), /Fourteen task chairs.*McDougall Centre.*west office.*Joy/s);
  await tableRow.locator('.queue-expand').click();
  assert.match(await page.locator('.queue-expanded').innerText(),/Joy · Furniture Coordinator.*Morgan Lee · Client.*McDougall Centre.*west office/s);
  assert.equal(await tableRow.locator('goa-badge[content="Awaiting client decision"]').count(), 1);
  await shot(page, 'desktop-title-location-search');
  await requests.fill('PR-2026');
  await choice(page, 'requestStage', 'Reviewing');
  await choice(page, 'requestSort', 'Reference number');
  assert.deepEqual((await result.allInnerTexts()).map(text => text.trim()), [
    'PR-2026-1016', 'PR-2026-1027', 'PR-2026-1038',
  ]);
  await requests.fill('zzzz');
  await page.getByText('No matching work orders', { exact: true }).waitFor();
  assert.equal(await feedback.textContent(), '0 matching work orders');
  assert.equal(await feedback.evaluate(el => el.classList.contains('sr-only')), true);
  assert.equal(await page.getByRole('button', {name:'Clear search and filters'}).count(), 1);
  await page.getByRole('button', { name: 'Clear search and filters', exact: true }).click();
  await feedback.getByText(/1–5 of 6 requests/).waitFor();
  assert.equal(await requests.inputValue(), '');
  // The new search field receives focus on the frame after the results render.
  await requests.and(page.locator(':focus')).waitFor();
  assert.equal(await page.locator('goa-dropdown[name="requestStage"]').getAttribute('value'), 'all');
  assert.equal(await page.locator('goa-dropdown[name="requestSort"]').getAttribute('value'), 'updated');
  await shot(page, 'desktop-search-cleared');
  pass('Desktop shared search, drafts, keyboard focus, filter and sort composition, pagination and clear');
}

async function choice(page, name, label) {
  const control = page.locator('goa-dropdown[name="' + name + '"]');
  await control.getByRole('combobox').click();
  await control.getByText(label, { exact: true }).click();
}

async function exactReference(browser) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  page.on('pageerror', error => errors.push(error.message));
  try {
    await signIn(page, '/requests');
    await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem(WORTS_PRODUCT.key));
      store.records['PR-2026-1016'].order.snapshot.title += ' — follow-up to PR-2026-0984';
      localStorage.setItem(WORTS_PRODUCT.key, JSON.stringify(store));
    });
    await page.keyboard.press('Control+k');
    await page.locator('goa-input[name="workspaceSearch"] input').fill('  pr-2026-0984  ');
    const workspace = page.locator('#workspace-search-results a');
    await workspace.filter({ hasText: /^PR-2026-0984$/ }).waitFor();
    assert.deepEqual(await workspace.allTextContents(), ['PR-2026-0984', 'PR-2026-1016']);
    await page.keyboard.press('Escape');
    const input = page.locator('goa-input[name="requestSearch"] input');
    const refs = () => page.locator('.requests-table-region tbody tr').evaluateAll(rows => rows.map(row => row.dataset.reference));
    await input.fill('  pr-2026-0984  ');
    await page.locator('#search-feedback').getByText(/2 requests/).waitFor();
    assert.deepEqual(await refs(), ['PR-2026-0984', 'PR-2026-1016']);
    await choice(page, 'requestSort', 'Reference number');
    await choice(page, 'requestSort', 'Recently updated');
    assert.deepEqual(await refs(), ['PR-2026-1016', 'PR-2026-0984']);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('#search-feedback').getByText(/2 requests/).waitFor();
    assert.deepEqual(await refs(), ['PR-2026-1016', 'PR-2026-0984']);
    await choice(page, 'requestStage', 'Reviewing');
    assert.deepEqual(await refs(), ['PR-2026-1016']);
    pass('Exact references lead default search results and respect saved explicit sorting and stage filters');
  } finally {
    await page.close();
  }
}

async function focusedQuestion(page, reference) {
  const question = page.locator('.clarification-question:focus');
  await question.waitFor();
  assert.equal(await question.locator('.reply-reference').innerText(), reference);
  await page.waitForFunction(() => {
    const active = document.activeElement;
    if (!active.matches('.clarification-question')) return false;
    const bounds = active.getBoundingClientRect();
    return active.contains(document.elementFromPoint(bounds.left + 5, bounds.top + 5));
  });
  return question;
}

async function notificationLinks(page, browser) {
  await go(page, '/dashboard');
  await page.getByRole('button',{name:'View updates',exact:true}).click();
  const recent = page.locator('.dashboard-activity');
  const reply = recent.getByRole('link', { name: 'PR-2026-1038 — Provide information', exact: true });
  await reply.waitFor();
  const order = page.locator('.dashboard-queue [data-card-reference="PR-2026-1038"]');
  const activity = reply.locator('xpath=ancestor::*[@data-card-kind="activity"][1]');
  const title = await activity.locator('.request-card__context').innerText();
  assert.equal(title, 'Four workstation reconfigurations');
  assert.equal(title, await order.locator('.request-card__description').innerText());
  const location = await activity.locator('.request-card__location').innerText();
  assert.match(location, /Twin Atria Building.*east office/);
  assert.equal(location, await order.locator('.request-card__location').textContent());
  assert.match(await page.evaluate(() => WORTS_PRODUCT.initial('PR-2026-1038').order.snapshot.title), /east office/);
  await shot(recent.locator('xpath=..'), 'desktop-information-request-notification');
  const replyHref = await reply.getAttribute('href');
  await reply.focus();
  await page.keyboard.press('Enter');
  const native = await focusedQuestion(page, 'PR-2026-1038');
  assert.match(await native.textContent(), /number of workstations/);
  assert.equal(await page.locator('.process-thread').getByText(/Please confirm the number of workstations affected/).count(), 1);
  assert.equal(await page.locator('#activity-events').getByText(/Please confirm the number of workstations affected/).count(), 0);
  assert.match(await page.locator('.f02-overview').first().textContent(), /Jordan Bennett/);
  await shot(page, 'desktop-update-reply');

  await page.locator('goa-textarea[name="reply"] textarea').fill('Fictional reply: four workstations.');
  await page.getByRole('button', { name: 'Save to outbox', exact: true }).click();
  await page.getByText('Reply saved on this device', { exact: true }).first().waitFor();
  assert.equal(await page.locator('.composer .clarification-question, .composer .reply-reference').count(), 0);
  assert.doesNotMatch(await page.locator('.composer').innerText(), /PR-2026-1038/);
  await go(page, '/dashboard');
  await page.getByRole('button',{name:'View updates',exact:true}).click();
  await recent.waitFor();
  assert.equal(await reply.count(), 0);
  await go(page, replyHref.slice(1));
  await page.getByText('This action is no longer available', { exact: true }).waitFor();
  assert.equal(await page.locator('goa-textarea[name="reply"] textarea').isVisible(), false);
  pass('Dashboard titles agree, the current reply opens directly, and saved replies make the old link historical');

  const second = await browser.newContext({ ...devices['iPhone 13'] });
  try {
    const phone = await second.newPage();
    phone.on('pageerror', error => errors.push(error.message));
    await phone.goto(origin + 'requester.html' + replyHref, { waitUntil: 'domcontentloaded' });
    await phone.getByRole('button', { name: 'Continue as Kevin', exact: true }).click();
    const question = await focusedQuestion(phone, 'PR-2026-1038');
    assert.match(await question.innerText(), /number of workstations/);
    assert.equal(new URL(phone.url()).hash, replyHref);
    await shot(phone, 'mobile-update-reply');
    await go(phone, '/request/PR-2026-1027/receipt');
    await phone.getByText('Read-only snapshot', { exact: true }).waitFor();
    pass('On mobile a signed-out reply link survives sample sign-in and receipt stays read-only');
  } finally {
    await second.close();
  }

  // Arrange an existing demo proposal for sharing and record its preparation as recent activity.
  await page.evaluate(() => {
    const state = FurnitureDemo.get();
    const record = state.requests.find(row => row.id === 'PR-2026-1027');
    record.stage = 'ready';
    record.activity.push({ kind: 'status', actor: 'Joy · Furniture Coordinator',
      text: 'Prepared proposal v1 for Kevin.', at: new Date().toISOString() });
    localStorage.setItem(FurnitureDemo.key, JSON.stringify(state));
  });
  await go(page, '/dashboard');
  await page.getByRole('button',{name:'View updates',exact:true}).click();
  const proposal = recent.getByRole('link', { name: 'PR-2026-1027 — Review proposal', exact: true });
  await proposal.waitFor();
  const proposalHref = await proposal.getAttribute('href');
  await proposal.click();
  const heading = page.locator('[data-request-proposal] goa-text[as="h2"]');
  await heading.waitFor();
  await page.waitForFunction(() => document.activeElement?.closest('[data-request-proposal]'));
  assert.match(await heading.textContent(), /PR-2026-1027/);

  await page.evaluate(() => {
    const state = FurnitureDemo.get();
    const record = state.requests.find(row => row.id === 'PR-2026-1027');
    record.proposals.push({ ...record.proposals.at(-1), version: 2 });
    record.activity.push({ kind: 'proposal', proposalVersion: 2, actor: 'Joy · Furniture Coordinator',
      text: 'Prepared proposal v2 for Kevin.', at: new Date().toISOString() });
    localStorage.setItem(FurnitureDemo.key, JSON.stringify(state));
  });
  await go(page, '/dashboard');
  await page.getByRole('button',{name:'View updates',exact:true}).click();
  await proposal.waitFor();
  assert.match(await proposal.getAttribute('href'), /\/proposal\/2$/);
  await go(page, proposalHref.slice(1));
  await page.getByText('This action is no longer available', { exact: true }).waitFor();
  assert.equal(await heading.evaluate(node => document.activeElement === node), false);
  pass('Only the current proposal notification opens the proposal directly');
  const directProposal = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  try {
    directProposal.on('pageerror', error => errors.push(error.message));
    await directProposal.goto(origin + 'requester.html#/request/PR-2026-1016/proposal/Desks%20v1', { waitUntil: 'domcontentloaded' });
    await directProposal.getByRole('button', { name: 'Continue as Kevin', exact: true }).click();
    await directProposal.waitForFunction(() => document.activeElement?.closest('[data-request-proposal]'));
    assert.equal(await directProposal.getByRole('heading', { name: 'Furniture proposal for PR-2026-1016', exact: true }).isVisible(), true);
    assert.equal(await directProposal.getByRole('button', { name: 'Open PRISM Requests', exact: true }).isVisible(), false);
    await shot(directProposal, 'desktop-direct-proposal');
    pass('A proposal link opens the correct proposal after sample sign-in');
  } finally {
    await directProposal.close();
  }

  await page.evaluate(() => {
    FurnitureDemo.act('PR-2026-1060', 'claim');
    FurnitureDemo.act('PR-2026-1060', 'ask', { message: 'Please confirm the fictional reception dimensions.' });
  });
  await go(page, '/dashboard');
  await page.getByRole('button',{name:'View updates',exact:true}).click();
  const coordinatedReply = recent.getByRole('link', { name: 'PR-2026-1060 — Provide information', exact: true });
  await coordinatedReply.click();
  const coordinatedQuestion = await focusedQuestion(page, 'PR-2026-1060');
  assert.match(await coordinatedQuestion.innerText(), /confirm the fictional reception dimensions/);
  const coordinatedForm = page.getByRole('dialog', { name: 'Messages', exact: true }).getByRole('form', { name: 'Reply to FRC' });
  assert.equal(await coordinatedForm.locator('goa-textarea[name="message-note"] textarea').isVisible(), true);
  await go(page, '/request/PR-2026-1027/activity');
  await page.locator('#furniture-coordination[data-ref="PR-2026-1027"]').waitFor();
  pass('A coordinator information request opens its question and reply form');

  for (const route of ['/request/receipt', '/request/reply', '/request/DEMO-UNAVAILABLE/activity',
    '/request/%ZZ/proposal', '/request//activity', '/request/DRAFT-2026-001/activity']) {
    // Start each invalid link on a known record so the prior error screen cannot satisfy the check.
    await go(page, '/request/PR-2026-1038/activity');
    await page.locator('.work-order-process').waitFor();
    await go(page, route);
    await page.getByRole('heading', { name: 'Request unavailable', exact: true }).waitFor();
    assert.equal(await page.locator('#furniture-coordination, .work-order-process, .receipt-banner').count(), 0);
    assert.equal(await page.getByRole('link', { name: 'Back to My Requests', exact: true }).count(), 1);
  }
  await shot(page, 'desktop-request-unavailable');
  await page.getByRole('link', { name: 'Back to My Requests', exact: true }).click();
  await page.getByRole('heading', { name: 'My Requests', exact: true }).waitFor();
  pass('Unavailable, malformed and draft-as-request links render only the unavailable state');
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  try {
    const desktop = await browser.newContext({ viewport: { width: 1440, height: 940 } });
    const mobile = await browser.newContext({ ...devices['iPhone 13'] });
    const desktopPage = await desktop.newPage();
    const mobilePage = await mobile.newPage();
    for (const page of [desktopPage, mobilePage]) {
      page.setDefaultTimeout(10000);
      page.on('pageerror', error => errors.push(error.message));
    }
    await search(desktopPage, false);
    await search(mobilePage, true);
    await exactReference(browser);
    await notificationLinks(desktopPage, browser);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({ checks, errors }, null, 2));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
