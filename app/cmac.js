(() => {
  'use strict';
  const F = window.FurnitureFulfilment, V = window.FurnitureView;
  const { esc, badge, money } = V;
  const timestamp = window.WORTS_PROCESS?.when || V.timestamp;
  const filesFor = new WeakMap();
  const urls = new Set();
  const button = (text, action, value = '', type = 'secondary') => `<goa-button type="${type}" data-cmac-action="${action}" data-value="${esc(value)}">${esc(text)}</goa-button>`;
  const input = (name, label, value = '', type = 'text', help = '') => `<goa-form-item label="${esc(label)}" ${help ? `helptext="${esc(help)}"` : ''}><goa-input name="${name}" type="${type}" value="${esc(value)}" width="100%" arialabel="${esc(label)}" debounce="0" ${type === 'number' ? 'min="0" step="1"' : ''}></goa-input></goa-form-item>`;
  const text = (name, label, value = '', help = '') => `<goa-form-item label="${esc(label)}"${help ? ` helptext="${esc(help)}"` : ''}><goa-textarea name="${name}" value="${esc(value)}" rows="3" width="100%" maxwidth="100%" arialabel="${esc(label)}"></goa-textarea></goa-form-item>`;
  const select = (name, label, choices) => `<goa-form-item label="${esc(label)}"><goa-dropdown name="${name}" value="${esc(choices[0][0])}" width="100%" arialabel="${esc(label)}">${choices.map(([v, l]) => `<goa-dropdown-item value="${esc(v)}" label="${esc(l)}"></goa-dropdown-item>`).join('')}</goa-dropdown></goa-form-item>`;
  const upload = () => '<goa-form-item label="Supporting evidence (optional)" helptext="PDF, PNG, JPG or TXT"><goa-file-upload-input variant="button" maxfilesize="10MB"></goa-file-upload-input></goa-form-item><div class="cmac-selected-files" role="status"></div>';
  const feedback = () => '<div class="cmac-form-feedback" role="alert" tabindex="-1"></div>';
  const proofFields = () => input('proof-person', 'Confirmed or reported by', '', 'text', 'Name the person who supplied the information; you remain the recorder.') + input('proof-source', 'Source reference', '', 'text', 'For example, the email subject and date or delivery reference. A reference or file is required.') + upload();
  const read = (form, name) => { const c = form.querySelector(`[name="${name}"]`); return c?.dataset.currentValue ?? c?.value ?? c?.getAttribute('value') ?? ''; };
  const error = (form, e) => { const node = form.querySelector('.cmac-form-feedback'); node.textContent = e.message || String(e); node.focus(); node.scrollIntoView({ block: 'nearest' }); };
  function form(r, heading, action, body, value = '', label = 'Save record') {
    return `<form class="cmac-form furniture-stack" data-ref="${esc(r.id)}" data-revision="${r.revision || 0}" onsubmit="return false" aria-label="${esc(heading)}">${action === 'message' ? '' : `<h3>${heading}</h3>`}${body}${feedback()}<div class="furniture-actions">${button(label, action, value, 'primary')}</div></form>`;
  }
  function evidence(files, owner, includeIcon = false) {
    return files.length ? `<ul class="cmac-evidence">${files.map(f => `<li data-evidence-id="${esc(f.id || '')}" data-evidence-owner="${esc(f.owner || owner)}">
      ${includeIcon ? '<goa-icon class="file-card-icon" type="goa-file" size="xlarge" ariahidden="true"></goa-icon>' : ''}<span class="evidence-name"><span>${esc(f.name)}</span>${f.docType && Object.hasOwn(window.WORTS_INTAKE?.filePurposes || {}, f.docType)
        ? `<span class="evidence-purpose"><goa-badge type="default" emphasis="subtle" content="${esc(WORTS_INTAKE.filePurposes[f.docType])}"></goa-badge></span>` : ''}</span>
      <span class="furniture-meta" data-evidence-status>Loading saved file…</span><span data-evidence-controls></span>
    </li>`).join('')}</ul>` : '';
  }
  async function restore(root, r) {
    const f = F.data(r);
    const all = [...(r.facts.attachments || []), ...F.evidence(r), ...(f.closure?.files || []),
      ...r.thread.flatMap(message => message.files || [])];
    for (const node of root.querySelectorAll('[data-evidence-id]')) {
      const file = all.find(f => f.id === node.dataset.evidenceId);
      const status = node.querySelector('[data-evidence-status]'), controls = node.querySelector('[data-evidence-controls]');
      if (!file?.id) { status.textContent = 'Legacy attachment reference only. Open the original submission to recover the file.'; continue; }
      status.textContent = 'Loading saved file…'; controls.replaceChildren();
      try {
        const blob = await F.loadFile(node.dataset.evidenceOwner, file);
        if (!node.isConnected) continue;
        if (!blob) { status.textContent = 'File bytes are unavailable in this browser. The reference is retained.'; controls.innerHTML = button('Retry', 'retry'); continue; }
        const url = URL.createObjectURL(blob); urls.add(url);
        status.textContent = `${blob.size < 1024 ? blob.size + ' B' : Math.ceil(blob.size / 1024) + ' KB'} · Available`;
        const safePreview = /^(image\/(png|jpeg)|application\/pdf|text\/plain)$/.test(blob.type);
        controls.innerHTML = `${safePreview ? `<goa-link><a href="${url}" target="_blank" rel="noopener">Preview</a></goa-link>` : ''}<goa-link><a href="${url}" download="${esc(file.name)}">Download</a></goa-link>`;
      } catch { if (node.isConnected) { status.textContent = 'Could not load the file. Its reference is retained.'; controls.innerHTML = button('Retry', 'retry'); } }
    }
  }
  function cleanup() { urls.forEach(url => URL.revokeObjectURL(url)); urls.clear(); }
  function milestoneEntries(entries, owner) {
    const time = entry => Date.parse(entry.at);
    const sorted = entries.slice().sort((a, b) =>
      (Number.isFinite(time(a)) ? time(a) : -Infinity) - (Number.isFinite(time(b)) ? time(b) : -Infinity));
    return `<div class="cmac-record request-history">
      ${sorted.length ? `<ol>${sorted.map(entry => `<li${entry.feedback ? ' data-client-feedback tabindex="-1"' : ''}>
        <h3>${esc(entry.title)}</h3>
        <p class="furniture-meta">${Number.isFinite(time(entry)) ? `<time datetime="${esc(entry.at)}">${esc(timestamp(entry.at))}</time>` : 'Date not recorded'} · ${esc(entry.by || 'Person not recorded')}</p>
        ${entry.note ? `<p>${esc(entry.note)}</p>` : ''}
        ${entry.source ? `<p class="furniture-meta">Source: ${esc(entry.source)}</p>` : ''}
        ${evidence(entry.files || [], owner)}${entry.action || ''}
      </li>`).join('')}</ol>` : ''}
    </div>`;
  }
  function coordinatedHistory(r, order, question, panels, detailPanel) {
    const f = F.data(r), latest = r.proposals.at(-1);
    const entries = [{ title: 'Request submitted', at: order?.submitted || r.createdAt,
      by: order?.snapshot?.name || r.activity.find(event => event.text === 'Request submitted to the demo FRC queue.')?.actor }];
    const version = value => value == null ? '' : 'Version ' + value;
    for (const proposal of r.proposals) {
      const preparation = r.activity.findLast(event => event.kind === 'proposal' &&
        (event.proposalVersion != null ? String(event.proposalVersion) === String(proposal.version) :
          event.text === 'Prepared proposal v' + proposal.version + ' for Kevin.'));
      const nativeProposal = order?.proposal;
      const nativeVersion = String(nativeProposal?.version ?? '').replace(/^Version\s+/i, '');
      const nativePreparer = nativeVersion === String(proposal.version) ? nativeProposal?.preparedBy : '';
      const action = proposal === latest ? '' :
        `<goa-details heading="View earlier proposal ${esc(version(proposal.version).toLowerCase())}">
          <ul>${proposal.lines.map(line => `<li>${esc(line.quantity)} × ${esc(line.name)}</li>`).join('')}</ul>
        </goa-details>`;
      entries.push({ title: 'Furniture proposal prepared', at: proposal.preparedAt,
        by: proposal.preparedBy || proposal.by || preparation?.actor || nativePreparer,
        note: version(proposal.version), action, panel: proposal === latest ? 'proposal' : null });
    }
    const responseDetails = group => detailPanel('link-' + group[0].token, 'View response links', handoffs(r, group));
    const links = Object.groupBy(r.handoffs || [], h => h.kind === 'proposal' ? h.at : 'other');
    for (const [at, group] of Object.entries(links)) {
      if (at === 'other') continue;
      const createdBy = r.activity.find(event => event.at === at && event.text?.startsWith('Prepared external proposal'))?.actor;
      entries.push({ by: createdBy, title: group.length === 1 ? 'Proposal link created' : 'Proposal links created', at, action: responseDetails(group), note: [version(group[0].version), group.map(h => h.recipient).join(', ')].filter(Boolean).join(' · ') });
    }
    for (const link of links.other || []) {
      entries.push({ title: link.kind === 'delivery' ? 'Delivery update requested' : 'Information request link created',
        at: link.at, action: responseDetails([link]), note: link.recipient });
    }
    const reflectedDecisions = new Set();
    for (const email of r.emails) {
      if (!links[email.sentAt]) entries.push({ title: 'Proposal shared', at: email.sentAt, note: [version(email.proposal?.version), email.to].filter(Boolean).join(' · ') });
      const d = email.decision;
      if (!d) continue;
      const matching = d.recordedBy && (f.decisions || []).find(record => record.type === 'client' &&
        record.version === email.proposal?.version && record.person === d.person && record.text === d.note && record.source === d.source);
      if (matching) reflectedDecisions.add(matching);
      entries.push({ ...d, feedback: d.choice === 'changes' && latest?.version === email.proposal?.version, title: d.choice === 'accepted' ? 'Client confirmed selection' : d.choice === 'changes' ? 'Client requested changes' : 'Client decision recorded',
        by: d.person || d.by, files: d.files || matching?.files,
        note: [version(email.proposal?.version), d.note, d.recordedBy && 'Recorded by ' + d.recordedBy].filter(Boolean).join(' · ') });
    }
    for (const decision of f.decisions || []) {
      if (reflectedDecisions.has(decision) || (decision.type === 'sourcing' && !decision.text?.trim())) continue;
      entries.push({ ...decision, title: decision.type === 'sourcing' ? 'Sourcing decision recorded' : 'Decision recorded',
        by: decision.person || decision.by, note: [version(decision.version), decision.text].filter(Boolean).join(' · ') });
    }
    for (const message of r.thread) {
      entries.push({ ...message, by: message.actor,
        title: message.kind === 'question' ? 'Information requested' : 'Message recorded',
        action: message === question && !f.closure ? button('Reply to the information request', 'jump', 'message', 'tertiary') : '' });
    }
    if (f.readiness) entries.push({ ...f.readiness, title: 'Fulfilment arrangements updated', panel: 'arrangements', note: f.readiness.availability });
    const items = F.summary(r);
    const itemName = id => items.find(item => item.id === id)?.name || id;
    for (const delivery of f.deliveries || []) {
      entries.push({ ...delivery, at: delivery.reportedAt || delivery.at, title: 'Delivery reported', panel: 'delivery',
        note: [delivery.at && 'Actual delivery date: ' + delivery.at,
          delivery.lines.map(line => line.quantity + ' × ' + itemName(line.id)).join(', '), delivery.note,
          delivery.noProofReason && 'No proof file supplied: ' + delivery.noProofReason].filter(Boolean).join(' · ') });
      const receipt = delivery.receipt;
      if (receipt) entries.push({ ...receipt, title: 'Receiving-site confirmation recorded', at: receipt.recordedAt || receipt.at,
        by: receipt.person || receipt.by,
        note: [receipt.at && 'Actual receipt date: ' + receipt.at, receipt.by && 'Recorded by ' + receipt.by,
          ...receipt.lines.map(line => `${itemName(line.id)}: ${line.accepted} accepted, ${line.damaged} damaged, ${line.missing} missing`), receipt.note].filter(Boolean).join(' · ') });
    }
    for (const issue of f.issues || []) {
      entries.push({ ...issue, title: 'Delivery issue recorded', panel: 'issues', note: issue.text });
      if (issue.resolved) entries.push({ ...issue.resolved, title: 'Delivery issue resolved', by: issue.resolved.person || issue.resolved.by });
    }
    if (f.verification?.status === 'recorded') entries.push({ ...f.verification, panel: 'settlement', title: 'Verification recorded' });
    if (f.invoice) entries.push({ ...f.invoice, panel: 'settlement', title: 'Invoice received', at: f.invoice.receivedAt, note: f.invoice.reference });
    if (f.payment?.status === 'confirmed') entries.push({ ...f.payment, panel: 'settlement', title: 'Payment confirmation recorded' });
    if (f.closure) entries.push({ ...f.closure, panel: 'settlement', title: 'Work order closed' });
    const requestDetails = [];
    for (const [key, markup] of Object.entries(panels)) {
      if (!markup) continue;
      const entry = entries.findLast(candidate => candidate.panel === key);
      if (entry) entry.action = (entry.action || '') + markup;
      else requestDetails.push(markup);
    }
    const stages = {
      'Request submitted': 'reported',
      'Information requested': 'reported', 'Information request link created': 'reported', 'Message recorded': 'reported',
      'Delivery update requested': 'work', 'Delivery reported': 'work', 'Fulfilment arrangements updated': 'work',
      'Receiving-site confirmation recorded': 'verified', 'Delivery issue recorded': 'verified',
      'Delivery issue resolved': 'verified', 'Verification recorded': 'verified',
      'Invoice received': 'claimed', 'Payment confirmation recorded': 'claimed', 'Work order closed': 'closed'
    };
    const groups = Object.groupBy(entries, entry => stages[entry.title] || 'costed');
    const milestoneContent = Object.fromEntries(Object.entries(groups).map(([stage, records]) =>
      [stage, milestoneEntries(records, r.id)]));
    return { milestoneContent, requestDetails: requestDetails.join('') };
  }
  function activity(r) {
    const entries = [...r.activity].reverse().map(entry => {
      const message = F.isMessageLog(entry);
      return `<li>${WORTS_PROCESS.messageHeader(entry.actor,entry.at,message ? 'Message' : 'Record update')}<p>${esc(entry.text)}</p></li>`;
    });
    return `<div class="process-thread"><h3 class="process-visually-hidden">Activity</h3><ol class="furniture-thread">${entries.join('')}</ol></div>`;
  }
  function arrangement(r) {
    const f = F.data(r), ready = f.readiness;
    return `<section class="furniture-card"><h2>Fulfilment arrangements</h2>${!ready ? '<p>The coordinator has not recorded delivery arrangements yet. A confirmed selection does not reserve stock.</p>' : `<dl class="furniture-specs"><div><dt>Availability</dt><dd>${esc(ready.availability)}</dd></div><div><dt>Delivery window</dt><dd>${esc(ready.window)}</dd></div><div><dt>Receiving location</dt><dd>${esc(ready.address)}</dd></div><div><dt>Site contact</dt><dd>${esc(ready.contact)}</dd></div><div><dt>Recorded by</dt><dd>${esc(ready.by)} · ${timestamp(ready.at)}</dd></div><div><dt>Source</dt><dd>${esc(ready.source)}</dd></div></dl>${badge(ready.confirmed ? 'Arrangements recorded' : 'Authorisation / arrangements pending')}`}<p class="furniture-meta">Estimated dates, availability and confirmed receipt are separate records.</p></section>`;
  }
  function receiptFields(line,rows) {
    const item = rows.find(row=>row.id===line.id);
    return `<fieldset class="cmac-quantity" data-receipt-line="${esc(line.id)}" data-reported="${esc(line.quantity)}" data-outstanding="${esc(item?.outstanding)}">
      <legend>${esc(item?.name || line.id)} · ${esc(line.quantity)} reported</legend>
      <div class="cmac-two-col">${input('accepted-' + line.id,'Accepted quantity','','number')}${input('damaged-' + line.id,'Damaged quantity','0','number')}</div>
      <output class="receiving-balance"></output>
    </fieldset>`;
  }
  function showReceiptBalance(field) {
    const row = field.closest('[data-receipt-line]');
    if (!row) return;
    const {receiptLine:id,reported,outstanding} = row.dataset;
    const accepted = read(row,'accepted-'+id), damaged = read(row,'damaged-'+id);
    const output = row.querySelector('output');
    delete row.dataset.issue;
    try {
      const result = F.receiptLine({id,quantity:Number(reported)}, {accepted,damaged}, Number(outstanding));
      output.textContent = accepted === '' ? '' :
        `${result.accepted} accepted · ${result.damaged} damaged · ${result.missing} missing`;
      if (accepted !== '' && (result.missing || result.damaged)) row.dataset.issue = 'true';
    } catch(error) {
      output.textContent = error.message;
    }
    const form = row.closest('form');
    const note = form.querySelector('goa-textarea[name="receipt-note"]').closest('goa-form-item');
    if (form.querySelector('[data-receipt-line][data-issue]')) note.setAttribute('requirement','required');
    else note.setAttribute('requirement','optional');
  }
  function deliveries(r) {
    const f = F.data(r), rows = F.summary(r);
    const counts = rows.map(l => `<tr><td>${esc(l.name)}</td><td>${l.quantity}</td><td>${l.accepted}</td><td>${l.outstanding}</td></tr>`).join('');
    const batches = (f.deliveries || []).map(b => `<article class="cmac-delivery"><div class="furniture-card-heading"><h3>Delivery · ${esc(b.at)}</h3>${badge(b.receipt ? 'Receipt recorded' : 'Receipt needed', b.receipt ? 'success' : 'important')}</div><p>Reported by ${esc(b.by)} · ${esc(b.source || 'No source recorded')}</p>${b.note ? `<p>${esc(b.note)}</p>` : ''}<ul>${b.lines.map(l => `<li>${l.quantity} × ${esc(rows.find(x => x.id === l.id)?.name || l.id)}</li>`).join('')}</ul>${evidence(b.files || [], r.id)}${b.receipt ? `<goa-callout type="information" heading="Receiving-site confirmation"><p>${esc(b.receipt.person)} · recorded by ${esc(b.receipt.by)} · ${esc(b.receipt.at)}</p><p>${esc(b.receipt.source)}</p><ul>${b.receipt.lines.map(l => `<li>${esc(rows.find(x => x.id === l.id)?.name || l.id)}: ${l.accepted} accepted, ${l.damaged} damaged, ${l.missing} missing</li>`).join('')}</ul>${b.receipt.note ? `<p>${esc(b.receipt.note)}</p>` : ''}${evidence(b.receipt.files || [], r.id)}</goa-callout>` : !f.closure ? `<goa-details heading="Confirm this delivery">${form(r, 'What did the receiving site receive?', 'receipt', input('receipt-date', 'Actual receipt date', '', 'date') + b.lines.map(l=>receiptFields(l,rows)).join('') + text('receipt-note','Damage or missing items') + proofFields(), b.id, 'Confirm receipt')}</goa-details>` : ''}</article>`).join('');
    return `<section class="furniture-card"><h2>Delivery and receipt</h2>${rows.length ? `<div class="cmac-table" tabindex="0" role="region" aria-label="Requested and accepted quantities"><table><thead><tr><th>Furniture</th><th>Requested</th><th>Accepted</th><th>Outstanding</th></tr></thead><tbody>${counts}</tbody></table></div>` : '<p>Delivery quantities will be available after a proposal is prepared.</p>'}${batches || '<p>No actual delivery has been reported. Planned dates do not confirm delivery.</p>'}</section>`;
  }
  function recordDecision(r) {
    if (F.data(r).closure) return '';
    const shared = r.stage === 'shared';
    const types = [['sourcing','Recycled / purchased sourcing']];
    if (shared) types.push(['client','Client selection']);
    const result = shared ? `<div data-client-result hidden>
      ${select('decision-choice','Client decision',[['','Choose a result'],['accepted','Selection confirmed'],['changes','Changes requested']])}
    </div>` : '';
    const fields = select('decision-type','Decision type',[['','Choose a decision type'],...types]) +
      result + text('decision-note','Decision and rationale') + proofFields();
    return `<goa-details heading="Record a decision received outside WORTS 2">
      ${form(r, 'Record the decision and its source', 'decision', fields)}
      <p class="furniture-meta">Recording a decision does not grant purchasing, payment or closure authority.</p>
    </goa-details>`;
  }
  function issues(r) {
    const f = F.data(r);
    const canResolve = F.receivingOverview(r)?.canConfirm;
    const record = issue => {
      const followup = issue.resolved
        ? `<p>Resolution confirmed by ${esc(issue.resolved.person)}. ${esc(issue.resolved.source)}</p>`
        : canResolve ? `<goa-details heading="Confirm this issue is resolved">
            ${form(r, 'Confirm the resolution with a source', 'resolve', text('resolve-note', 'Resolution details') + proofFields(), issue.id, 'Confirm resolution')}
          </goa-details>` : '';
      return `<article class="cmac-delivery">
        <div class="furniture-card-heading"><h3>${esc(issue.text)}</h3>
          ${badge(issue.resolved ? 'Resolved' : canResolve ? 'Ready to confirm' : 'Coordinator follow-up', issue.resolved ? 'success' : 'important')}
        </div><p class="furniture-meta">${esc(issue.by)} · ${timestamp(issue.at)} · ${esc(issue.source || 'Receiving-site report')}</p>
        ${evidence(issue.files || [], r.id)}${followup}</article>`;
    };
    return `<section class="furniture-card"><h2 id="cmac-delivery-issues" tabindex="-1">Delivery issues</h2>
      ${(f.issues || []).map(record).join('') || '<p>No delivery issues reported.</p>'}
      ${!f.closure && f.readiness ? `<goa-details heading="Report a delivery issue">${form(r, 'Tell the coordinator what needs attention', 'issue', text('issue-note', 'What is damaged, missing or incorrect?') + input('proof-source', 'Source reference (optional)') + upload(), '', 'Report issue')}</goa-details>` : ''}</section>`;
  }
  function settlement(r) {
    const f = F.data(r);
    return `<section class="furniture-card"><h2>Verification and closure</h2><dl class="furniture-specs"><div><dt>Receipt / verification record</dt><dd>${esc(f.verification?.source || f.verification?.note || 'Formal verification requirements are not confirmed. Receiving-site confirmation is recorded separately.')}</dd></div>${F.paid(r) ? `<div><dt>Invoice and settlement</dt><dd>${esc(f.payment?.status === 'confirmed' ? 'External payment confirmation recorded' : 'No payment confirmation recorded')}</dd></div><div><dt>Settlement source</dt><dd>${esc(f.payment?.source || 'Awaiting the coordinator’s external finance record')}</dd></div>${f.invoice ? `<div><dt>Invoice received</dt><dd>${esc(f.invoice.reference)} · ${timestamp(f.invoice.receivedAt)}</dd></div><div><dt>Actual invoiced amount · new items only</dt><dd>${money(f.invoice.amount)} CAD<br>${esc(f.invoice.source)}</dd></div>` : ''}${f.payment?.at ? `<div><dt>Payment confirmation date</dt><dd>${timestamp(f.payment.at)}</dd></div>` : ''}` : `<div><dt>Recycled furniture</dt><dd>No charge · No payment required</dd></div>`}<div><dt>Closure</dt><dd>${f.closure ? `${esc(f.closure.by)} · ${timestamp(f.closure.at)}<br>${esc(f.closure.note)}<br>${esc(f.closure.source)}` : 'Not closed. The furniture team records closure after checking the applicable requirements.'}</dd></div></dl></section>`;
  }
  const permittedContacts = window.FurnitureDemo.proposalRecipients;
  const proposalSnapshot = request => ({ ref: request.id, title: request.facts.title, proposal: request.proposals.at(-1) });
  const contactsFor = form => V.selectedRecipients(form).map(id => permittedContacts.find(contact => contact.id === id));
  function proposalSharing(r) {
    const gap = window.FurnitureDemo.incompleteProposal(r);
    if (gap) return `<goa-callout type="important" heading="Proposal incomplete">${esc(gap)} The coordinator needs to update this version before you can share it.</goa-callout>`;
    if (!['ready', 'shared'].includes(r.stage) || !r.proposals.length || F.data(r).closure) return '';
    const { ref } = proposalSnapshot(r);
    const active = window.FurnitureDemo.proposalLinks(r).active;
    const body = `
      ${V.shareSummary(ref,r.proposals.at(-1))}
      <p class="furniture-meta f04-demo-note">Links work in this browser only. No email is sent.
        <span class="f04-decision-rule" role="status" hidden>The first decision closes the other links for version ${esc(r.proposals.at(-1).version)}.</span></p>
      ${feedback()}${V.proposalRecipients(permittedContacts)}
      <div class="existing-access" hidden></div>
      ${V.proposalScope()}
      ${V.proposalAttachment(ref, 'data-cmac-action')}
      ${V.proposalMessage('handoff-note')}`;
    return `<div class="f04-share-section">
      ${V.shareHint('links')}
      ${button('Share with client', 'jump', 'share', active.length ? 'secondary' : 'primary')}
      <goa-drawer id="cmac-proposal-sharing" hidden position="right" class="product-height-drawer" heading="Share proposal with client" maxsize="36rem">
        <form class="cmac-form furniture-stack" data-ref="${esc(r.id)}" data-revision="${r.revision || 0}" onsubmit="return false">
          ${body}
        </form>
        <goa-button-group slot="actions" class="modal-actions product-action-group" alignment="end" gap="relaxed">
          ${button('Cancel', 'close-share')}${button('Create proposal links', 'share', 'proposal', 'primary')}
        </goa-button-group>
      </goa-drawer></div>`;
  }

  function otherRequestForm(r) {
    const choices = [['information', 'Client or vendor: provide information'],
      ...(F.data(r).readiness?.confirmed ? [['delivery', 'Vendor: report a delivery']] : [])];
    return form(r, 'Who needs to respond?', 'share', select('handoff-kind', 'Requested response', choices) +
      input('handoff-recipient', 'Recipient name') + input('handoff-email', 'Recipient email', '', 'email') +
      text('handoff-note', 'What do they need to review or provide?'), '', 'Create response link');
  }

  // A repeated selection has a route back to the current link, never a second link.
  function checkRecipients(form,r) {
    const contacts = contactsFor(form);
    const selected = contacts.map(c=>c.email.toLowerCase());
    const active = window.FurnitureDemo.proposalLinks(r).active;
    const existing = active.filter(h=>selected.includes(h.email.toLowerCase()));
    const area = form.querySelector('.existing-access');
    const unique = new Set([...active.map(h=>h.email.toLowerCase()),...selected]);
    form.querySelector('.f04-decision-rule').hidden = !selected.length || unique.size < 2;
    area.hidden = !existing.length;
    area.innerHTML = existing.map(h=>button('View active link for '+h.recipient,'existing-link',h.token,'text')).join('');
    if (existing.length) {
      const names = new Intl.ListFormat('en-CA').format(existing.map(h=>h.recipient));
      form.querySelector('[data-recipient-count]').textContent = 'An active link already exists for ' + names + '. Deselect before creating new links.';
    } else V.recipientCount(form,'links');
    return !existing.length;
  }

  function proposalCard(r, h) {
    const unavailable = F.linkUnavailableReason(r, h);
    const live = !h.response && !unavailable && !F.data(r).closure && r.stage === 'shared';
    const status = h.response ? 'Response received' : unavailable || (F.data(r).closure ? 'Work order closed' : live ? 'Active link' : 'Closed');
    const href = new URL('external.html#' + h.token, location.href).href;
    const decision = h.response && (h.response.choice === 'changes' ? 'Changes requested' : 'Selection confirmed');
    const expiry = live ? `<span>Expires ${timestamp(h.expires)}</span>` : '';
    return `<article class="cmac-delivery proposal-recipient" data-f04-handoff="${esc(h.token)}" tabindex="-1">
      <div class="furniture-card-heading">
        <h3>${esc(h.recipient)}</h3>${badge(status, h.response ? 'success' : live ? 'information' : 'default')}
      </div>
      <div class="furniture-meta recipient-contact"><span>${esc(h.email)}</span>${expiry}</div>
      ${h.response ? `<p><strong>${decision}</strong> · ${esc(h.response.person)} · ${timestamp(h.response.at)}</p>
        ${h.response.note ? `<p class="furniture-copy">${esc(h.response.note)}</p>` : ''}${evidence(h.response.files || [], r.id)}` : ''}
      ${live ? `<div class="cmac-link-row">
        <goa-link><a href="${esc(href)}" target="_blank" rel="noopener">Open response form</a></goa-link>
        ${linkActions(h, href)}
      </div><div class="cmac-email-preview" role="status"></div>` : ''}
    </article>`;
  }

  function linkActions(handoff, href) {
    const control = (label, action, value, type) =>
      `<goa-button type="${type}" size="compact" data-cmac-action="${action}" data-value="${esc(value)}">${label}</goa-button>`;
    return control('Copy link', 'copy', href, 'tertiary') +
      control('Preview email', 'email', handoff.token, 'tertiary') +
      control('Revoke link', 'revoke', handoff.token, 'text');
  }

  function proposalGroup(r, group) {
    const { active } = window.FurnitureDemo.proposalLinks(r);
    const open = group.filter(h => active.includes(h)).length;
    const otherOpen = active.length - open;
    const same = group.every(link => link.note === group[0].note);
    const note = message => message ? `<p class="furniture-copy"><strong>Client message</strong><br><span>${esc(message)}</span></p>` : '';
    const plural = n => n === 1 ? 'link' : 'links';
    const other = otherOpen && open ? ` <span>${otherOpen} more active ${plural(otherOpen)} in another sharing record.</span>` : '';
    return `<div class="cmac-external furniture-stack proposal-links">
      ${open ? `<div class="f04-share-confirmation">
        <strong>${group.length === 1 ? 'Link created' : `${open} of ${group.length} links active`} · No email sent</strong>${other}
        <p>${active.length > 1 ? 'Open each form in this browser. The first decision closes the other links for this version.' : 'Open the response form for your client in this demo browser.'}</p>
        <p class="furniture-meta">Sharing does not record client approval or authorize purchasing.</p>
      </div>` : ''}
      ${same ? note(group[0].note) : ''}
      ${group.map(h => (same ? '' : note(h.note)) + proposalCard(r, h)).join('')}
    </div>`;
  }

  function handoffs(r, list) {
    if (list[0].kind === 'proposal') return proposalGroup(r, list);
    const closed = !!F.data(r).closure;
    return `<div class="cmac-external furniture-stack">${list.map(h => {
      const unavailable = F.linkUnavailableReason(r, h);
      const href = new URL('external.html#' + h.token, location.href).href;
      const open = !h.response && !unavailable && !closed;
      const label = h.kind === 'delivery' ? 'Delivery update' : h.kind === 'information' ? 'Information request' : 'Proposal';
      const status = h.response ? 'Response received' : unavailable || (closed ? 'Work order closed' : 'Demo link created');
      const responseGuidance = h.kind === 'delivery'
        ? 'Receiving-site confirmation is recorded separately in Delivery and receipt.'
        : h.kind === 'information' ? 'Review the response and any supporting files on this work order.' : '';
      const requestGuidance = h.kind === 'delivery'
        ? 'The recipient can report what was delivered using the form. CMAC confirms what arrived after a delivery is reported.'
        : 'The recipient can provide the requested information using the form. Review their response here once it is recorded.';
      return `<article class="cmac-delivery" data-f04-handoff="${esc(h.token)}" tabindex="-1">
        <div class="furniture-card-heading">
          <h3>${esc(h.recipient)} · ${label}</h3>
          ${badge(status, h.response ? 'success' : 'information')}
        </div>
        <p class="furniture-meta">${esc(h.email)} · ${timestamp(h.at)}</p>
        ${h.note ? `<p>${esc(h.note)}</p>` : ''}
        ${h.response ? `<p><strong>${esc(h.response.person)}</strong> · ${timestamp(h.response.at)}</p><p>${esc(h.response.choice || '')} ${esc(h.response.note)}</p>${evidence(h.response.files || [], r.id)}${responseGuidance ? `<p>${responseGuidance}</p>` : ''}` : open ? `
          <p>${requestGuidance}</p>
          <div class="cmac-link-row">
            <goa-link><a href="${esc(href)}" target="_blank" rel="noopener">Open response form</a></goa-link>
            ${linkActions(h, href)}
          </div>
          <p class="furniture-meta">This link works in this demo browser. No email was sent. Expires ${timestamp(h.expires)}.</p><div class="cmac-email-preview" role="status"></div>` : ''}
      </article>`;
    }).join('')}</div>`;
  }
  function messages(r, conversation, question, replyForm, closed) {
    const history = conversation.filter(entry => entry !== question);
    const entries = history.map(entry => {
      const sent = entry.kind === 'reply';
      const awaiting = sent && r.stage === 'response' && entry === r.thread.at(-1);
      const files = evidence(entry.files || [], r.id, !sent);
      return `<li ${sent ? 'data-sent-message tabindex="-1"' : ''}>
        ${WORTS_PROCESS.messageHeader(entry.actor,entry.at,sent ? 'Message sent · Demo' : 'Message')}
        ${entry.text ? `<p>${esc(entry.text)}</p>` : ''}
        ${sent ? files : WORTS_PROCESS.referenceFiles(files)}
        ${awaiting ? `<p class="reply-outcome">${esc(F.state(r).next)}</p>` : ''}
      </li>`;
    }).join('');
    const compose = closed ? '' : question ? replyForm :
      `<goa-details maxwidth="100%" heading="Message the furniture team">${replyForm}</goa-details>`;
    const thread = entries ? `<ol class="furniture-thread">${entries}</ol>` : question ? '' : '<p>No messages about this work order.</p>';
    return `<div class="process-thread"><section class="furniture-card" id="cmac-messages">
      ${question ? compose+thread : thread+compose}
    </section></div>`;
  }
  function request(r) {
    r = { ...r, facts: window.FurnitureDemo.submittedFacts(r) };
    const s = F.state(r), f = F.data(r), status = WORTS_REQUEST_STATUS.forReference(r.id);
    const events = r.activity.map(e => ({ kind: e.kind === 'fulfilment' ? 'fulfilling' : e.kind === 'status' ? (/proposal|selection|shared/i.test(e.text) ? 'proposal' : 'review-complete') : e.kind, author: e.actor, text: e.text, time: e.at }));
    const order = window.WORTS_PRODUCT?.initial(r.id)?.order;
    const conversation = WORTS_PROCESS.messageHistory(order, r.thread);
    const snapshot = order?.snapshot || {};
    const activeFulfilment = !!f.readiness || !!f.deliveries?.length || !!f.closure;
    const original = { ...r, facts: V.submittedFacts(r, snapshot) };
    const shareNeeded = s.attention && (r.stage === 'ready' || s.needsProposalLink);
    const needsReply = s.attention && r.stage === 'information';
    const question = needsReply && r.thread.findLast(entry => entry.kind === 'question');
    const actions = needsReply ? WORTS_PROCESS.replyButton(r.id)
      : s.label === 'Confirm receipt' ? button('Confirm receipt', 'jump', 'receipt', 'primary')
      : shareNeeded ? s.needsProposalLink ? button('Share proposal', 'jump', 'share', 'primary')
        : button('Review proposal','jump','proposal','primary')
      : status.receiving?.canConfirm ? button('Review resolution', 'jump', 'issues', 'secondary')
      : status.proposalLink ? button('View proposal links', 'jump', 'links', 'secondary')
      : s.label === 'Changes requested' && r.emails.some(email => email.decision?.choice === 'changes' &&
          email.proposal?.version === r.proposals.at(-1)?.version) ? button('View client feedback', 'jump', 'feedback', 'secondary') : '';
    const receipt = s.label === 'Confirm receipt' && f.deliveries?.find(batch => !batch.receipt);
    const referenceFiles = WORTS_PROCESS.referenceFiles(evidence(receipt?.files || [], r.id, true), 'Delivery evidence');
    const fields = `<div class="reply-fields">
      <goa-form-item label="${question ? 'Your reply' : 'Message to the furniture team'}"
          helptext="This sends a message in the demo. Your original request stays unchanged.">
        <goa-textarea name="message-note" rows="4" width="100%" maxwidth="100%"
          arialabel="${question ? 'Your reply' : 'Message to the furniture team'}"></goa-textarea>
      </goa-form-item>
      ${question ? WORTS_WIDTHS.render(r,true) : ''}
      <goa-form-item label="Attach a supporting file" requirement="optional" helptext="PDF, PNG, JPG or TXT">
        <goa-file-upload-input variant="button" maxfilesize="10MB"></goa-file-upload-input>
      </goa-form-item>
      <div class="cmac-selected-files" role="status"></div>
    </div>`;
    const context = question ? WORTS_PROCESS.question(question.actor,question.at,question.text,
      WORTS_PROCESS.referenceFiles(evidence(question.files || [], r.id, true))) : '';
    const replyForm = form(r, question ? 'Reply to FRC' : 'Send a message', 'message',
      context + fields, '', question ? 'Submit reply' : 'Send message');
    const previous = document.querySelector('#furniture-coordination');
    const openPanels = previous?.dataset.ref === r.id
      ? [...previous.querySelectorAll('[data-history-panel][open]')].map(panel => panel.dataset.historyPanel) : [];
    const detailPanel = (key, label, body) => body ? `<details class="history-detail" data-history-panel="${key}" ${openPanels.includes(key) ? 'open' : ''}>
      <summary>${label}</summary><div class="furniture-stack">${body}</div>
    </details>` : '';
    const history = coordinatedHistory(r, order, question, {
          proposal: detailPanel('proposal', 'Proposal details', V.coordinatedProposal(r, original.facts, status.deliveryTiming) + proposalSharing(r)),
          arrangements: detailPanel('arrangements', 'View fulfilment arrangements', activeFulfilment || r.stage === 'accepted' ? arrangement(r) : ''),
          delivery: detailPanel('delivery', 'View delivery and receipt', activeFulfilment ? deliveries(r) : ''),
          issues: detailPanel('issues', 'View delivery issues', activeFulfilment ? issues(r) : ''),
          settlement: detailPanel('settlement', 'View verification and closure', activeFulfilment ? settlement(r) : '')
    }, detailPanel);
    const content = {
      historyIncludesFulfilment: true,
      messageTitle: r.facts.title,
      activity: activity(r),
      milestoneContent: history.milestoneContent,
      milestoneActions: {
        costed: recordDecision(r),
        work: !f.closure ? `<goa-details heading="Request information or a delivery update">${otherRequestForm(r)}<p class="furniture-meta">This local prototype creates a response link. No live email is sent.</p></goa-details>` : ''
      },
      action: actions+referenceFiles,
      summary: `<section class="furniture-card record-summary"><h2>Request Summary</h2>${V.facts(original, status.deliveryTiming)}<dl class="furniture-specs cmac-original-context">${[['Requester', snapshot.name], ['Facility reference', snapshot.facility], ['Site contact', [snapshot.site, snapshot.sitePhone].filter(Boolean).join(' · ')], ['Funding source', snapshot.funding], ['Available budget', snapshot.budgetAmount ? money(Number(snapshot.budgetAmount) * 100) + ' · ' + (snapshot.budgetStatus || 'Confirmation status unknown') : 'Not confirmed']].filter(([,value]) => value).map(([label,value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>${history.requestDetails}</section>`,
      thread: messages(r, conversation, question, replyForm, !!f.closure),
      files: `<section class="furniture-card"><h2>Documents and evidence</h2>${evidence([...(r.facts.attachments || []), ...F.evidence(r)], r.id) || '<p>No additional supporting files recorded.</p>'}<goa-link><a href="#/request/${encodeURIComponent(r.id)}/attachments">View original submitted files</a></goa-link></section>`
    };
    const journey = window.WORTS_UI.recordJourney(s.stage, content, { reference: r.id, snapshot, submitted: timestamp(r.createdAt), events });
    return `<section id="furniture-coordination" class="furniture-bridge" data-ref="${esc(r.id)}" data-revision="${r.revision || 0}">${WORTS_PROCESS.requestHeader(r.id, r.facts.title, WORTS_PROCESS.messageButton(r.id, conversation), {building:r.facts.building,floor:r.facts.room,city:r.facts.city,location:[r.facts.building,r.facts.room].filter(Boolean).join(' · ')})}${journey}<div id="cmac-feedback" role="status"></div></section>`;
  }
  function openHistoryPanel(target) {
    const panel = target.closest('[data-history-panel]');
    if (!panel) return;
    if (panel.closest('[data-resource-panel="details"]')) {
      WORTS_PROCESS.showResource(panel.closest('.work-order-process'), 'details');
    }
    const milestone = panel.closest('[data-process-record]');
    if (milestone?.hidden) WORTS_PROCESS.showMilestone(milestone.closest('.work-order-process'), milestone.dataset.processRecord);
    panel.open = true;
  }
  function enhance(root, r) {
    cleanup(); restore(root, r);
    window.WORTS_UI.enhance(root);
  }
  // Storage events refer to the whole collection, not necessarily this order.
  // Do not tear down live text fields and file inputs when another tab writes.
  function canRefresh(root, event) {
    const section = root.querySelector('#furniture-coordination');
    if (!section) return true;
    const request = F.record(section.dataset.ref);
    if (request && (request.revision || 0) === Number(section.dataset.revision)) return false;
    const editing = section.querySelector('[data-edited], [data-busy], [data-confirm-revoke]');
    if (!editing) return true;
    const form = editing.closest('form, .frc-quote, .intake-decision, [data-confirm-revoke]');
    const alert = form?.querySelector('.cmac-form-feedback, .furniture-error') || section.querySelector('#cmac-feedback');
    if (alert) alert.textContent = 'This work order changed in another tab. Copy your edits and reopen it before saving.';
    return false;
  }

  document.addEventListener('input', event => {
    const field = event.target.closest?.('#furniture-coordination [name], #furniture-coordination [data-match-note]');
    if (field) field.dataset.edited = 'true';
    if (field?.matches('.cmac-form :is(goa-input,goa-textarea)') && event.composedPath()[0]?.value != null)
      field.dataset.currentValue = event.composedPath()[0].value;
    if (field) showReceiptBalance(field);
  });
  for (const type of ['_input', '_change']) document.addEventListener(type, e => {
    const c = e.target.closest('.cmac-form [name]');
    if (!c || e.detail?.value === undefined) return;
    c.dataset.edited = 'true';
    if (c.matches('goa-checkbox-list[name="proposal-recipient"]')) {
      const form = c.closest('form');
      form.querySelector('.cmac-form-feedback').textContent = '';
      if (form.querySelector('.f04-decision-rule')) queueMicrotask(() => {
        if (form.isConnected) checkRecipients(form,F.record(form.dataset.ref));
      });
      return;
    }
    c.dataset.currentValue = String(e.detail.value);
    if (c.getAttribute('name')==='decision-type') {
      const result = c.closest('form').querySelector('[data-client-result]');
      if (result) result.hidden = e.detail.value!=='client';
    }
    showReceiptBalance(c);
  });
  document.addEventListener('_selectFile', e => {
    const form = e.target.closest('.cmac-form');
    if (!form) return;
    const file = e.detail?.file;
    if (!file) return;
    try {
      if (file.size > 10 * 1024 * 1024 || !file.size || !/\.(pdf|png|jpe?g|txt)$/i.test(file.name)) throw new Error('Use a non-empty PDF, PNG, JPG or TXT file up to 10 MB.');
      form.dataset.edited = 'true';
      const list = filesFor.get(form) || []; list.push(file); filesFor.set(form, list);
      form.querySelector('.cmac-selected-files').textContent = list.map(f => f.name).join(' · ') +
        (form.closest('#cmac-messages') ? ' · attached to your message' : ' · ready to save with this record');
    } catch (err) { error(form, err); }
  }, true);
  const shareTriggers = new WeakMap();
  function closeProposalSharing(panel, restore = true) {
    panel.removeAttribute('open');
    panel.hidden = true;
    panel.querySelector('.cmac-form-feedback').textContent = '';
    const trigger = shareTriggers.get(panel.querySelector('form'));
    if (restore && trigger?.isConnected) requestAnimationFrame(() => window.WORTS_UI.focusControl(trigger));
  }
  document.addEventListener('_close', e => {
    if (e.target.id === 'cmac-proposal-sharing') closeProposalSharing(e.target);
  }, true);
  document.addEventListener('_click', async e => {
    const c = e.target.closest('[data-cmac-action]');
    if (!c || window.WORTS_FRC || !window.WORTS_PRODUCT || document.documentElement.dataset.demoAuth !== 'in') return;
    const section = c.closest('#furniture-coordination'), id = section?.dataset.ref;
    if (!id) return;
    const action = c.dataset.cmacAction, value = c.dataset.value, form = c.closest('.cmac-form') || c.closest('#cmac-proposal-sharing')?.querySelector('form');
    const r = F.record(id);
    if (action === 'close-share') return closeProposalSharing(c.closest('#cmac-proposal-sharing'));
    if (action.startsWith('proposal-pdf-')) {
      try { await V.proposalPDFAction(action.slice('proposal-pdf-'.length), proposalSnapshot(r), contactsFor(form).map(contact => contact.name).join(', ')); }
      catch (err) { error(form, err); }
      return;
    }
    if (action === 'jump' && value === 'share') {
      const panel = section.querySelector('#cmac-proposal-sharing');
      if (panel) {
        openHistoryPanel(panel);
        const entry = panel.querySelector('form');
        shareTriggers.set(entry, c);
        checkRecipients(entry,r);
        WORTS_PRODUCT.layoutModal(panel);
        panel.hidden = false;
        panel.setAttribute('open','true');
        requestAnimationFrame(() => {
          if (entry.closest('#cmac-proposal-sharing')?.hasAttribute('open')) entry.scrollIntoView({block:'start'});
        });
      }
      return;
    }
    if (action === 'jump' && value === 'proposal') {
      const proposal = section.querySelector('[data-history-panel="proposal"]');
      if (proposal) {
        openHistoryPanel(proposal);
        proposal.querySelector('summary').focus({preventScroll:true});
        proposal.scrollIntoView({block:'start'});
      }
      return;
    }
    if (action === 'jump' && value === 'feedback') {
      const target = section.querySelector('[data-client-feedback]');
      if (target) {
        WORTS_PROCESS.showMilestone(target.closest('.work-order-process'), target.closest('[data-process-record]').dataset.processRecord);
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'center'});
      }
      return;
    }
    if (action === 'existing-link' || (action === 'jump' && value === 'links')) {
      const token = action==='existing-link' ? value : WORTS_REQUEST_STATUS.forReference(id).proposalLink;
      if (action==='existing-link') closeProposalSharing(c.closest('#cmac-proposal-sharing'),false);
      const card = token && section.querySelector('[data-f04-handoff="' + CSS.escape(token) + '"]');
      if (card) {
        openHistoryPanel(card);
        card.focus({preventScroll:true});
        (card.closest('.proposal-links') || card).scrollIntoView({block:'start'});
      }
      return;
    }
    if (action === 'jump') {
      const reply = value === 'message';
      const target = section.querySelector(reply ? '#cmac-messages form'
        : value === 'issues' ? '[data-history-panel="issues"] goa-details[heading="Confirm this issue is resolved"]'
        : '[data-history-panel="delivery"] .cmac-delivery goa-details');
      if (!target) return;
      if (reply) WORTS_PROCESS.showResource(target.closest('.work-order-process'),'messages');
      else openHistoryPanel(target);
      if (!reply) target.setAttribute('open','true');
      requestAnimationFrame(() => {
        const focus = target.querySelector('.clarification-question') || target;
        focus.tabIndex = -1;
        focus.focus({ preventScroll: true });
        const panel = focus.closest('#cmac-messages');
        const anchor = panel && innerHeight >= panel.offsetHeight + 120 ? panel : focus;
        anchor.scrollIntoView({ block:'start', behavior:'instant' });
      });
      return;
    }
    if (action === 'retry') return restore(section, r);
    if (action === 'copy') {
      try { await navigator.clipboard.writeText(value); document.querySelector('#announcer').textContent = 'Response link copied.'; }
      catch { section.querySelector('#cmac-feedback').textContent = 'Copy this response link: ' + value; }
      return;
    }
    if (action === 'email') {
      const list = c.closest('.cmac-external');
      const box = c.closest('[data-f04-handoff]').querySelector('.cmac-email-preview');
      const isOpen = box.hasChildNodes();
      for (const open of list.querySelectorAll('.cmac-email-preview:not(:empty)')) {
        const toggle = open.closest('[data-f04-handoff]').querySelector('[data-cmac-action="email"]');
        open.replaceChildren();
        toggle.textContent = 'Preview email';
      }
      if (isOpen) return;
      const h = r.handoffs.find(entry => entry.token === value);
      if (!h || F.linkUnavailableReason(r,h) || h.response || F.data(r).closure) {
        box.textContent = 'This link is no longer active.';
      } else {
        const quote = h.kind === 'proposal' && h.snapshot.proposal ? WORTS_PRICING.normalize(h.snapshot.proposal) : null;
        const amount = !quote || quote.total == null ? 'Estimate unavailable' : quote.totals.newQuantity
          ? V.money(quote.total) + ' CAD' : 'No charge';
        const href = new URL('external.html#' + h.token, location.href).href;
        box.innerHTML = `<goa-callout type="information" heading="Email preview · not sent" maxwidth="100%">
          <p>To: <strong>${esc(h.recipient)}</strong><br>${esc(h.email)}</p>
          <p>Subject: ${esc(r.id)} — ${esc(h.kind)} response requested</p>
          ${quote ? `<p>Proposal v${esc(quote.version)} · ${esc(amount)}</p>` : ''}
          ${h.note ? `<p class="furniture-copy">${esc(h.note)}</p>` : ''}
          <goa-link><a href="${esc(href)}" target="_blank" rel="noopener">Open response form</a></goa-link>
        </goa-callout>`;
      }
      c.textContent = 'Hide preview';
      box.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (action === 'revoke' || action === 'cancel-revoke') {
      const card = c.closest('[data-f04-handoff]');
      const trigger = card.querySelector('[data-cmac-action="revoke"]');
      section.querySelectorAll('[data-confirm-revoke]').forEach(n => n.remove());
      if (action === 'cancel-revoke') return WORTS_UI.focusControl(trigger);
      const link = r.handoffs.find(h => h.token === value);
      if (!link) return;
      const confirm = document.createElement('div');
      confirm.setAttribute('data-confirm-revoke','');
      confirm.innerHTML = `<goa-callout type="important" heading="Revoke this link?" maxwidth="100%">
        <p>${esc(link.recipient)} (${esc(link.email)}) will no longer be able to respond through this link.</p>
        <div class="furniture-actions">${button('Keep link','cancel-revoke')}${button('Confirm revocation','confirm-revoke',value,'primary')}</div>
        ${feedback()}</goa-callout>`;
      card.append(confirm);
      WORTS_UI.focusControl(confirm.querySelector('goa-button'));
      confirm.scrollIntoView({block:'nearest'});
      return;
    }
    if (c.dataset.busy) return;
    c.dataset.busy = 'true'; c.setAttribute('disabled', 'true');
    try {
      const revision = Number((form || section).dataset.revision);
      if ((r.revision || 0) !== revision) throw new Error('This work order changed. Copy your edits and reopen it before saving.');
      if (action==='share' && value==='proposal' && !checkRecipients(form,r)) {
        const existing = form.querySelector('.existing-access goa-button');
        existing.scrollIntoView({block:'nearest'});
        WORTS_UI.focusControl(existing);
        return;
      }
      if (action==='decision') {
        if (!read(form,'decision-type')) throw new Error('Choose a decision type.');
        if (read(form,'decision-type')==='client' && !read(form,'decision-choice')) throw new Error('Choose the client’s decision.');
      }
      const inputData = { revision };
      if (form) {
        inputData.person = read(form,'proof-person');
        inputData.source = read(form,'proof-source');
        const noteField = action === 'share' ? 'handoff-note' : action + '-note';
        inputData.note = read(form,noteField);
        F.checkText(inputData);
        inputData.files = await F.storeFiles(id, filesFor.get(form) || []);
        if (!form.isConnected) return;
      }
      let createdTokens, proposalTokens;
      if (action === 'share') {
        const kind = value === 'proposal' ? value : read(form, 'handoff-kind');
        const recipientIds = kind === 'proposal' ? V.selectedRecipients(form) : undefined;
        if (recipientIds && !recipientIds.length) {
          form.querySelector('.cmac-form-feedback').textContent = 'Select a client from the permitted demo contacts.';
          const first = form.querySelector('goa-checkbox');
          form.querySelector('.cmac-form-feedback').scrollIntoView({ block: 'start' });
          window.WORTS_UI.focusControl(first);
          return;
        }
        const tokens = F.share(id, { revision, kind, recipientIds,
          recipient: read(form, 'handoff-recipient'), email: read(form, 'handoff-email'), note: inputData.note });
        createdTokens = Array.isArray(tokens) ? tokens : [tokens];
        if (kind === 'proposal') proposalTokens = createdTokens;
      }
      else if (action === 'receipt') {
        const batch = F.data(r).deliveries.find(b => b.id === value);
        F.act(id, action, { ...inputData, batch: value, date: read(form, 'receipt-date'), quantities: Object.fromEntries(batch.lines.map(l => [l.id, { accepted: read(form, 'accepted-' + l.id), damaged: read(form, 'damaged-' + l.id) }])) });
      } else if (action === 'decision') F.act(id, action, { ...inputData, type: read(form, 'decision-type'), choice: read(form, 'decision-choice') });
      else if (action === 'confirm-revoke') F.act(id, 'revoke', { ...inputData, token: value });
      else F.act(id, action, { ...inputData, issue: value });
      if (section.isConnected) window.dispatchEvent(new Event('cmac-refresh'));
      if (action === 'message') {
        const latest = document.querySelector('#cmac-messages [data-sent-message]:last-child');
        WORTS_PROCESS.showResource(latest?.closest('.work-order-process'), 'messages');
        latest?.focus({ preventScroll:true });
        latest?.scrollIntoView({ block:'center', behavior:'instant' });
      }
      if (action === 'confirm-revoke') {
        const updated = document.querySelector('[data-f04-handoff="' + CSS.escape(value) + '"]');
        if (updated) {openHistoryPanel(updated); updated.focus(); }
      }
      if (createdTokens) {
        const first = document.querySelector('[data-f04-handoff="' + CSS.escape(createdTokens[0]) + '"]');
        if (first) openHistoryPanel(first);
        first?.focus({ preventScroll: true });
        (first?.closest('.proposal-links') || first)?.scrollIntoView({ block: 'start' });
      }
      document.querySelector('#announcer').textContent = proposalTokens ? proposalTokens.length + (proposalTokens.length === 1 ? ' proposal link' : ' proposal links') + ' created. No live email was sent.' : action === 'message'
        ? 'Message sent in the demo. ' + (r.stage === 'information' ? 'FRC will review your reply.' : 'The furniture team can read it here.')
        : 'Record saved. Work order updated.';
    } catch (err) { const local = form || c.closest('[data-confirm-revoke]');
      if (local?.isConnected) error(local, err);
      else if (section.isConnected) section.querySelector('#cmac-feedback').textContent = err.message; }
    finally { if (c.isConnected) { c.removeAttribute('disabled'); delete c.dataset.busy; } }
  }, true);
  addEventListener('hashchange', cleanup);
  window.FurnitureCmacUI = { request, milestoneEntries, enhance, canRefresh, input, text, select, upload, read, error, feedback, filesFor, restore, evidence, cleanup };
})();
