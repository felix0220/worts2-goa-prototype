(() => {
  'use strict';
  const F = window.FurnitureFulfilment, V = window.FurnitureView;
  const { esc, badge, timestamp, money } = V;
  const filesFor = new WeakMap();
  const urls = new Set();
  const button = (text, action, value = '', type = 'secondary') => `<goa-button type="${type}" data-cmac-action="${action}" data-value="${esc(value)}">${esc(text)}</goa-button>`;
  const input = (name, label, value = '', type = 'text', help = '') => `<goa-form-item label="${esc(label)}" ${help ? `helptext="${esc(help)}"` : ''}><goa-input name="${name}" type="${type}" value="${esc(value)}" width="100%" arialabel="${esc(label)}" debounce="0" ${type === 'number' ? 'min="0" step="1"' : ''}></goa-input></goa-form-item>`;
  const text = (name, label, value = '') => `<goa-form-item label="${esc(label)}"><goa-textarea name="${name}" value="${esc(value)}" rows="3" width="100%" maxwidth="100%" arialabel="${esc(label)}"></goa-textarea></goa-form-item>`;
  const select = (name, label, choices) => `<goa-form-item label="${esc(label)}"><goa-dropdown name="${name}" value="${esc(choices[0][0])}" width="100%" arialabel="${esc(label)}">${choices.map(([v, l]) => `<goa-dropdown-item value="${esc(v)}" label="${esc(l)}"></goa-dropdown-item>`).join('')}</goa-dropdown></goa-form-item>`;
  const upload = () => '<goa-form-item label="Supporting evidence (optional)" helptext="PDF, PNG, JPG or TXT · up to 10 MB per file"><goa-file-upload-input variant="button" maxfilesize="10MB"></goa-file-upload-input></goa-form-item><div class="cmac-selected-files" role="status"></div>';
  const feedback = () => '<div class="cmac-form-feedback" role="alert" tabindex="-1"></div>';
  const proofFields = () => input('proof-person', 'Confirmed or reported by', '', 'text', 'Name the person who supplied the information; you remain the recorder.') + input('proof-source', 'Source reference', '', 'text', 'For example, the email subject and date or delivery reference. A reference or file is required.') + upload();
  const read = (form, name) => { const c = form.querySelector(`[name="${name}"]`); return c?.dataset.currentValue ?? c?.value ?? c?.getAttribute('value') ?? ''; };
  const error = (form, e) => { const node = form.querySelector('.cmac-form-feedback'); node.textContent = e.message || String(e); node.focus(); node.scrollIntoView({ block: 'nearest' }); };
  function form(r, heading, action, body, value = '', label = 'Save record') {
    return `<form class="cmac-form furniture-stack" data-ref="${esc(r.id)}" data-revision="${r.revision || 0}" onsubmit="return false" aria-label="${esc(heading)}">${action === 'message' ? '' : `<h3>${heading}</h3>`}${body}${feedback()}<div class="furniture-actions">${button(label, action, value, 'primary')}</div></form>`;
  }
  function evidence(files, owner, includeIcon = false) {
    return files.length ? `<ul class="cmac-evidence">${files.map(f => `<li data-evidence-id="${esc(f.id || '')}" data-evidence-owner="${esc(f.owner || owner)}">
      ${includeIcon ? '<goa-icon class="file-card-icon" type="goa-file" size="xlarge" ariahidden="true"></goa-icon>' : ''}<span class="evidence-name">${esc(f.name)}</span>
      <span class="furniture-meta" data-evidence-status>Loading saved file…</span><span data-evidence-controls></span>
    </li>`).join('')}</ul>` : '';
  }
  async function restore(root, r) {
    const all = [...(r.facts.attachments || []), ...F.evidence(r), ...r.thread.flatMap(message => message.files || [])];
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
  function activity(r) {
    const entries = [...r.activity].reverse().map(entry => {
      const message = F.isMessageLog(entry);
      return `<li>${WORTS_PROCESS.messageHeader(entry.actor,entry.at,message ? 'Message' : 'Record update')}<p>${esc(entry.text)}</p></li>`;
    });
    return `<section class="furniture-card"><h2>Activity</h2><ol class="furniture-thread">${entries.join('')}</ol></section>`;
  }
  function arrangement(r) {
    const f = F.data(r), ready = f.readiness;
    return `<section class="furniture-card"><h2>Fulfilment arrangements</h2>${!ready ? '<p>The coordinator has not recorded delivery arrangements yet. A confirmed selection does not reserve stock.</p>' : `<dl class="furniture-specs"><div><dt>Availability</dt><dd>${esc(ready.availability)}</dd></div><div><dt>Delivery window</dt><dd>${esc(ready.window)}</dd></div><div><dt>Receiving location</dt><dd>${esc(ready.address)}</dd></div><div><dt>Site contact</dt><dd>${esc(ready.contact)}</dd></div><div><dt>Recorded by</dt><dd>${esc(ready.by)} · ${timestamp(ready.at)}</dd></div><div><dt>Source</dt><dd>${esc(ready.source)}</dd></div></dl>${badge(ready.confirmed ? 'Arrangements recorded' : 'Authorisation / arrangements pending')}`}<p class="furniture-meta">Estimated dates, availability and confirmed receipt are separate records.</p></section>`;
  }
  function deliveries(r) {
    const f = F.data(r), rows = F.summary(r);
    const counts = rows.map(l => `<tr><td>${esc(l.name)}</td><td>${l.quantity}</td><td>${l.accepted}</td><td>${l.outstanding}</td></tr>`).join('');
    const batches = (f.deliveries || []).map(b => `<article class="cmac-delivery"><div class="furniture-card-heading"><h3>Delivery · ${esc(b.at)}</h3>${badge(b.receipt ? 'Receipt recorded' : 'Receipt needed', b.receipt ? 'success' : 'important')}</div><p>Reported by ${esc(b.by)} · ${esc(b.source || 'No source recorded')}</p>${b.note ? `<p>${esc(b.note)}</p>` : ''}<ul>${b.lines.map(l => `<li>${l.quantity} × ${esc(rows.find(x => x.id === l.id)?.name || l.id)}</li>`).join('')}</ul>${evidence(b.files || [], r.id)}${b.receipt ? `<goa-callout type="information" heading="Receiving-site confirmation"><p>${esc(b.receipt.person)} · recorded by ${esc(b.receipt.by)} · ${esc(b.receipt.at)}</p><p>${esc(b.receipt.source)}</p><ul>${b.receipt.lines.map(l => `<li>${esc(rows.find(x => x.id === l.id)?.name || l.id)}: ${l.accepted} accepted, ${l.damaged} damaged, ${l.missing} missing</li>`).join('')}</ul>${b.receipt.note ? `<p>${esc(b.receipt.note)}</p>` : ''}${evidence(b.receipt.files || [], r.id)}</goa-callout>` : !f.closure ? `<goa-details heading="Confirm this delivery">${form(r, 'What did the receiving site receive?', 'receipt', input('receipt-date', 'Actual receipt date', '', 'date') + b.lines.map(l => `<fieldset class="cmac-quantity"><legend>${esc(rows.find(x => x.id === l.id)?.name || l.id)} · ${l.quantity} reported</legend><div class="cmac-two-col">${input('accepted-' + l.id, 'Accepted quantity', '', 'number')}${input('damaged-' + l.id, 'Damaged quantity', '0', 'number')}</div></fieldset>`).join('') + text('receipt-note', 'Damage or missing items (required if quantities do not match)') + proofFields(), b.id, 'Confirm receipt')}</goa-details>` : ''}</article>`).join('');
    return `<section class="furniture-card"><h2>Delivery and receipt</h2>${rows.length ? `<div class="cmac-table" tabindex="0" role="region" aria-label="Requested and accepted quantities"><table><thead><tr><th>Furniture</th><th>Requested</th><th>Accepted</th><th>Outstanding</th></tr></thead><tbody>${counts}</tbody></table></div>` : '<p>Delivery quantities will be available after a proposal is prepared.</p>'}${batches || '<p>No actual delivery has been reported. Planned dates do not confirm delivery.</p>'}</section>`;
  }
  function decisions(r) {
    const f = F.data(r);
    return `<section class="furniture-card"><h2>Decisions and supporting records</h2>${(f.decisions || []).map(d => `<article class="cmac-delivery"><h3>${d.type === 'client' ? 'Client decision' : 'Recycled / purchased sourcing decision'}</h3><p>${esc(d.text)}</p><p class="furniture-meta">${esc(d.person)} · ${esc(d.source)} · recorded by ${esc(d.by)} · ${timestamp(d.at)}</p>${evidence(d.files || [], r.id)}</article>`).join('') || '<p>No separate sourcing decision or rationale has been recorded.</p>'}${!f.closure ? `<goa-details heading="Record a decision received outside WORTS 2">${form(r, 'Keep the decision and its source together', 'decision', select('decision-type', 'Decision type', [['sourcing', 'Recycled / purchased sourcing'], ...(r.stage === 'shared' ? [['client', 'Client selection']] : [])]) + (r.stage === 'shared' ? select('decision-choice', 'Client selection result (only for a client decision)', [['accepted', 'Selection confirmed'], ['changes', 'Changes requested']]) : '') + text('decision-note', 'Decision and rationale') + proofFields())}<p class="furniture-meta">Recording a decision does not grant purchasing, payment or closure authority.</p></goa-details>` : ''}</section>`;
  }
  function issues(r) {
    const f = F.data(r);
    return `<section class="furniture-card"><h2>Delivery issues</h2>${(f.issues || []).map(i => `<article class="cmac-delivery"><div class="furniture-card-heading"><h3>${esc(i.text)}</h3>${badge(i.resolved ? 'Resolved' : 'Coordinator follow-up', i.resolved ? 'success' : 'important')}</div><p class="furniture-meta">${esc(i.by)} · ${timestamp(i.at)} · ${esc(i.source || 'Receiving-site report')}</p>${evidence(i.files || [], r.id)}${i.resolved ? `<p>Resolution confirmed by ${esc(i.resolved.person)}. ${esc(i.resolved.source)}</p>` : `<p>Responsible: Joy · Furniture Coordinator. Next: address the reported damage or missing items.</p><goa-details heading="Confirm this issue is resolved">${form(r, 'Confirm the resolution with a source', 'resolve', text('resolve-note', 'Resolution details') + proofFields(), i.id, 'Confirm resolution')}</goa-details>`}</article>`).join('') || '<p>No delivery issues reported.</p>'}${!f.closure && f.readiness ? `<goa-details heading="Report a delivery issue">${form(r, 'Tell the coordinator what needs attention', 'issue', text('issue-note', 'What is damaged, missing or incorrect?') + input('proof-source', 'Source reference (optional)') + upload(), '', 'Report issue')}</goa-details>` : ''}</section>`;
  }
  function settlement(r) {
    const f = F.data(r);
    return `<section class="furniture-card"><h2>Verification and closure</h2><dl class="furniture-specs"><div><dt>Receipt / verification record</dt><dd>${esc(f.verification?.source || f.verification?.note || 'Formal verification requirements are not confirmed. Receiving-site confirmation is recorded separately.')}</dd></div>${F.paid(r) ? `<div><dt>Invoice and settlement</dt><dd>${esc(f.payment?.status === 'confirmed' ? 'External payment confirmation recorded' : 'No payment confirmation recorded')}</dd></div><div><dt>Settlement source</dt><dd>${esc(f.payment?.source || 'Awaiting the coordinator’s external finance record')}</dd></div>${f.invoice ? `<div><dt>Invoice received</dt><dd>${esc(f.invoice.reference)} · ${timestamp(f.invoice.receivedAt)}</dd></div><div><dt>Actual invoiced amount · new items only</dt><dd>${money(f.invoice.amount)} CAD<br>${esc(f.invoice.source)}</dd></div>` : ''}${f.payment?.at ? `<div><dt>Payment confirmation date</dt><dd>${timestamp(f.payment.at)}</dd></div>` : ''}` : `<div><dt>Recycled furniture</dt><dd>No charge · No payment required</dd></div>`}<div><dt>Closure</dt><dd>${f.closure ? `${esc(f.closure.by)} · ${timestamp(f.closure.at)}<br>${esc(f.closure.note)}<br>${esc(f.closure.source)}` : 'Not closed. The furniture team records closure after checking the applicable requirements.'}</dd></div></dl></section>`;
  }
  const permittedContacts = window.FurnitureDemo.proposalRecipients;
  const proposalSnapshot = request => ({ ref: request.id, title: request.facts.title, proposal: request.proposals.at(-1) });
  const contactsFor = form => V.selectedRecipients(form).map(id => permittedContacts.find(contact => contact.id === id));
  function proposalSharing(r) {
    if (!['ready', 'shared'].includes(r.stage) || !r.proposals.length || F.data(r).closure) return '';
    const { ref } = proposalSnapshot(r);
    const body = `
      <p class="furniture-meta f04-demo-note">No email is sent. Each client gets a demo link. The first decision closes the other links.</p>
      ${feedback()}${V.proposalRecipients(permittedContacts)}
      ${V.proposalAttachment(ref, 'data-cmac-action')}
      ${V.proposalMessage('handoff-note')}`;
    return `<div class="f04-share-section">
      ${button('Share with client', 'jump', 'share', 'primary')}
      <goa-modal id="cmac-proposal-sharing" heading="Share proposal with client" maxwidth="540px" closable="true">
        <form class="cmac-form furniture-stack" data-ref="${esc(r.id)}" data-revision="${r.revision || 0}" onsubmit="return false">
          ${body}
        </form>
        <goa-button-group slot="actions" class="modal-actions product-action-group" alignment="end" gap="relaxed">
          ${button('Cancel', 'close-share')}${button('Create proposal links', 'share', 'proposal', 'primary')}
        </goa-button-group>
      </goa-modal></div>`;
  }

  function otherRequestForm(r) {
    const choices = [['information', 'Client or vendor: provide information'],
      ...(F.data(r).readiness?.confirmed ? [['delivery', 'Vendor: report a delivery']] : [])];
    return form(r, 'Who needs to respond?', 'share', select('handoff-kind', 'Requested response', choices) +
      input('handoff-recipient', 'Recipient name') + input('handoff-email', 'Recipient email', '', 'email') +
      text('handoff-note', 'What do they need to review or provide?'), '', 'Create response link');
  }

  function handoffs(r) {
    const list = r.handoffs || [], closed = !!F.data(r).closure;
    return `<div id="cmac-external" class="furniture-stack"><section class="furniture-card"><h2>Response links</h2>${list.map(h => {
      const decisionRecorded = F.decidedElsewhere(r, h);
      const href = new URL('external.html#' + h.token, location.href).href, ended = !!h.response || h.revoked || decisionRecorded || Date.parse(h.expires) <= Date.now();
      const activeProposal = h.kind === 'proposal' && !ended && !closed;
      const status = h.response ? 'Response received' : h.revoked ? 'Revoked' : decisionRecorded ? 'Decision recorded' : ended ? 'Expired' : 'Awaiting response';
      return `<article class="cmac-delivery" data-f04-handoff="${esc(h.token)}" tabindex="-1">
        <div class="furniture-card-heading">
          <h3>${activeProposal ? 'Proposal link created · no email sent' : esc(h.recipient) + ' · ' + esc(h.kind)}</h3>
          ${badge(status, h.response ? 'success' : 'information')}
        </div>
        ${activeProposal ? V.shareConfirmation({
          ref: h.snapshot.ref, version: h.version, recipients: [{ name: h.recipient, email: h.email }], time: h.at, expires: h.expires,
          next: 'Copy the local link to open it in this demo browser.'
        }) : `<p class="furniture-meta">${esc(h.email)}${h.version != null ? ' · Proposal v' + esc(h.version) : ''} · ${timestamp(h.at)}</p>`}
        ${h.note ? `<p>${activeProposal ? '<strong>Message</strong><br>' : ''}<span>${esc(h.note)}</span></p>` : ''}
        ${h.response ? `<p><strong>${esc(h.response.person)}</strong> · ${timestamp(h.response.at)}</p><p>${esc(h.response.choice || '')} ${esc(h.response.note)}</p>${evidence(h.response.files || [], r.id)}` : !ended && !closed ? `
          <div class="cmac-link-row">
            <goa-link><a href="${esc(href)}" target="_blank" rel="noopener">Open response form</a></goa-link>
            ${button('Copy link', 'copy', href, 'tertiary')}${button('Preview email', 'email', h.token, 'tertiary')}${button('Revoke link', 'revoke', h.token, 'tertiary')}
          </div>
          ${activeProposal ? '' : `<p class="furniture-meta">Local link · expires ${timestamp(h.expires)}. No live email sent.</p>`}` : ''}
      </article>`;
    }).join('') || '<p class="furniture-meta">No response links have been created.</p>'}${!closed ? `<goa-details heading="Request information or a delivery update">${otherRequestForm(r)}<p class="furniture-meta">This local prototype prepares the link and email content. It does not send a live email. Open the link in this browser to demonstrate the return flow.</p></goa-details>` : ''}<div class="cmac-email-preview" role="status"></div></section></div>`;
  }
  function messages(r, question, replyForm, closed) {
    const history = r.thread.filter(entry => entry !== question);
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
    const compose = closed ? '' : `<goa-details maxwidth="100%" heading="${question ? 'Reply to the information request' : 'Message the furniture team'}">${replyForm}</goa-details>`;
    const thread = entries ? `<ol class="furniture-thread">${entries}</ol>` : question ? '' : '<p>No messages about this work order.</p>';
    return `<div class="process-thread"><section class="furniture-card" id="cmac-messages">
      <h2>Messages</h2>${question ? compose+thread : thread+compose}
    </section>${activity(r)}</div>`;
  }
  function request(r) {
    const s = F.state(r), f = F.data(r), status = WORTS_REQUEST_STATUS.forReference(r.id);
    const events = r.activity.map(e => ({ kind: e.kind === 'fulfilment' ? 'fulfilling' : e.kind === 'status' ? (/proposal|selection|shared/i.test(e.text) ? 'proposal' : 'review-complete') : e.kind, author: e.actor, text: e.text, time: e.at }));
    const order = window.WORTS_PRODUCT?.initial()?.order;
    const snapshot = order?.snapshot || {};
    const activeFulfilment = !!f.readiness || !!f.deliveries?.length || !!f.closure;
    const original = { ...r, facts: V.submittedFacts(r, snapshot) };
    const shareNeeded = r.stage === 'ready' || s.needsProposalLink;
    const actions = s.attention ? `<div class="furniture-actions">${button(s.label === 'Confirm receipt' ? 'Confirm receipt' : shareNeeded ? 'Share proposal' : 'Respond to FRC', 'jump', s.label === 'Confirm receipt' ? 'receipt' : shareNeeded ? 'share' : 'message', 'primary')}</div>` : '';
    const question = s.attention && r.stage === 'information' && r.thread.findLast(entry => entry.kind === 'question');
    const receipt = s.label === 'Confirm receipt' && f.deliveries?.find(batch => !batch.receipt);
    const linkedFiles = question?.files || receipt?.files || [];
    const referenceFiles = WORTS_PROCESS.referenceFiles(evidence(linkedFiles, r.id, true),
      question ? 'Attached to this question' : 'Delivery evidence');
    const fields = `<div class="reply-fields">
      <goa-form-item label="${question ? 'Your reply' : 'Message to the furniture team'}"
          helptext="This sends a message in the demo. Your original request stays unchanged.">
        <goa-textarea name="message-note" rows="4" width="100%" maxwidth="100%"
          arialabel="${question ? 'Your reply' : 'Message to the furniture team'}"></goa-textarea>
      </goa-form-item>
      <goa-form-item label="Attach a supporting file" requirement="optional" helptext="PDF, PNG, JPG or TXT">
        <goa-file-upload-input variant="button" maxfilesize="10MB"></goa-file-upload-input>
      </goa-form-item>
      <div class="cmac-selected-files" role="status"></div>
    </div>`;
    const context = question ? WORTS_PROCESS.question(question.actor,question.at,question.text,referenceFiles) : '';
    const replyForm = form(r, question ? 'Reply to FRC' : 'Send a message', 'message',
      context + fields, '', question ? 'Submit reply' : 'Send message');
    const content = {
      action: WORTS_REQUEST_STATUS.nextAction(status,referenceFiles+actions),
      summary: `<section class="furniture-card record-summary"><h2>Request Summary</h2>${V.facts(original, status.deliveryTiming)}${snapshot.subtype && snapshot.subtype !== r.facts.subtype ? `<p class="furniture-meta">Coordination record sourcing route: ${esc(r.facts.subtype)}. The original submitted request type is shown above; no saved record has been rewritten.</p>` : ''}<dl class="furniture-specs cmac-original-context">${[['Requester', snapshot.name], ['Facility reference', snapshot.facility], ['Site contact', [snapshot.site, snapshot.sitePhone].filter(Boolean).join(' · ')], ['Funding source', snapshot.funding], ['Available budget', snapshot.budgetAmount ? money(Number(snapshot.budgetAmount) * 100) + ' · ' + (snapshot.budgetStatus || 'Confirmation status unknown') : 'Not confirmed']].filter(([,value]) => value).map(([label,value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl><div class="furniture-actions"><goa-link leadingicon="document-text" trailingicon="arrow-forward"><a href="#/request/${encodeURIComponent(r.id)}/receipt">View original submission</a></goa-link></div></section>`,
      thread: messages(r, question, replyForm, !!f.closure),
      files: `<section class="furniture-card"><h2>Documents and evidence</h2>${evidence([...(r.facts.attachments || []), ...F.evidence(r)], r.id) || '<p>No additional supporting files recorded.</p>'}<goa-link><a href="#/request/${encodeURIComponent(r.id)}/attachments">View original submitted files</a></goa-link></section>`,
      operations: `<div class="furniture-stack cmac-record">${V.coordinatedProposal(r, original.facts, status.deliveryTiming)}${proposalSharing(r)}${activeFulfilment ? arrangement(r) + deliveries(r) + issues(r) + settlement(r) : r.stage === 'accepted' ? arrangement(r) : ''}${handoffs(r)}${decisions(r)}</div>`
    };
    const journey = window.WORTS_UI.recordJourney(s.stage, content, { reference: r.id, snapshot, submitted: timestamp(r.createdAt), events });
    return `<section id="furniture-coordination" class="furniture-bridge" data-ref="${esc(r.id)}"><nav class="breadcrumb" aria-label="Breadcrumb"><goa-link><a href="#/requests">My Requests</a></goa-link><span aria-hidden="true">/</span><span aria-current="page">${esc(r.id)}</span></nav><header class="request-header"><div class="furniture-card-heading"><div><p class="furniture-meta">${esc(r.id)}</p><h1 id="case-title" tabindex="-1">${esc(r.facts.title)}</h1></div>${button('Print / save PDF', 'print', '', 'tertiary')}</div></header>${journey}<div id="cmac-feedback" role="status"></div></section>`;
  }
  function enhance(root, r) {
    cleanup(); restore(root, r);
    window.WORTS_UI.enhance(root);
  }
  for (const type of ['_input', '_change']) document.addEventListener(type, e => {
    const c = e.target.closest('.cmac-form [name]');
    if (!c || e.detail?.value === undefined) return;
    if (c.matches('goa-checkbox-list[name="proposal-recipient"]')) {
      c.closest('form').querySelector('.cmac-form-feedback').textContent = '';
      return;
    }
    c.dataset.currentValue = String(e.detail.value);
  });
  document.addEventListener('_selectFile', e => {
    const form = e.target.closest('.cmac-form');
    if (!form) return;
    const file = e.detail?.file;
    if (!file) return;
    try {
      if (file.size > 10 * 1024 * 1024 || !file.size || !/\.(pdf|png|jpe?g|txt)$/i.test(file.name)) throw new Error('Use a non-empty PDF, PNG, JPG or TXT file up to 10 MB.');
      const list = filesFor.get(form) || []; list.push(file); filesFor.set(form, list);
      form.querySelector('.cmac-selected-files').textContent = list.map(f => f.name).join(' · ') +
        (form.closest('#cmac-messages') ? ' · attached to your message' : ' · ready to save with this record');
    } catch (err) { error(form, err); }
  }, true);
  const shareTriggers = new WeakMap();
  function closeProposalSharing(panel) {
    panel.removeAttribute('open');
    panel.querySelector('.cmac-form-feedback').textContent = '';
    const trigger = shareTriggers.get(panel);
    if (trigger?.isConnected) requestAnimationFrame(() => window.WORTS_UI.focusControl(trigger));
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
    if (action === 'print') return window.print();
    if (action === 'close-share') return closeProposalSharing(c.closest('goa-modal'));
    if (action.startsWith('proposal-pdf-')) {
      try { await V.proposalPDFAction(action.slice('proposal-pdf-'.length), proposalSnapshot(r), contactsFor(form).map(contact => contact.name).join(', ')); }
      catch (err) { error(form, err); }
      return;
    }
    if (action === 'jump' && value === 'share') {
      const panel = section.querySelector('#cmac-proposal-sharing');
      if (panel) {
        shareTriggers.set(panel, c);
        panel.setAttribute('open', 'true');
        requestAnimationFrame(() => {
          if (!panel.hasAttribute('open')) return;
          panel.querySelector('form').scrollIntoView({ block: 'start' });
        });
      }
      return;
    }
    if (action === 'jump') {
      const reply = value === 'message';
      const target = section.querySelector(reply ? '#cmac-messages goa-details' : '.cmac-delivery goa-details');
      if (!target) return;
      if (reply) WORTS_PROCESS.showResource(target.closest('.work-order-process'),'messages');
      target.setAttribute('open','true');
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
      const h = r.handoffs.find(h => h.token === value);
      const box = section.querySelector('.cmac-email-preview');
      box.innerHTML = `<goa-callout type="information" heading="Email preview · not sent"><p>To: ${esc(h.recipient)} &lt;${esc(h.email)}&gt;</p><p>Subject: ${esc(r.id)} — ${esc(h.kind)} response requested</p>${h.snapshot.proposal ? `<p>Proposal v${h.snapshot.proposal.version} · ${WORTS_PRICING.normalize(h.snapshot.proposal).totals.newQuantity ? V.money(WORTS_PRICING.total(h.snapshot.proposal)) + ' CAD' : 'No charge'}</p>` : ''}<p>${esc(h.note)}</p><p>Open the task link to review the shared details and respond.</p><goa-link><a href="${esc(new URL('external.html#' + h.token, location.href).href)}" target="_blank" rel="noopener">Open response form</a></goa-link></goa-callout>`;
      box.scrollIntoView({ block: 'nearest' }); return;
    }
    if (c.dataset.busy) return;
    c.dataset.busy = 'true'; c.setAttribute('disabled', 'true');
    try {
      const revision = form ? Number(form.dataset.revision) : r.revision || 0;
      const inputData = form ? { revision, person: read(form, 'proof-person'), source: read(form, 'proof-source'), files: await F.storeFiles(id, filesFor.get(form) || []) } : { revision };
      let proposalTokens;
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
          recipient: read(form, 'handoff-recipient'), email: read(form, 'handoff-email'), note: read(form, 'handoff-note') });
        if (kind === 'proposal') proposalTokens = tokens;
      }
      else if (action === 'receipt') {
        const batch = F.data(r).deliveries.find(b => b.id === value);
        F.act(id, action, { ...inputData, batch: value, date: read(form, 'receipt-date'), note: read(form, 'receipt-note'), quantities: Object.fromEntries(batch.lines.map(l => [l.id, { accepted: read(form, 'accepted-' + l.id), damaged: read(form, 'damaged-' + l.id) }])) });
      } else if (action === 'decision') F.act(id, action, { ...inputData, type: read(form, 'decision-type'), choice: read(form, 'decision-choice'), note: read(form, 'decision-note') });
      else if (action === 'revoke') F.act(id, action, { ...inputData, token: value });
      else F.act(id, action, { ...inputData, issue: value, note: read(form, action + '-note') });
      if (section.isConnected) window.dispatchEvent(new Event('cmac-refresh'));
      if (action === 'message') {
        const latest = document.querySelector('#cmac-messages [data-sent-message]:last-child');
        latest?.focus({ preventScroll:true });
        latest?.scrollIntoView({ block:'center', behavior:'instant' });
      }
      if (proposalTokens) {
        const first = document.querySelector('[data-f04-handoff="' + CSS.escape(proposalTokens[0]) + '"]');
        first?.focus({ preventScroll: true });
        first?.scrollIntoView({ block: 'start' });
      }
      document.querySelector('#announcer').textContent = proposalTokens ? proposalTokens.length + (proposalTokens.length === 1 ? ' proposal link' : ' proposal links') + ' created. No live email was sent.' : action === 'message'
        ? 'Message sent in the demo. ' + (r.stage === 'information' ? 'FRC will review your reply.' : 'The furniture team can read it here.')
        : 'Record saved. Work order updated.';
    } catch (err) { if (form?.isConnected) error(form, err); else section.querySelector('#cmac-feedback').textContent = err.message; }
    finally { if (c.isConnected) { c.removeAttribute('disabled'); delete c.dataset.busy; } }
  }, true);
  addEventListener('hashchange', cleanup);
  window.FurnitureCmacUI = { request, enhance, input, text, select, upload, read, error, feedback, filesFor, restore, evidence, cleanup };
})();
