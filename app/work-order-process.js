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
  // Tabs are topics, not assertions that an outcome has occurred. Preserve
  // the recorded business milestone names for exports and source history.
  const topics = {reported:'Request', costed:'Cost', tender:'Tender', clearance:'Clearance',
    work:'Delivery', verified:'Verification', claimed:'Claim', closed:'Closure'};
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = value => Number.isFinite(value)
    ? new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(value / 100) : 'Not recorded';
  function when(value) {
    if (!value || !Number.isFinite(Date.parse(value))) return 'Not recorded';
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return new Date(value + 'T12:00:00Z').toLocaleDateString('en-CA', { timeZone: 'UTC', dateStyle: 'medium' });
    }
    return window.WORTS_REQUEST_STATUS?.format(value) ?? new Date(value).toISOString();
  }
  const text = value => value === undefined || value === null || value === '' ? 'Not recorded' : String(value);
  function read(reference, aggregate, options = {}) {
    const P = window.WORTS_PRODUCT;
    const native = P ? JSON.parse(localStorage.getItem(P.key) || 'null')?.records?.[reference] : null;
    const order = native?.order || {}, snapshot = order.snapshot || options.snapshot || {};
    const r = window.FurnitureDemo?.get().requests.find(item => item.id === reference);
    const f = r?.fulfilment || {}, explicit = f.milestones || {};
    const events = order.events || options.events || [], proposal = window.WORTS_PRICING.forOrder({...order,reference});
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
    const stages = definitions.map(([id, label, chapter, owner], index) => ({ id, label, chapter, owner, topic: topics[id], index: index + 1,
      state: 'not_recorded', reason: 'No separate ' + label.toLowerCase() + ' record has been supplied.',
      by: '', at: '', source: '', next: 'The responsible team supplies the outcome and its supporting record.', details: [], files: [] }));
    const s = Object.fromEntries(stages.map(stage => [stage.id, stage]));
    Object.assign(s.reported, { state: order.submitted || r?.createdAt ? 'recorded' : 'not_recorded', by: snapshot.name || 'CMAC', at: order.submitted || r?.createdAt,
      source: order.submission?.mode === 'demo' ? 'Local demonstration submission receipt' : order.serviceReceipt?.id || 'Original submitted work-order record',
      reason: 'Submission records when you sent the request. FRC review is a separate action.',
      next: order.information?.status === 'required' ? 'Open Messages to review the information request and reply.' : 'FRC reviews the request and obtains any missing information.',
      details: [['Work order', reference], ['Receiving team / current holder', order.owner || 'Not recorded'], ['Request', snapshot.title || r?.facts.title], ['Location', [snapshot.building, snapshot.floor].filter(Boolean).join(' · ')], ['Pickup record', events.find(e => e.kind === 'review') ? when(events.find(e => e.kind === 'review').time) : 'Not recorded']], files: snapshot.files || [] });
    if (price || cost) {
      const preparation = [...events].reverse().find(e => e.kind === 'proposal');
      Object.assign(s.costed, { state: 'recorded', by: cost?.by || proposal?.preparedBy, at: cost?.at || proposal?.preparedAt || preparation?.time,
        source: cost?.source || price?.costSource, reason: pureRecycle ? 'The current recycled-furniture proposal is provided at no charge.' : 'A cost estimate is recorded. It is not a purchasing authorisation, invoice or payment.',
        next: 'Review the sourcing decision and procurement requirements for this proposal version.',
        costRecord: cost, files: cost?.files || [] });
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
    if (!clearance && f.readiness) s.clearance.reason = 'Arrangements are on file. No formal clearance has been recorded.';
    const awaitingReadiness = f.readiness?.confirmed === false && !deliveries.length && !clearance;
    if (awaitingReadiness) {
      s.clearance.state = 'pending';
      s.clearance.reason = 'Waiting for authorisation or delivery arrangements. No clearance has been recorded.';
    }
    if (clearance?.version && proposal && String(clearance.version) !== String(proposal.version)) { s.clearance.state = 'blocked'; s.clearance.reason = 'This clearance refers to an earlier proposal version. A current decision is required.'; }
    s.clearance.next = 'The authorised team confirms whether work can start and notifies the executor. CMAC cannot authorise purchases.';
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
    if (s.verified.state === 'not_recorded' && deliveries.some(batch => !batch.receipt)) {
      s.verified.reason = 'The delivery was reported. The receiving site has not confirmed the quantities and condition yet.';
    }
    s.verified.next = 'Record who checked the delivery and resolve any missing or damaged items, including recycled furniture.';
    if (pureRecycle) Object.assign(s.claimed, { state: 'not_needed', by: 'No-charge sourcing record', source: 'Current recycled-furniture proposal', reason: 'No claim or payment is needed for no-charge warehouse furniture.', next: 'The furniture team records closure once receiving and outstanding issues are resolved.' });
    else { decision(s.claimed, claim, ['submitted', 'recorded', 'accepted']); s.claimed.next = 'The vendor / contract team supplies the claim record. Invoice receipt and payment remain separate facts.'; }
    s.claimed.details = [['Claim reference', claim?.reference], ['Claim amount · CAD', Number.isFinite(claim?.amountCents) ? money(claim.amountCents) : 'Not recorded'], ['Invoice reference', f.invoice?.reference], ['Invoice received', f.invoice?.receivedAt ? when(f.invoice.receivedAt) : 'Not recorded'], ['Invoiced amount · CAD', Number.isFinite(f.invoice?.amount) ? money(f.invoice.amount) : 'Not recorded'], ['Payment confirmation', f.payment?.status === 'confirmed' ? `${when(f.payment.at)} · ${text(f.payment.source)}` : pureRecycle ? 'Not applicable — no charge' : 'Not recorded']];
    if (closure || order.stage === 'Closed') Object.assign(s.closed, { state: 'recorded', by: closure?.by || completeEvent?.author, at: closure?.at || completeEvent?.time,
      source: closure?.source || (completeEvent ? 'Original closure/completion event' : 'Existing Closed status'),
      reason: closure?.note || completeEvent?.text || 'Closed status retained. Separate closure evidence is not supplied.', next: 'No action required. The historical record remains read-only.', files: closure?.files || [] });
    else s.closed.reason = 'No closure record has been supplied. Receipt, claim and payment must not be treated as an automatic close.';
    let current = 1;
    if (s.closed.state === 'recorded') current = 8;
    else if (receipts.length && !outstanding && !openIssues.length) current = pureRecycle ? 6 : 7;
    else if (deliveries.length || openIssues.length) current = 6;
    else if (claim) current = 7;
    // An older snapshot may already say Fulfilling while arrangements are still pending.
    else if (s.clearance.state === 'blocked' || awaitingReadiness) current = 4;
    else if (s.clearance.state === 'recorded' || f.readiness?.confirmed || order.stage === 'Fulfilling') current = 5;
    else if (f.readiness || clearance) current = 4;
    else if (tender) current = 3;
    else if (price || ['reviewing', 'assigned', 'response', 'changes'].includes(r?.stage) || order.stage === 'Reviewing') current = 2;
    if (s.closed.state !== 'recorded' && (r ? r.stage === 'information' : order.information?.status === 'required')) current = 1;
    for (const stage of stages) {
      stage.enteredAt = explicit[stage.id]?.enteredAt || f.milestoneEnteredAt?.[stage.id] || '';
      const kinds = {reported:'information',costed:'proposal',work:'delivery'};
      stage.handoffs = (r?.handoffs || []).filter(h => h.kind === kinds[stage.id]);
    }
    return { reference, aggregate, order, r, f, snapshot, proposal, price, stages, current, costHistory: f.costHistory || [],
      staff: options.staff, closed: s.closed.state === 'recorded' };
  }
  const stateBadge = state => `<goa-badge type="${state === 'recorded' ? 'success' : ['blocked','pending'].includes(state) ? 'important' : 'information'}" emphasis="subtle" content="${statusLabel(state)}"></goa-badge>`;
  const stateIcon = { recorded: 'checkmark-circle', pending: 'time', blocked: 'warning', not_needed: 'remove-circle', not_recorded: 'help-circle' };
  const icon = state => `<goa-icon class="process-icon process-icon--${state}" type="${stateIcon[state]}" size="small" ariahidden="true"></goa-icon>`;
  const statusLabel = s => ({ recorded: 'Recorded', pending: 'Pending', blocked: 'Needs attention', not_needed: 'Not applicable', not_recorded: 'Not recorded' }[s]);
  const factsList = pairs => `<dl class="process-facts">${pairs.map(([label, value]) =>
    `<div><dt>${esc(label)}</dt><dd>${esc(text(value))}</dd></div>`).join('')}</dl>`;
  function costEvidence(stage, price, includeFollowUp) {
    const record = stage.costRecord;
    const free = !!price?.lines.length && price.lines.every(line => line.type === 'Recycled');
    const formal = Number.isFinite(record?.amountCents) ? money(record.amountCents)
      : record ? 'Amount not recorded' : 'Not separately recorded';
    const details = [
      ['Source', stage.source], ['Entered this milestone', when(stage.enteredAt)],
      ['Estimate source', record?.costSource || price?.costSource],
      ['Cost record version', record?.version ?? 'Not separately recorded']
    ];
    const separateTax = record?.taxBasis && record.taxBasis !== price?.taxBasis;
    if (separateTax) details.push(['Cost record tax treatment', record.taxBasis]);
    const summary = price && !price.lines.length ? `<div class="process-cost-total${free?' process-cost-reuse':''}">
      <div><span>${free ? 'Recycled warehouse furniture' : 'Current proposal estimate · CAD'}</span>
        <strong data-process-total>${free ? 'No charge' : money(price.total)}</strong></div>
      <div class="process-cost-context">
        <span>Proposal version ${esc(text(price.version))}</span>
        ${free ? '' : `<span>Tax treatment · ${esc(text(price.taxBasis))}</span>`}
      </div></div>` : '';
    if (includeFollowUp) details.push(['Milestone follow-up', stage.next]);
    const outcome = free ? '' : price
      ? 'Purchasing authorisation, invoicing and payment are separate decisions.'
      : 'No proposal estimate is recorded.';
    return `${summary}${outcome ? `<p class="process-outcome">${outcome}</p>` : ''}
      ${factsList([['Responsible role',stage.owner], ['Recorded by',stage.by], ['Recorded date',when(stage.at)], ['Formal cost record · CAD', formal]])}
      <goa-details class="process-sources" heading="Sources and record history" maxwidth="100%">${factsList(details)}</goa-details>`;
  }

  function milestoneEvidence(stage, includeFollowUp) {
    const primary = [['Responsible role', stage.owner]];
    const history = [['Source', stage.source], ['Entered this milestone', when(stage.enteredAt)]];
    const add = ([key, value], secondary = false) => {
      const list = text(value) === 'Not recorded' || secondary ? history : primary;
      list.push([key, value]);
    };
    add(['Recorded by / decision from', stage.by], stage.state === 'not_needed');
    add(['Recorded date', when(stage.at)]);
    for (const fact of stage.details) {
      // Location, title and request contents already live in the original request below.
      add(fact, stage.id === 'reported' || fact[1] === stage.reason || stage.state === 'not_needed');
    }
    const followUp = includeFollowUp && stage.next ?
      `<div class="process-next"><h4>Milestone follow-up</h4><p>${esc(stage.next)}</p></div>` : '';
    return `<goa-text as="p" size="body-m" mt="none" mb="none" class="process-outcome">${esc(stage.reason)}</goa-text>
      ${factsList(primary)}
      <goa-details class="process-sources" heading="Record details${followUp ? ' and follow-up' : ''}" maxwidth="100%">
        ${factsList(history)}${followUp}
      </goa-details>`;
  }

  function detail(context, index, requestNext, historyIncludesFulfilment) {
    const stage = context.stages[index - 1];
    const historicalGap = stage.state !== 'not_recorded' ? '' : context.closed ? '<p class="process-context-note">Closed without a separate record for this step.</p>' : stage.index < context.current ? '<p class="process-context-note">This step passed without a separate record.</p>' : '';
    const isCost = index === 2 && (context.price || stage.costRecord);
    const includeFollowUp = index !== context.current || (stage.id !== 'reported' && stage.next !== requestNext);
    const record = isCost ? costEvidence(stage, context.price, includeFollowUp) : milestoneEvidence(stage, includeFollowUp);
    const costHistory = index === 2 && context.costHistory.length ? `<h4>Cost history</h4><ol class="process-history">${context.costHistory.map(c => `<li><strong>${esc(c.version || 'Recorded version')} · ${money(c.amountCents)}</strong><p>${esc(c.by)} · ${when(c.at)} · ${esc(c.source)}</p><p>${esc(c.reason || c.note || '')}</p></li>`).join('')}</ol>` : '';
    const reportHistory = index === 5 && context.f.deliveries?.length ? `<h4>Delivery reports</h4><ol class="process-history">${context.f.deliveries.map(b => `<li><strong>${esc(b.by)} · ${esc(b.at)}</strong><p>${esc(b.source || 'Source reference not recorded')}</p><p>${esc(b.note || '')}</p><p>${b.files?.length ? b.files.map(f => esc(f.name)).join(' · ') : b.noProofReason ? 'No file supplied: ' + esc(b.noProofReason) : 'No proof file or explicit reason for its absence is recorded. A source reference may be available above.'}</p></li>`).join('')}</ol>` : '';
    const sourceFiles = stage.files.length ? `<h4>Linked evidence</h4><ul>${stage.files.map(f => {
      const inSubmission = !context.staff && f.id && context.snapshot.files?.some(source => source.id === f.id);
      const label = inSubmission ? `<a href="#/request/${encodeURIComponent(context.reference)}/attachments" data-evidence-file="${esc(f.id)}">${esc(f.name)}</a>` : esc(f.name) + (f.id ? '' : ' · reference only');
      return `<li>${label}</li>`;
    }).join('')}</ul>` : '';
    const handoffs = !historyIncludesFulfilment && stage.handoffs.length ? `<h4>External requests and returns</h4><ol class="process-history">${stage.handoffs.map(h => `<li><strong>${esc(h.kind)} · Proposal ${esc(h.version)}</strong><p>Recipient: ${esc(h.recipient)} · Prepared ${when(h.at)}</p><p>Purpose: ${esc(h.note || 'No additional instruction recorded')}</p><p>${h.response ? 'Response: ' + esc(h.response.choice || 'Update received') + ' · ' + esc(h.response.person) + ' · ' + when(h.response.at) + '<br>' + esc(h.response.note) : h.revoked ? 'Link revoked' : window.FurnitureFulfilment.decidedElsewhere(context.r, h) ? 'Decision recorded · link closed' : Date.parse(h.expires) <= Date.now() ? 'Link expired' : 'Awaiting response through the external form'}</p><p>Returns to ${stage.label} for this work order. A prepared link does not prove an email was sent.</p></li>`).join('')}</ol>` : '';
    return `<section class="process-chapter" aria-labelledby="process-chapter-${stage.id}" data-milestone="${stage.id}"><div class="process-chapter-head"><div><div class="process-eyebrow">${esc(stage.chapter)}${index === context.current ? '' : ' · ' + index + ' of 8'}</div><goa-text as="h3" size="heading-s" mt="none" mb="none" id="process-chapter-${stage.id}">${stage.topic}</goa-text></div>${index === context.current && ['verified','clearance'].includes(stage.id) && ['not_recorded','pending','blocked'].includes(stage.state) ? '' : stateBadge(stage.state)}</div>${record}${historicalGap}${costHistory}${reportHistory}${sourceFiles}${handoffs}<p class="process-context-note">${index === 7 ? 'CMAC cannot submit claims or release payments here.' : index === 4 || index === 3 ? 'CMAC cannot authorise purchasing or clearance here.' : ''}</p></section>`;
  }
  // Selection changes the inspected evidence; the stored current step stays fixed.
  // Only the actual current step drives this text. The selected tab may be historical.
  function currentOutcome(stage, status) {
    if (stage.id === 'clearance' && stage.state === 'pending') {
      return status.waiting === 'Purchasing authorisation and availability' ? 'Purchasing authorisation pending' : 'Clearance pending';
    }
    if (stage.id === 'verified' && stage.state === 'not_recorded') return 'Verification not recorded';
    if (stage.id === 'verified' && stage.state === 'blocked') return 'Verification incomplete';
    if (stage.id === 'work' && stage.state === 'not_recorded') return 'Work completion not recorded';
    if (stage.id === 'claimed' && stage.state === 'not_recorded') return 'Claim not recorded';
    if (stage.state === 'blocked') return stage.topic + ' · Needs attention';
    return '';
  }

  function render(reference, aggregate, content, options) {
    const context = read(reference, aggregate, options), step = context.current;
    const status = WORTS_REQUEST_STATUS.forReference(reference);
    const outcome = currentOutcome(context.stages[step-1],status);
    const here = context.stages[step - 1];
    // Compact milestones use numbers for future steps. Explain only the
    // non-numeric exceptions that are actually visible on this order.
    const key = ['not_needed','not_recorded'].filter(state => context.stages.some(stage =>
      stage.state === state && stage.index !== step && (state !== 'not_recorded' || stage.index < step)
    )).map(state => `<span>${icon(state)}${statusLabel(state)}</span>`).join('');
    const tab = stage => {
      const current = stage.index === step;
      const state = statusLabel(stage.state);
      const name = current ? 'Current · ' + stage.topic : stage.topic;
      return `<li role="presentation"><button type="button" role="tab"
        id="process-tab-${esc(reference)}-${stage.id}" class="process-tile process-tile--${stage.state}${current?' is-current':''}"
        data-process-open="${stage.id}" data-record-name="${esc(stage.label)}" aria-selected="${current}"${current?' aria-current="step"':''}
        aria-controls="process-panel-${esc(reference)}-${stage.id}" tabindex="${current?0:-1}"
        aria-label="${stage.index}. ${esc(name)} · ${esc(state)}" title="${esc(name)} · ${esc(state)}">
        <span class="process-tile-top" aria-hidden="true"><span class="process-tile-num">${stage.index}</span>
          ${stage.state === 'not_recorded' && stage.index >= step ? '' : icon(stage.state)}</span>
        <span class="process-tile-name">${esc(stage.topic)}</span>
        ${current?'':'<span data-inspecting hidden>Viewing</span>'}
      </button></li>`;
    };
    const currentStatus = content.staffStatus || `<div class="process-status" data-signal="${status.attention || status.receiving ? 'action' : context.closed ? 'complete' : 'info'}">
      <div class="process-now">${WORTS_REQUEST_STATUS.workOrder(status, content.action)}</div>
      ${WORTS_REQUEST_STATUS.alerts(status)}${WORTS_REQUEST_STATUS.detail(status)}</div>`;
    const panel = stage => {
      const brief = WORTS_MILESTONE_FOCUS.render(context, stage, status);
      const current = stage.index === step;
      const entries = content.milestoneContent?.[stage.id] || '';
      const showsSeparateRecord = !entries || ['costed', 'claimed'].includes(stage.id) ||
        context.f.milestones?.[stage.id] ||
        (stage.id === 'verified' && context.f.verification?.files?.length);
      const record = showsSeparateRecord ? detail(context, stage.index, status.next, content.historyIncludesFulfilment) : '';
      const supplemental = brief && record && ['costed','claimed','verified'].includes(stage.id);
      const summary = stage.id === 'reported' && content.summary ? `<div data-resource-panel="details">${content.summary}</div>` : '';
      return `<div role="tabpanel" class="process-panel" id="process-panel-${esc(reference)}-${stage.id}" data-process-record="${stage.id}" data-step="${stage.index}" aria-labelledby="process-tab-${esc(reference)}-${stage.id}" tabindex="0"${current ? '' : ' hidden'}>
        ${current && content.currentTask ? content.currentTask : ''}
        ${brief}${summary}
        ${supplemental ? `<details class="record-sources"><summary>${esc(stage.topic)} record and sources</summary>${record}</details>` : record}
        ${entries}
        ${content.milestoneActions?.[stage.id] || ''}
      </div>`;
    };
    return `<section class="work-order-process" data-process-reference="${esc(reference)}" data-process-current="${step}" aria-label="Work order progress">
      <div class="process-print-milestone">Current milestone · ${step} of ${context.stages.length} · ${esc(here.topic)}</div>
      <div class="process-main">
      ${currentStatus}
      <div class="process-overview-head"><goa-text as="h2" size="heading-xs" mt="none" mb="none">Milestones</goa-text><div class="process-progress">
        <span class="process-count">Current ${step} of ${context.stages.length} · <strong>${esc(here.topic)}</strong></span>
        ${outcome ? `<goa-badge type="${context.stages[step-1].state === 'not_recorded' ? 'information' : 'important'}" emphasis="subtle" content="${esc(outcome)}"></goa-badge>` : ''}
      </div></div>
      <ol class="process-tiles" role="tablist" aria-label="Work order milestones">${context.stages.map(tab).join('')}</ol>
      ${key ? `<div class="process-key">${key}</div>` : ''}
      <div class="process-return" hidden><span></span><button type="button" data-return-current>Back to current step</button></div>
      <div class="sr-only" data-process-announcement role="status" aria-atomic="true"></div>
      <div class="process-panels">${context.stages.map(panel).join('')}</div></div>
      ${resources(reference,content,context)}${content.operations || ''}
    </section>`;
  }
  // The requester inbox and coordinated requests share a presentation, not a delivery service.
  function requestHeader(reference, title, action, {staff=false,location='',building='',floor='',city=''}={}) {
    const label = title && window.WORTS_REQUEST_CARD?.cardTitle({title,building,floor,city});
    return `<div class="order-top"><nav class="breadcrumb" aria-label="Breadcrumb">
      <goa-link size="small" data-workspace-root><a href="#/dashboard">WORTS 2</a></goa-link><span aria-hidden="true">/</span>
      <goa-link size="small"><a href="#/requests">${staff?'Request Queue':'My Requests'}</a></goa-link><span aria-hidden="true">/</span>
      <span aria-current="page">${esc(reference)}</span>
    </nav>
    <header class="request-header">
      <div class="furniture-card-heading work-order-heading">
        <div class="order-identity"><h1 id="case-title" title="${esc(title)}" tabindex="-1" data-goa-size="heading-l">${esc(label || title || reference)}</h1>
          ${location?`<p data-goa-size="body-s" data-goa-color="secondary">${esc(location)}</p>`:''}</div>
        ${action}
      </div>
    </header></div>`;
  }
  function messageHeader(author, at, label = '') {
    const name = String(author || '');
    const person = name.replace(/ · FRC$/, ' · Furniture Request Coordinator');
    const fullTime = at && when(at);
    const time = at ? `<time datetime="${esc(at)}" title="${esc(fullTime)}">${esc(fullTime)}</time>` : '';
    return `<div class="response-heading"><strong title="${esc(person)}">${esc(label ? person : name)}</strong>${time}</div>${label ? `<span class="response-label">${esc(label)}</span>` : ''}`;
  }
  function question(author, at, body, files) {
    return `<div class="reply-context"><div class="clarification-question">
      ${messageHeader(author, at)}<p>${esc(body)}</p>
    </div>${files}</div>`;
  }
  function referenceFiles(content, title = 'Attached to this question') {
    return content ? `<div class="question-files"><span class="file-heading">${esc(title)}</span>${content}</div>` : '';
  }
  // Native inbox items may predate the coordination thread. Keep one read-only
  // view, preferring the thread's own question object (and its attachments).
  function messageHistory(order, thread = []) {
    const entries = thread.filter(m => m && (m.text?.trim() || m.files?.length));
    const key = m => JSON.stringify([m.actor, Date.parse(m.at) || m.at, m.text?.trim()]);
    const seen = new Set(entries.filter(m => m.kind === 'question').map(key));
    const incoming = [...(order?.inbound || []),
      ...(order?.events || []).filter(e => e.kind === 'information-requested')];
    for (const item of incoming) {
      if (!item || (!item.text?.trim() && !item.files?.length)) continue;
      const message = {actor:item.author, at:item.time, text:item.text, files:item.files, kind:'question'};
      const id = key(message);
      if (seen.has(id)) continue;
      seen.add(id);
      entries.push(message);
    }
    return entries.sort((a,b) => Date.parse(a.at) - Date.parse(b.at));
  }
  // The requester and the staff workspace can run in the same browser.
  // Opening one role's drawer must not mark the other role's replies read.
  const readKey = (reference,staff) => (staff?'work-order-staff-read:':'work-order-messages-read:') + reference;
  function incoming(reference, history, staff = false) {
    const latest = history.reduce((at, entry) => {
      const received = staff ? entry.kind === 'reply' : entry.kind === 'question';
      return received && (entry.text?.trim() || entry.files?.length) ? Math.max(at,Date.parse(entry.at)||0) : at;
    },0);
    return {latest,unread:latest > Number(localStorage.getItem(readKey(reference,staff))||0)};
  }
  function messageButton(reference, history, {staff=false} = {}) {
    const {latest,unread} = incoming(reference,history,staff);
    return `<div class="work-order-message-control">
      <button class="work-order-message-trigger" type="button" data-resource-toggle="messages" data-message-time="${latest}" data-staff="${staff}"
        aria-haspopup="dialog" aria-expanded="false" aria-controls="resource-${esc(reference)}-messages"${unread ? ` aria-describedby="resource-${esc(reference)}-unread"` : ''}><goa-icon type="chatbubbles" size="small" ariahidden="true"></goa-icon><span>Messages</span></button>
      <div class="work-order-message-unread" id="resource-${esc(reference)}-unread"${unread ? '' : ' hidden'}>New message</div>
    </div>`;
  }
  function replyButton(reference) {
    return `<button class="work-order-message-trigger" type="button" data-reply-shortcut aria-haspopup="dialog" aria-controls="resource-${esc(reference)}-messages">Reply in Messages</button>`;
  }
  function changeStream(dialog, stream) {
    for (const button of dialog.querySelectorAll('[data-stream]')) {
      const active = button.dataset.stream === stream;
      button.setAttribute('aria-pressed',String(active));
      dialog.querySelector('#'+CSS.escape(button.getAttribute('aria-controls'))).hidden = !active;
    }
    dialog.querySelector('.work-order-messages-body').scrollTop = 0;
  }
  function resources(reference, content, context) {
    const prefix = 'resource-' + esc(reference), filesOpen = content.openResource === 'files';
    return `<div class="request-resources">
      <div class="resource-controls" role="group" aria-label="Request information">
        <button type="button" id="${prefix}-files-button" data-resource-toggle="files" aria-expanded="${filesOpen}"
          aria-controls="${prefix}-files">Files<goa-icon type="chevron-down" size="small" ariahidden="true"></goa-icon></button>
      </div>
      <section id="${prefix}-files" data-resource-panel="files" aria-labelledby="${prefix}-files-button"${filesOpen ? '' : ' hidden'}>${content.files}</section>
      <dialog class="work-order-messages" id="${prefix}-messages" data-resource-panel="messages" aria-labelledby="${prefix}-messages-title">
        <header class="work-order-messages-header">
          <div><h2 id="${prefix}-messages-title">Messages</h2><p>${esc(content.messageTitle || reference)}</p></div>
          <goa-icon-button data-close-messages icon="close" type="tertiary" arialabel="Close" autofocus></goa-icon-button>
        </header>
        ${content.activity ? `<div class="inbox-switch" role="group" aria-label="Message views">
          <button type="button" data-stream="conversation" aria-controls="${prefix}-conversation" aria-pressed="true">Conversation</button>
          <button type="button" data-stream="activity" aria-controls="${prefix}-activity" aria-pressed="false">Activity</button>
        </div>` : ''}
        <div class="work-order-messages-body"><div id="${prefix}-conversation">${content.thread}${WORTS_MILESTONE_FOCUS.conversation(context)}</div>
          <div id="${prefix}-activity" hidden>${content.activity||''}</div>
        </div>
        <div data-message-modal-root></div>
      </dialog>
    </div>`;
  }
  function showResource(scope, key) {
    if (!scope) return;
    const dialog = scope.querySelector('.work-order-messages');
    if (key === 'messages') {
      if (!dialog) return;
      if (!dialog.open) {
        changeStream(dialog,'conversation');
        dialog.showModal();
      }
      const opener = scope.parentElement.querySelector('[data-resource-toggle="messages"]');
      opener?.setAttribute('aria-expanded', 'true');
      if (opener && Number(opener.dataset.messageTime) > 0) {
        const key = readKey(scope.dataset.processReference,opener.dataset.staff==='true');
        localStorage.setItem(key, String(Math.max(Number(localStorage.getItem(key) || 0), Number(opener.dataset.messageTime))));
        opener.parentElement.querySelector('.work-order-message-unread').hidden = true;
        opener.removeAttribute('aria-describedby');
      }
      return;
    }
    if (key === 'details') showMilestone(scope, 'reported');
    const files = scope.querySelector('[data-resource-toggle="files"]');
    if (!files) return;
    files.setAttribute('aria-expanded', String(key === 'files'));
    scope.querySelector('[data-resource-panel="files"]').hidden = key !== 'files';
  }
  function bind(root) {
    for (const dialog of root.querySelectorAll('.work-order-messages:not([data-bound])')) {
      dialog.dataset.bound = 'true';
      dialog.querySelector('.inbox-switch')?.addEventListener('click',event=>{
        const stream = event.target.closest('[data-stream]')?.dataset.stream;
        if (stream) changeStream(dialog,stream);
      });
      dialog.querySelector('[data-close-messages]').addEventListener('_click', () => dialog.close());
      // A mounted GOA drawer also listens for Escape at window level.
      // Let a nested control consume the key before closing its parent.
      dialog.addEventListener('keydown',event=>{
        if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
        if (dialog.querySelector('goa-modal[open],goa-drawer[open]')) return;
        if (event.composedPath().some(el=>el.matches?.('[role="combobox"][aria-expanded="true"], [aria-haspopup="listbox"][aria-expanded="true"], [role="listbox"]'))) return;
        event.preventDefault();
        dialog.close();
      });
      dialog.addEventListener('close', () => {
        // Navigation can remove this work order before the browser delivers close.
        if (!dialog.isConnected) return;
        const opener = dialog.closest('.work-order-process')?.parentElement.querySelector('[data-resource-toggle="messages"]');
        opener?.setAttribute('aria-expanded', 'false');
        if (document.activeElement === document.body) opener?.focus();
      });
    }
    for (const strip of root.querySelectorAll('.process-tiles:not([data-bound])')) {
      strip.dataset.bound = 'true';
      const current = strip.querySelector('.is-current');
      if (current && strip.scrollWidth > strip.clientWidth)
        strip.scrollLeft = current.parentElement.offsetLeft - strip.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
    }
  }
  function select(tile, focus = false) {
    const list = tile.closest('[role="tablist"]'), scope = tile.closest('.work-order-process');
    for (const other of list.querySelectorAll('[role="tab"]')) {
      const on = other === tile;
      const inspection = other.querySelector('[data-inspecting]');
      if (inspection) inspection.hidden = !on;
      other.setAttribute('aria-selected', String(on)); other.tabIndex = on ? 0 : -1;
      scope.querySelector('#' + CSS.escape(other.getAttribute('aria-controls'))).hidden = !on;
    }
    if (focus) tile.focus();
    tile.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    // A previous order's inspection must not be read as this order's status.
    const back = scope.querySelector('.process-return');
    back.hidden = tile.classList.contains('is-current');
    back.querySelector('span').textContent = 'Viewing ' + tile.querySelector('.process-tile-name').textContent;
    const announcer = scope.querySelector('[data-process-announcement]');
    const current = list.querySelector('.is-current .process-tile-name');
    if (announcer && current) announcer.textContent = 'Viewing ' + tile.querySelector('.process-tile-name').textContent + '. Current milestone: ' + current.textContent + '.';
  }
  function showMilestone(scope, key) {
    const tile = [...scope.querySelectorAll('[data-process-open]')].find(item => item.dataset.processOpen === key);
    if (tile) select(tile);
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
    const back = event.target.closest?.('[data-return-current]');
    if (back) {select(back.closest('.work-order-process').querySelector('.process-tile.is-current'),true);return;}
    const tile = event.target.closest?.('.process-tiles [role="tab"]');
    if (tile) { select(tile); return; }
    const control = event.target.closest?.('[data-resource-toggle],[data-reply-shortcut]');
    if (control) {
      const scope = control.closest('.work-order-process') || control.closest('#main')?.querySelector('.work-order-process');
      showResource(scope, control.hasAttribute('data-reply-shortcut') ? 'messages' : control.getAttribute('aria-expanded') === 'true' ? null : control.dataset.resourceToggle);
      if (control.hasAttribute('data-reply-shortcut')) {
        const question = scope?.querySelector('.work-order-messages[open] .clarification-question');
        if (question) {
          question.tabIndex = -1;
          question.focus({preventScroll:true});
          question.scrollIntoView({block:'nearest'});
        }
      }
      return;
    }
    const link = event.target.closest?.('[data-evidence-file]');
    if (!link) return;
    const scope = link.closest('.work-order-process');
    const file = [...scope.querySelectorAll('.request-files [data-file-id]')].find(row => row.dataset.fileId === link.dataset.evidenceFile);
    if (!file) return;
    event.preventDefault();
    showResource(scope,'files');
    requestAnimationFrame(() => {
      file.tabIndex = -1;
      file.focus({preventScroll:true});
      file.scrollIntoView({block:'center'});
    });

  });
  let printDetails = [];
  window.addEventListener('beforeprint', () => {
    for (const node of document.querySelectorAll('.work-order-process goa-details')) {
      if (node.getAttribute('open') === 'true') continue;
      printDetails.push(node);
      node.setAttribute('open','true');
    }
  });
  window.addEventListener('afterprint', () => {
    printDetails.forEach(node => node.removeAttribute('open'));
    printDetails = [];
  });
  window.WORTS_PROCESS = Object.freeze({ definitions, read, render, bind, when, showResource, showMilestone, requestHeader, messageHistory, incoming, replyButton, messageButton, messageHeader, question, referenceFiles });
})();
