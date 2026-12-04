(() => {
  'use strict';
  const definitions = [
    ['reported', 'Reported', 'Request and receipt', 'FRC review team'],
    ['costed', 'Costed', 'Cost and procurement', 'Furniture Coordinator'],
    ['tender', 'Tender', 'Cost and procurement', 'FRC / procurement team'],
    ['clearance', 'Cleared to start', 'Cost and procurement', 'Authorised furniture team'],
    ['work', 'Work done', 'Delivery and verification', 'Warehouse / supplier'],
    ['verified', 'Verified', 'Delivery and verification', 'CMAC / receiving site'],
    ['claimed', 'Claimed', 'Claim and closure', 'Vendor / contract team — assignment not recorded'],
    ['closed', 'Closed', 'Claim and closure', 'Furniture team — closure authority to be confirmed']
  ];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = value => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(value / 100);
  const when = value => !value || !Number.isFinite(Date.parse(value)) ? 'Not recorded' : /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + 'T12:00:00Z').toLocaleDateString('en-CA', { timeZone: 'UTC', dateStyle: 'medium' }) : new Date(value).toLocaleString('en-CA', { timeZone: 'America/Toronto', dateStyle: 'medium', timeStyle: 'short' });
  const text = value => value === undefined || value === null || value === '' ? 'Not recorded' : String(value);
  function read(reference, aggregate, options = {}) {
    const P = window.WORTS_PRODUCT;
    const native = P ? JSON.parse(localStorage.getItem(P.key) || 'null')?.records?.[reference] : null;
    const order = native?.order || {}, snapshot = order.snapshot || options.snapshot || {};
    const r = window.FurnitureDemo?.get().requests.find(item => item.id === reference);
    const f = r?.fulfilment || {}, explicit = f.milestones || {};
    const events = order.events || options.events || [], proposal = window.WORTS_PRICING.forOrder(order);
    const price = window.WORTS_PRICING.normalize(proposal);
    const pureRecycle = !!price?.lines.length && price.lines.every(l => l.type === 'Recycled');
    const rows = r ? window.FurnitureFulfilment.summary(r) : [];
    const deliveries = f.deliveries || [], receipts = deliveries.filter(b => b.receipt);
    const requested = price?.totals.quantity || Number(snapshot.quantity || 0);
    const reported = deliveries.reduce((n, b) => n + b.lines.reduce((n, l) => n + l.quantity, 0), 0);
    const accepted = rows.reduce((n, l) => n + l.accepted, 0);
    const outstanding = rows.reduce((n, l) => n + l.outstanding, 0);
    const openIssues = (f.issues || []).filter(i => !i.resolved);
    const completeEvent = [...events].reverse().find(e => e.kind === 'completed');
    const cost = explicit.costed || f.costing || f.costHistory?.at(-1);
    const tender = explicit.tender || f.tender;
    const clearance = explicit.clearance || f.clearance;
    const verification = explicit.verified || f.verification;
    const claim = explicit.claimed || f.claim;
    const closure = explicit.closed || f.closure;
    const stages = definitions.map(([id, label, chapter, owner], index) => ({ id, label, chapter, owner, index: index + 1,
      state: 'not_recorded', reason: 'No separate ' + label.toLowerCase() + ' record has been supplied.',
      by: '', at: '', source: '', next: 'The responsible team supplies the outcome and its supporting record.', details: [], files: [] }));
    const s = Object.fromEntries(stages.map(stage => [stage.id, stage]));
    Object.assign(s.reported, { state: order.submitted || r?.createdAt ? 'recorded' : 'not_recorded', by: snapshot.name || 'CMAC', at: order.submitted || r?.createdAt,
      source: order.submission?.mode === 'demo' ? 'Local demonstration submission receipt' : order.serviceReceipt?.id || 'Original submitted work-order record',
      reason: 'The submitted request is retained. Submission and FRC pickup are separate facts.',
      next: order.information?.status === 'required' ? order.information.text : 'FRC reviews the request and obtains any missing information.',
      details: [['Work order', reference], ['Receiving team / current holder', order.owner || 'Not recorded'], ['Request', snapshot.title || r?.facts.title], ['Location', [snapshot.building, snapshot.floor].filter(Boolean).join(' · ')], ['Pickup record', events.find(e => e.kind === 'review') ? when(events.find(e => e.kind === 'review').time) : 'Not recorded']], files: snapshot.files || [] });
    if (price || cost) {
      const preparation = [...events].reverse().find(e => e.kind === 'proposal');
      Object.assign(s.costed, { state: 'recorded', by: cost?.by || proposal?.preparedBy, at: cost?.at || proposal?.preparedAt || preparation?.time,
        source: cost?.source || price?.costSource, reason: pureRecycle ? 'The current recycled-furniture proposal is provided at no charge.' : 'A cost estimate is recorded. It is not a purchasing authorisation, invoice or payment.',
        next: 'Review the sourcing decision and procurement requirements for this proposal version.',
        details: [['Current proposal version', proposal?.version], ['Current proposal estimate · CAD', price ? money(price.total) : 'Not recorded'], ['Estimate source', cost?.costSource || price?.costSource], ['Tax treatment', cost?.taxBasis || price?.taxBasis], ['Cost record amount · CAD', Number.isFinite(cost?.amountCents) ? money(cost.amountCents) : 'Not separately recorded'], ['Cost record version', cost?.version || 'Not separately recorded']], files: cost?.files || [] });
    }
    function decision(stage, record, completeStates) {
      if (!record) return;
      stage.by = record.by || record.person || ''; stage.at = record.at || ''; stage.source = record.source || ''; stage.files = record.files || [];
      stage.reason = record.reason || record.note || 'No separate reason supplied.';
      if (['not_needed', 'not_required', 'not_applicable'].includes(record.status)) {
        stage.state = record.reason && record.source ? 'not_needed' : 'not_recorded';
        if (stage.state === 'not_recorded') stage.reason = 'A not-needed outcome was mentioned, but its reason or source is missing.';
      } else stage.state = completeStates.includes(record.status) ? 'recorded' : record.status === 'blocked' || record.status === 'returned' ? 'blocked' : 'pending';
    }
    if (pureRecycle) Object.assign(s.tender, { state: 'not_needed', by: 'Sourcing route in the current proposal', source: 'Recorded recycled-furniture proposal and warehouse no-charge policy', reason: 'Warehouse recycled furniture is supplied at no charge; no purchase tender is needed.', next: 'Confirm availability and the decision to proceed. Reuse is not a stock reservation.' });
    else { decision(s.tender, tender, ['complete', 'completed', 'awarded', 'recorded']); s.tender.next = 'FRC / procurement team records whether a tender is needed and the applicable route.'; }
    s.tender.details = [['Procurement route', tender?.route || (pureRecycle ? 'Warehouse reuse · no purchase' : 'Not yet determined')], ['Related proposal / cost version', tender?.version || proposal?.version], ['External procurement reference', tender?.reference]];
    decision(s.clearance, clearance, ['approved', 'cleared', 'recorded']);
    if (!clearance && f.readiness) s.clearance.reason = 'Availability or delivery arrangements are recorded; a separate formal clearance decision has not been supplied.';
    if (clearance?.version && proposal && String(clearance.version) !== String(proposal.version)) { s.clearance.state = 'blocked'; s.clearance.reason = 'This clearance refers to an earlier proposal version. A current decision is required.'; }
    s.clearance.next = 'The authorised team confirms the basis to proceed and instructs the executor; CMAC does not grant purchasing authority.';
    s.clearance.details = [['Availability', f.readiness?.availability], ['Delivery window', f.readiness?.window], ['Clearance basis', clearance?.reason], ['Applies to version', clearance?.version], ['Executor notified', clearance?.notified ? `${clearance.notified.to} · ${when(clearance.notified.at)} · ${clearance.notified.source}` : 'Not recorded']];
    const allLinesReported = rows.length && rows.every(line => deliveries.reduce((n, b) => n + (b.lines.find(l => l.id === line.id)?.quantity || 0), 0) >= line.quantity);
    if (deliveries.length) Object.assign(s.work, { state: allLinesReported ? 'recorded' : 'pending', by: deliveries.at(-1).by, at: deliveries.at(-1).at,
      source: deliveries.at(-1).source, reason: 'Delivery is reported by the executor. CMAC receipt and condition confirmation are separate.',
      details: [['Batches reported', deliveries.length], ['Reported units (including replacements)', reported], ['Requested units', requested]], files: deliveries.flatMap(b => b.files || []) });
    else if (completeEvent) Object.assign(s.work, { state: 'recorded', by: completeEvent.author, at: completeEvent.time, source: 'Original completion event', reason: completeEvent.text + ' A separate item-level delivery report is not available.', details: [['Item-level delivery quantities', 'Not recorded']] });
    s.work.next = 'The receiving site checks the reported delivery and returns its confirmation or issues.';
    if (receipts.length) Object.assign(s.verified, { state: openIssues.length || outstanding ? 'blocked' : 'recorded', by: receipts.at(-1).receipt.person || receipts.at(-1).receipt.by, at: receipts.at(-1).receipt.at,
      source: receipts.at(-1).receipt.source, reason: openIssues.length || outstanding ? 'Receiving confirmation includes an outstanding quantity or unresolved issue.' : 'The receiving site confirmed the requested quantities and condition.',
      details: [['Accepted units', accepted], ['Outstanding units', outstanding], ['Open issues', openIssues.length], ['Recorded by', receipts.at(-1).receipt.by], ['Additional formal verification', verification?.note || 'No additional requirement or waiver has been recorded']], files: receipts.flatMap(b => b.receipt.files || []) });
    if (verification && ['not_needed', 'not_required', 'not_applicable'].includes(verification.status)) decision(s.verified, verification, ['recorded']);
    s.verified.next = 'Resolve damage or missing items; retain the verifier, outcome and evidence. Free furniture does not itself waive verification.';
    if (pureRecycle) Object.assign(s.claimed, { state: 'not_needed', by: 'No-charge sourcing record', source: 'Current recycled-furniture proposal', reason: 'The warehouse furniture is supplied at no charge. No financial claim or payment is required for this proposal.', next: 'The furniture team records closure once receiving and outstanding issues are resolved.' });
    else { decision(s.claimed, claim, ['submitted', 'recorded', 'accepted']); s.claimed.next = 'The vendor / contract team supplies the claim record. Invoice receipt and payment remain separate facts.'; }
    s.claimed.details = [['Claim reference', claim?.reference], ['Claim amount · CAD', Number.isFinite(claim?.amountCents) ? money(claim.amountCents) : 'Not recorded'], ['Invoice reference', f.invoice?.reference], ['Invoice received', f.invoice?.receivedAt ? when(f.invoice.receivedAt) : 'Not recorded'], ['Invoiced amount · CAD', Number.isFinite(f.invoice?.amount) ? money(f.invoice.amount) : 'Not recorded'], ['Payment confirmation', f.payment?.status === 'confirmed' ? `${when(f.payment.at)} · ${text(f.payment.source)}` : pureRecycle ? 'Not applicable — no charge' : 'Not recorded']];
    if (closure || order.stage === 'Closed') Object.assign(s.closed, { state: 'recorded', by: closure?.by || completeEvent?.author, at: closure?.at || completeEvent?.time,
      source: closure?.source || (completeEvent ? 'Original closure/completion event' : 'Existing Closed status'),
      reason: closure?.note || completeEvent?.text || 'Closed status retained. Separate closure evidence is not supplied.', next: 'No action required. The historical record remains read-only.', files: closure?.files || [] });
    else s.closed.reason = 'No closure record has been supplied. Receipt, claim and payment must not be treated as an automatic close.';
    let current = 1;
    if (s.closed.state === 'recorded') current = 8;
    else if (receipts.length && !outstanding && !openIssues.length) current = pureRecycle ? 8 : 7;
    else if (deliveries.length || openIssues.length) current = 6;
    else if (claim) current = 7;
    else if (s.clearance.state === 'blocked') current = 4;
    else if (s.clearance.state === 'recorded' || f.readiness?.confirmed || order.stage === 'Fulfilling') current = 5;
    else if (f.readiness || clearance) current = 4;
    else if (tender) current = 3;
    else if (price || ['reviewing', 'assigned', 'response', 'changes'].includes(r?.stage) || order.stage === 'Reviewing') current = 2;
    if (order.information?.status === 'required' || r?.stage === 'information') current = 1;
    for (const stage of stages) {
      stage.enteredAt = explicit[stage.id]?.enteredAt || f.milestoneEnteredAt?.[stage.id] || '';
      const kinds = {reported:'information',costed:'proposal',work:'delivery'};
      stage.handoffs = (r?.handoffs || []).filter(h => h.kind === kinds[stage.id]);
    }
    return { reference, aggregate, order, r, f, snapshot, proposal, price, stages, current, costHistory: f.costHistory || [],
      closed: s.closed.state === 'recorded' };
  }
  const stateBadge = state => `<goa-badge type="${state === 'recorded' ? 'success' : state === 'blocked' ? 'important' : 'information'}" emphasis="subtle" content="${statusLabel(state)}"></goa-badge>`;
  const stateIcon = { recorded: 'checkmark-circle', pending: 'time', blocked: 'warning', not_needed: 'remove-circle', not_recorded: 'help-circle' };
  const icon = state => `<goa-icon class="process-icon process-icon--${state}" type="${stateIcon[state]}" size="small" ariahidden="true"></goa-icon>`;
  const statusLabel = s => ({ recorded: 'Recorded', pending: 'Pending', blocked: 'Needs attention', not_needed: 'Not applicable', not_recorded: 'Not recorded' }[s]);
  function detail(context, index) {
    const stage = context.stages[index - 1];
    const historicalGap = stage.state !== 'not_recorded' ? '' : context.closed ? '<p class="process-context-note">Unknown. This work order is closed; no record was supplied and none has been invented.</p>' : stage.index < context.current ? '<p class="process-context-note">Unknown. No separate record has been supplied for this earlier milestone.</p>' : '';
    const pairs = [['Responsible role', stage.owner], ['Recorded by / decision from', text(stage.by)], ['Recorded date', when(stage.at)], ['Source', text(stage.source)], ['Entered this milestone', when(stage.enteredAt)], ...stage.details];
    const price = index === 2 && context.price ? `<div class="process-cost-total"><span>Current proposal estimate · CAD</span><strong data-process-total>${money(context.price.total)}</strong><span>Proposal ${esc(context.proposal.version)} · ${context.price.totals.newQuantity ? 'Tax treatment: ' + esc(context.price.taxBasis) : 'No charge'}</span></div>` : '';
    const costHistory = index === 2 && context.costHistory.length ? `<h4>Cost history</h4><ol class="process-history">${context.costHistory.map(c => `<li><strong>${esc(c.version || 'Recorded version')} · ${money(c.amountCents)}</strong><p>${esc(c.by)} · ${when(c.at)} · ${esc(c.source)}</p><p>${esc(c.reason || c.note || '')}</p></li>`).join('')}</ol>` : '';
    const reportHistory = index === 5 && context.f.deliveries?.length ? `<h4>Delivery reports</h4><ol class="process-history">${context.f.deliveries.map(b => `<li><strong>${esc(b.by)} · ${esc(b.at)}</strong><p>${esc(b.source || 'Source reference not recorded')}</p><p>${esc(b.note || '')}</p><p>${b.files?.length ? b.files.map(f => esc(f.name)).join(' · ') : b.noProofReason ? 'No file supplied: ' + esc(b.noProofReason) : 'No proof file or explicit reason for its absence is recorded. A source reference may be available above.'}</p></li>`).join('')}</ol>` : '';
    const sourceFiles = stage.files.length ? `<h4>Linked evidence</h4><ul>${stage.files.map(f => `<li>${esc(f.name)}${f.id ? '' : ' · reference only'}</li>`).join('')}</ul><p class="process-context-note">Open the original attachments or Documents and evidence below to preview and download saved files.</p>` : '';
    const handoffs = stage.handoffs.length ? `<h4>External requests and returns</h4><ol class="process-history">${stage.handoffs.map(h => `<li><strong>${esc(h.kind)} · Proposal ${esc(h.version)}</strong><p>Recipient: ${esc(h.recipient)} · Prepared ${when(h.at)}</p><p>Purpose: ${esc(h.note || 'No additional instruction recorded')}</p><p>${h.response ? 'Response: ' + esc(h.response.choice || 'Update received') + ' · ' + esc(h.response.person) + ' · ' + when(h.response.at) + '<br>' + esc(h.response.note) : h.revoked ? 'Link revoked' : Date.parse(h.expires) <= Date.now() ? 'Link expired' : 'Awaiting response through the external form'}</p><p>Returns to ${stage.label} for this work order. A prepared link does not prove an email was sent.</p></li>`).join('')}</ol>` : '';
    return `<section class="process-chapter" aria-labelledby="process-chapter-${stage.id}" data-milestone="${stage.id}"><div class="process-chapter-head"><div><div class="process-eyebrow">${esc(stage.chapter)} · ${index} of 8</div><goa-text as="h3" size="heading-s" mt="none" mb="none" id="process-chapter-${stage.id}">${stage.label}</goa-text></div>${stateBadge(stage.state)}</div><goa-text as="p" size="body-m" mt="none" mb="none" class="process-outcome">${esc(stage.reason)}</goa-text>${historicalGap}${price}<dl class="process-facts">${pairs.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(text(value))}</dd></div>`).join('')}</dl><div class="process-next"><h4>What happens next</h4><p>${esc(stage.next)}</p></div>${costHistory}${reportHistory}${sourceFiles}${handoffs}<p class="process-context-note">${index === 7 ? 'A claim record, an invoice and payment confirmation are different outcomes. CMAC does not submit claims or make payments here.' : index === 4 || index === 3 ? 'CMAC views these decisions. Purchasing and clearance authority are not granted by this page.' : ''}</p></section>`;
  }
  // Status first: current milestone and next action, then all eight names, then inspectable records.
  function render(reference, aggregate, content, options) {
    const context = read(reference, aggregate, options), step = context.current;
    const current = context.stages[step - 1];
    const counts = Object.entries(context.stages.reduce((n, s) => (n[s.state] = (n[s.state] || 0) + 1, n), {}))
      .map(([state, n]) => n + ' ' + statusLabel(state).toLowerCase()).join(' · ');
    const tab = stage => `<li role="presentation"><button type="button" role="tab" id="process-tab-${esc(reference)}-${stage.id}" class="process-tile process-tile--${stage.state}${stage.index === step ? ' is-current' : ''}" data-process-open="${stage.id}" aria-selected="${stage.index === step}" aria-controls="process-panel-${esc(reference)}-${stage.id}" tabindex="${stage.index === step ? 0 : -1}"><span class="process-tile-top"><span class="process-tile-num">${stage.index}${stage.index === step ? ' · Current' : ''}</span>${icon(stage.state)}</span><span class="process-tile-name">${esc(stage.label)}</span><span class="process-tile-state">${statusLabel(stage.state)}</span></button></li>`;
    // Only the selected milestone is shown; the others stay in the page (hidden) for print and for switching.
    const panel = stage => `<div role="tabpanel" class="process-panel" id="process-panel-${esc(reference)}-${stage.id}" data-process-record="${stage.id}" data-step="${stage.index}" aria-labelledby="process-tab-${esc(reference)}-${stage.id}" tabindex="0"${stage.index === step ? '' : ' hidden'}>${detail(context, stage.index)}</div>`;
    return `<section class="work-order-process" data-process-reference="${esc(reference)}" data-process-current="${step}" aria-labelledby="process-status-${esc(reference)}">
      <goa-container class="process-status" type="non-interactive" accent="thin" padding="relaxed"><h2 class="process-visually-hidden" id="process-status-${esc(reference)}">Where this work order stands</h2>
        <div class="process-now"><div class="process-now-milestone"><div class="process-label">Current milestone · ${step} of 8</div><div class="process-now-name">${esc(current.label)} ${stateBadge(current.state)}</div>
          <dl class="process-now-facts"><div><dt>Overall stage</dt><dd>${esc(aggregate || 'Not recorded')}</dd></div><div data-process-role><dt>Responsible role</dt><dd>${esc(current.owner)}</dd></div></dl></div>
          <div class="process-now-next" data-process-next></div></div>
        ${window.WORTS_REQUEST_STATUS ? WORTS_REQUEST_STATUS.detail(WORTS_REQUEST_STATUS.forReference(reference)) : ''}
      </goa-container>
      <section class="process-overview" aria-labelledby="process-overview-${esc(reference)}"><div class="process-overview-head"><h2 id="process-overview-${esc(reference)}">Milestones</h2><div class="process-count">${esc(counts)}</div></div>
        <ol class="process-tiles" role="tablist" aria-label="Eight milestones. Select one to see its record.">${context.stages.map(tab).join('')}</ol>
        <div class="process-panels">${context.stages.map(panel).join('')}</div></section>
      <nav class="process-shortcuts" aria-label="Work order sections" data-process-shortcuts></nav>
    </section>${content}`;
  }
  const visible = el => !!el?.getClientRects().length;
  const heading = (scope, text) => [...scope.querySelectorAll('h2,goa-text[as="h2"]')].find(h => h.textContent.trim() === text)?.closest('section,goa-container');
  function bind(root) {
    for (const shell of root.querySelectorAll('.work-order-process:not([data-process-bound])')) {
      shell.dataset.processBound = 'true';
      const scope = shell.parentElement, ref = shell.dataset.processReference;
      // Reuse the page's own next-action element, with its working buttons and links, inside the status panel.
      const next = shell.nextElementSibling?.matches('goa-callout.next-action') ? shell.nextElementSibling : scope.querySelector(':scope > .cmac-record > .cmac-next');
      if (next) {
        shell.querySelector('[data-process-next]').append(next);
        if (next.matches('.cmac-next')) {
          shell.querySelector('[data-process-role]').remove();
          // One anchor per panel: the milestone name. The card's own heading becomes a label and its
          // status badge goes subtle, so the amber milestone state is the only strong signal.
          const title = next.querySelector(':scope > goa-text[as="h2"], :scope > h2');
          if (title?.matches('goa-text')) { title.setAttribute('size', 'body-xs'); title.setAttribute('color', 'secondary'); title.setAttribute('mb', 'xs'); }
          title?.classList.add('process-next-label');
          next.querySelector(':scope > goa-badge')?.setAttribute('emphasis', 'subtle');
        }
      }
      const messages = scope.querySelector('#cmac-messages');
      const strip = shell.querySelector('.process-tiles'), current = strip?.querySelector('.is-current');
      if (strip && current && strip.scrollWidth > strip.clientWidth) strip.scrollLeft = current.parentElement.offsetLeft - strip.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
      const targets = [['Request Summary', scope.querySelector('.record-summary')], ['Messages', messages], ['Activity & Messages', scope.querySelector('#request-tabs')], ['Documents and evidence', heading(scope, 'Documents and evidence')], ['Activity', messages ? heading(scope, 'Activity') : null]];
      shell.querySelector('[data-process-shortcuts]').innerHTML = targets.filter(([, el]) => el).map(([label], i) => `<a href="#/request/${esc(ref)}/activity" data-process-target="${i}">${esc(label)}</a>`).join('') +
        (scope.querySelector('#request-tabs') ? `<a href="#/request/${esc(ref)}/attachments">Attachments and proposal</a>` : '');
      shell.processTargets = targets.filter(([, el]) => el).map(([, el]) => el);
      // On phones the header's full-width print button pushed the status down; offer it as a quiet
      // action in the section row instead. Same data-cmac-action, so the existing handler prints.
      if (scope.querySelector('.request-header [data-cmac-action="print"]') && !shell.querySelector('.process-print'))
        shell.querySelector('[data-process-shortcuts]').insertAdjacentHTML('beforeend', '<goa-button class="process-print" type="text" size="compact" leadingicon="print" data-cmac-action="print">Print / save PDF</goa-button>');
    }
  }
  function select(tile, focus = false) {
    const list = tile.closest('[role="tablist"]'), scope = tile.closest('.work-order-process');
    for (const other of list.querySelectorAll('[role="tab"]')) {
      const on = other === tile;
      other.setAttribute('aria-selected', String(on)); other.tabIndex = on ? 0 : -1;
      scope.querySelector('#' + CSS.escape(other.getAttribute('aria-controls'))).hidden = !on;
    }
    if (focus) tile.focus();
    tile.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const announcer = document.querySelector('#announcer');
    if (announcer) announcer.textContent = 'Showing the ' + tile.querySelector('.process-tile-name').textContent + ' record. The work-order status is unchanged.';
  }
  // Tabs pattern: arrow keys move between milestones, Home/End jump to the ends.
  document.addEventListener('keydown', event => {
    const tile = event.target.closest?.('.process-tiles [role="tab"]');
    if (!tile) return;
    const tabs = [...tile.closest('[role="tablist"]').querySelectorAll('[role="tab"]')], i = tabs.indexOf(tile);
    const next = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(tabs[(next + tabs.length) % tabs.length], true);
  });
  document.addEventListener('click', event => {
    const tile = event.target.closest?.('.process-tiles [role="tab"]');
    if (tile) { select(tile); return; }
    const link = event.target.closest?.('[data-process-target]');
    if (!link) return;
    const target = link.closest('.work-order-process').processTargets?.[Number(link.dataset.processTarget)];
    if (!visible(target)) return;
    event.preventDefault();
    target.scrollIntoView({ block: 'start', behavior: 'instant' });
    const title = target.querySelector('h2,goa-text[as="h2"]') || target;
    title.tabIndex = -1; title.focus({ preventScroll: true });
  });
  window.WORTS_PROCESS = Object.freeze({ definitions, read, render, bind });
})();
