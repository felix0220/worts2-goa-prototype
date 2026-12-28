/* F-02: read-only CMAC projection. Never migrate, save or advance a work order. */
(() => {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const valid = value => !!value && Number.isFinite(Date.parse(value));
  const zone = () => window.WORTS_TIMING?.policy()?.timeZone || 'America/Edmonton';
  const day = value => new Intl.DateTimeFormat('en-CA', {timeZone:zone(),year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
  const dayNumber = value => Date.parse(value + 'T12:00:00Z') / 86400000;
  let policy = null, policyState = 'loading';
  function configure(value) {
    if (value?.schemaVersion !== 1 || !(value.stageInactivityDays === null || Number.isInteger(value.stageInactivityDays) && value.stageInactivityDays > 0)) throw new Error('Invalid status monitoring policy.');
    policy = structuredClone(value); policyState = 'ready';
    window.dispatchEvent(new Event('worts:status-policy'));
    return structuredClone(policy);
  }
  function format(value, short = false) {
    if (!valid(value)) return 'Not recorded';
    return new Intl.DateTimeFormat('en-CA', short ? {timeZone:zone(),month:'short',day:'numeric',year:'numeric'} : {timeZone:zone(),year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(value));
  }
  function person(value) { return typeof value === 'string' ? value.trim() : value?.name || value?.person || ''; }
  function events(order, record) {
    return [
      ...(order.events || []).map(e => ({at:e.time,text:e.text || '',kind:e.kind})),
      ...(record?.activity || []), ...(record?.thread || []),
      ...(order.inbound || []).map(e => ({at:e.time,text:e.text || ''})),
      ...(record?.handoffs || []).flatMap(h => [h,h.response].filter(Boolean)),
      ...[record?.fulfilment?.readiness,record?.fulfilment?.closure,...(record?.fulfilment?.decisions || []),...(record?.fulfilment?.issues || [])].filter(Boolean),
      ...(record?.fulfilment?.deliveries || []).flatMap(b => [{at:b.reportedAt},b.receipt ? {at:b.receipt.recordedAt || b.receipt.at} : null].filter(Boolean))
    ].filter(e => valid(e.at)).sort((a,b) => Date.parse(a.at) - Date.parse(b.at));
  }
  function stageEntry(order, record, stage) {
    const explicit = record?.statusTracking || order.statusTracking;
    if (explicit?.stage === stage && valid(explicit.enteredAt)) return explicit.enteredAt;
    // Only dated stage-entry evidence counts. A new message never resets this clock.
    const kinds = {Submitted:['submitted'],Reviewing:['review'],Fulfilling:['review-complete','fulfilling'],Closed:['completed']}[stage] || [];
    const candidates = (order.events || []).filter(e => kinds.includes(e.kind) && valid(e.time)).map(e => e.time);
    if (stage === 'Submitted') candidates.push(order.submitted || record?.createdAt);
    if (stage === 'Fulfilling') {
      if (record?.fulfilment?.readiness?.confirmed) candidates.push(record.fulfilment.readiness.at);
      candidates.push(...(record?.fulfilment?.deliveries || []).map(b => b.reportedAt));
    }
    if (stage === 'Closed') candidates.push(record?.fulfilment?.closure?.at);
    return candidates.filter(valid).sort((a,b) => Date.parse(a)-Date.parse(b))[0] || '';
  }
  function deliveryTiming(order, record) {
    const sources = [record?.deliveryTiming, order?.deliveryTiming, record?.fulfilment?.deliveryTiming].filter(Boolean);
    // Estimates do not withdraw a booking. A recorded replacement or withdrawal takes precedence as a whole.
    const booking = sources.find(source => Object.hasOwn(source, 'confirmed'));
    return { ...sources[0], confirmed: booking?.confirmed };
  }
  function timing(order, record, stage, now) {
    const dates = deliveryTiming(order,record);
    const confirmedDate = window.WORTS_TIMING.confirmedDelivery(dates)?.date || '';
    const today = day(now), stageEnteredAt = stageEntry(order,record,stage);
    const overdueDays = stage !== 'Closed' && confirmedDate && confirmedDate < today ? Math.floor(dayNumber(today)-dayNumber(confirmedDate)) : 0;
    const inactiveDays = valid(stageEnteredAt) ? Math.max(0,Math.floor(dayNumber(today)-dayNumber(day(stageEnteredAt)))) : null;
    const monitoring = policyState !== 'ready' ? policyState : policy.stageInactivityDays === null ? 'unconfigured' : !stageEnteredAt ? 'missing-entry' : 'configured';
    const stagnant = stage !== 'Closed' && monitoring === 'configured' && inactiveDays >= policy.stageInactivityDays;
    return {deliveryTiming:dates,confirmedDate,overdueDays,inactiveDays,stageEnteredAt,stagnant,monitoring,threshold:policy?.stageInactivityDays ?? null};
  }
  function read(data, options = {}) {
    const order = data?.order || data || {}, id = order.reference || options.reference || '';
    const record = Object.hasOwn(options,'record') ? options.record : window.FurnitureFulfilment?.record(id);
    const state = record ? window.FurnitureFulfilment.state(record) : null;
    const stage = state?.stage || order.stage || (order.serviceReceipt ? 'Submitted' : 'Submission pending');
    const snapshot = order.snapshot || {}, requester = [snapshot.name || 'Requester','CMAC'].join(' · ');
    const queuedReply = !record && stage !== 'Closed' && order.information?.status === 'required' &&
      !!order.information.queuedReplyId && order.messages?.some(message => message.id === order.information.queuedReplyId);
    const required = stage !== 'Closed' && !queuedReply && (state ? state.attention : order.information?.status === 'required' || !!order.proposal && !order.clientDecision);
    const actionLabel = !required ? '' : state?.needsProposalLink ? 'Share proposal' : state?.label === 'Confirm receipt' ? 'Confirm receipt' : (record ? record.stage === 'information' : order.information?.status === 'required') ? 'Provide information' : 'Review proposal';
    const proposalVersion = order.proposal?.version;
    const heldShares = !record && actionLabel === 'Review proposal' && proposalVersion != null
      ? (order.shares || []).filter(share => share.deliveryStatus === 'held' && share.proposal?.version === proposalVersion) : [];
    const latestShare = heldShares.at(-1);
    const names = [...new Set(heldShares.filter(share => share.time === latestShare?.time)
      .map(share => person(share.recipient)).filter(Boolean))];
    const shareRecipients = names.length ? new Intl.ListFormat('en-CA').format(names) : 'your client';
    const status = state?.label || (queuedReply ? 'Reply saved on this device' : latestShare ? 'Sharing saved on this device' : stage === 'Closed' ? 'Work order closed' : order.information?.status === 'required' ? 'Waiting for information' : order.proposal && !order.clientDecision ? 'Proposal ready' : stage === 'Submitted' ? 'Awaiting initial review' : stage === 'Fulfilling' ? 'Delivery being arranged' : order.pending || 'In review');
    // The case handler and whoever owes the next action are different facts.
    const assignment = person(record?.assignment?.person) || person(record?.assignedTo);
    const nativeOwner = person(order.owner);
    // Imported fulfilment examples can carry the initial intake queue from their original snapshot.
    const intakeFallback = nativeOwner === 'FRC queue' && record?.fulfilment &&
      (record.fulfilment.readiness || record.fulfilment.deliveries?.length || record.fulfilment.closure);
    const handler = assignment || (!intakeFallback && nativeOwner) || 'Not assigned';
    const actionBy = stage === 'Closed' ? 'No action required' : queuedReply ? '' : state?.owner || (required ? requester : handler);
    const waiting = queuedReply ? '' : state?.waiting || (required ? actionBy : handler);
    const hasNext = !!(state?.owner || required || order.next || stage === 'Submitted');
    const clarification = actionLabel === 'Provide information' && (record
      ? record.thread?.findLast(entry => entry.kind === 'question')?.text
      : order.information?.text);
    const proposalLink = state?.label === 'Awaiting client decision' && record.stage === 'shared' && !state.needsProposalLink
      ? record.handoffs?.find(link => link.kind === 'proposal' && !link.response && !window.FurnitureFulfilment.linkUnavailableReason(record,link))
      : null;
    let next = state?.next || order.next || (stage === 'Submitted'
      ? 'FRC to review the request.' : 'The handling team needs to record the next action.');
    if (stage === 'Closed') {
      next = 'No action required. The historical record remains available.';
    } else if (queuedReply) {
      next = 'The furniture team has not received your reply. No further action is needed in this demo.';
    } else if (latestShare) {
      next = 'No email was sent. Share the proposal with ' + shareRecipients + ' through your usual channel.';
    } else if (proposalLink) {
      next = 'Open the link for your client in this demo browser, then wait for their decision. No email was sent.';
    } else if (status === 'Awaiting client decision') {
      const recipient = (state?.owner || 'Client').replace(/ · Clients?$/, '');
      const client = recipient === 'Client' ? 'the client' : recipient;
      next = 'The next step is for ' + client + ' to review the proposal and confirm the selection or request changes.';
    } else if (actionLabel === 'Provide information') {
      next = 'Open Messages to review the information request and reply.';
    }
    const eventList = events(order,record), last = eventList.at(-1);
    const updatedAt = last?.at || (valid(order.submitted) ? order.submitted : valid(record?.createdAt) ? record.createdAt : '');
    const updateLabels = {submitted:'Submission record',review:'Initial review',assigned:'Assignment record',proposal:'Proposal record',reply:'Message activity',message:'Message activity',question:'Information request',shared:'Sharing activity','information-requested':'Information request','review-complete':'Review record',completed:'Closure record',fulfilling:'Fulfilment record',fulfilment:'Fulfilment record'};
    return {reference:id,stage,status,owner:handler,handler,actionBy,next,waiting,attention:!!required,actionLabel,clarification:!!clarification,queuedReply,coordinated:!!record,hasNext,proposalLink:proposalLink?.token,localShare:!!latestShare,pending:queuedReply ? next : order.pending || next,updatedAt,updateSummary:last ? updateLabels[last.kind] || 'Work order activity' : '',...timing(order,record,stage,options.now || new Date())};
  }
  function forReference(id, options = {}) {
    let data = {};
    try { data = JSON.parse(localStorage.getItem(window.WORTS_PRODUCT?.key || 'worts-furniture-demo-requester-v1'))?.records?.[id] || {}; } catch (_) { /* no mutation on unreadable storage */ }
    return read(data,{...options,reference:id});
  }
  const badge = (label,type='information') => `<goa-badge type="${type}" emphasis="subtle" content="${esc(label)}"></goa-badge>`;
  function flags(s) { return (s.overdueDays ? badge('Delivery overdue · '+s.overdueDays+'d','emergency') : '') + (s.stagnant ? badge('No stage change · '+s.inactiveDays+'d','important') : ''); }
  function badges(s) {
    const stage = s.attention && s.status !== s.stage
      ? `<span class="f02-stage-label">${esc(s.stage)}</span>`
      : badge(s.stage,s.stage === 'Closed' ? 'success' : 'information');
    return `<div class="f02-status-badges" data-f02-render="badges" data-f02-ref="${esc(s.reference)}">${stage}${s.status !== s.stage ? badge(s.status) : ''}${s.attention ? badge('Action required','important') : ''}${flags(s)}</div>`;
  }
  const handlerLabel = s => s.handler === 'Not assigned' ? 'Handler not recorded' : s.handler;
  function people(s, {includeNext = true} = {}) {
    const actor = includeNext && s.hasNext && s.actionBy && s.actionBy !== 'Not assigned' ? s.actionBy : '';
    const handler = handlerLabel(s);
    const shared = actor === handler;
    return `<dl class="f02-people"><div><dt>${shared ? 'Handling the next step' : 'Handled by'}</dt><dd>${esc(handler)}</dd></div>${actor && !shared ? `<div><dt>Next action by</dt><dd>${esc(actor)}</dd></div>` : ''}</dl>`;
  }
  function updated(s, short=false, prefix=true) { return `<time class="f02-updated" data-f02-render="updated" data-f02-short="${short}" data-f02-prefix="${prefix}" data-f02-ref="${esc(s.reference)}"${s.updatedAt?` datetime="${esc(s.updatedAt)}"`:''} title="${esc(format(s.updatedAt))}">${prefix ? '<span class="update-prefix">Updated </span>' : ''}${esc(format(s.updatedAt,short))}</time>`; }
  function nextInstruction(s) {
    return String(s.next || '').replace(/^The next step is for (.+) to review the proposal/, (_, name) =>
      (name === 'the client' ? 'The client' : name) + ' will review the proposal');
  }
  function context(s) { return `${people(s)}<div class="f02-next">${s.queuedReply || !s.hasNext ? '' : '<span>Next</span> '}${esc(nextInstruction(s))}</div>`; }
  const roleName = label => String(label ?? '').replace(/\bFRC\b/g, 'Furniture Request Coordinator');
  const workOrderInstructions = {
    'Received': 'The Furniture Request Coordinator will review your request.',
    'In review': 'The Furniture Request Coordinator is checking your request and will decide the next step.',
    'Reply submitted · Awaiting FRC review': 'The Furniture Request Coordinator will review your reply in the demo.',
    'Preparing proposal': 'The Furniture Coordinator is preparing furniture options for you to review.',
    'Selection confirmed': 'The Furniture Coordinator will check purchasing and delivery arrangements.',
    'Changes requested': 'The Furniture Coordinator will review the client’s feedback and revise the proposal.',
    'Delivery being arranged': 'The Furniture Coordinator is arranging delivery with the warehouse or supplier. See Requested and delivery dates for the latest timing.',
    'Arrangements pending': 'The Furniture Coordinator is checking availability and arranging delivery.',
    'Delivery issue open': 'The Furniture Coordinator will follow up on the issue. Once it is resolved and the remaining items are accepted, confirm the resolution under Delivery issues.',
    'Receipt confirmed · Closure pending': 'The Furniture Coordinator will check the remaining records before closing the work order.'
  };
  function workOrder(s, actions = '') {
    const closed = s.stage === 'Closed';
    const local = s.queuedReply;
    let title = roleName(s.status);
    let state = s.hasNext ? 'No action needed from you right now' : 'Next step not recorded';
    let instruction = s.hasNext ? workOrderInstructions[s.status] || roleName(nextInstruction(s)) : '';

    if (closed) {
      state = 'No further action required';
      instruction = 'View the recorded closure under the Closed milestone.';
    } else if (local) {
      title = 'Reply saved on this device';
      state = 'No further action needed in this demo';
      instruction = 'The furniture team has not received your reply.';
    } else if (s.proposalLink) {
      title = 'Proposal link created';
      state = 'Client decision not recorded';
      instruction = s.next;
    } else if (s.localShare) {
      instruction = s.next;
    } else if (s.status === 'Authorisation / arrangements pending') {
      instruction = s.waiting === 'Purchasing authorisation and availability'
        ? 'The Furniture Coordinator is waiting for purchasing authorisation and will check availability before arranging delivery.'
        : 'The Furniture Coordinator is checking warehouse availability before arranging delivery.';
    } else if (s.status === 'Receipt confirmed · Closure pending' && s.waiting === 'External settlement confirmation') {
      instruction = 'The Furniture Coordinator is waiting for payment confirmation from outside PRISM Requests before closing the work order.';
    } else if (s.actionLabel === 'Provide information') {
      instruction = !s.clarification
        ? 'This work order needs information. Open Messages to check with the furniture team about what they need.'
        : s.coordinated
          ? 'Reply to the furniture team’s request. They’ll review your reply in the demo.'
          : 'Reply to the information request. Your reply will stay in this browser.';
    } else if (s.actionLabel === 'Review proposal') {
      instruction = 'Review the proposal, then share it with your client.';
    } else if (s.actionLabel === 'Confirm receipt') {
      title = 'Delivery reported';
      instruction = 'Check what arrived. Record any damaged or missing items for the Furniture Coordinator to follow up.';
    } else if (s.status === 'Reply submitted · Awaiting FRC review') {
      title = 'Reply submitted';
    }

    const nextActor = s.attention ? 'You · CMAC'
      : s.hasNext && s.actionBy !== 'Not assigned' ? roleName(s.actionBy) : '';
    const handler = roleName(handlerLabel(s));
    return `<div class="f02-overview">
      <div class="f02-status-heading"><h2>${esc(title)}</h2><span class="f02-stage">Stage: ${esc(s.stage)}</span></div>
      ${s.attention ? badge('Action required from you','important') : `<p class="f07-action-state">${esc(state)}</p>`}
      ${closed ? '' : `<dl class="f02-people"><div><dt>Handled by</dt><dd${!local && nextActor === handler ? ' class="f02-next-actor"' : ''}>${esc(handler)}</dd></div>
        ${local || !nextActor || nextActor === handler ? '' : `<div><dt>${s.proposalLink ? 'Intended recipient' : 'Next action by'}</dt><dd class="f02-next-actor">${esc(nextActor)}</dd></div>`}</dl>`}
      ${!instruction && !actions ? '' : `<div class="process-now-next"><section class="cmac-next" aria-label="Next step">
        ${instruction ? `<p class="action-instruction">${esc(instruction)}</p>` : ''}
        ${actions}
      </section></div>`}
    </div>`;
  }
  function detail(s) {
    return `<div class="f02-detail" data-f02-render="detail" data-f02-ref="${esc(s.reference)}">
      <div class="f02-last-update"><span>Last updated</span>${updated(s,false,false)}${s.updateSummary && s.updateSummary !== 'Work order activity' ? `<span>${esc(s.updateSummary)}</span>` : ''}</div>

    </div>`;
  }
  function alerts(s) {
    const overdueDate = s.confirmedDate && new Date(s.confirmedDate + 'T12:00:00Z').toLocaleDateString('en-CA',{dateStyle:'medium',timeZone:'UTC'});
    return `<div class="process-alerts" data-f02-render="alerts" data-f02-ref="${esc(s.reference)}">
      ${s.overdueDays ? `<goa-callout type="emergency" heading="Confirmed delivery overdue" arialive="off" maxwidth="100%"><p>Due ${esc(overdueDate)} · ${s.overdueDays} ${s.overdueDays === 1 ? 'day' : 'days'} overdue.</p></goa-callout>` : ''}
      ${s.stagnant ? `<goa-callout type="important" heading="No stage change for ${s.inactiveDays} days" arialive="off" maxwidth="100%"><p>The ${esc(s.stage)} stage was entered on ${esc(format(s.stageEnteredAt,true))}. Follow up with ${esc(s.handler)}.</p></goa-callout>` : ''}
    </div>`;
  }
  function refresh() {
    // Update only F-02's read-only regions; leave composers, uploads and Checklist intact.
    for (const node of document.querySelectorAll('[data-f02-render]')) {
      if (!node.isConnected || node.parentElement?.closest('[data-f02-render]')) continue;
      const s = forReference(node.dataset.f02Ref), renderer = node.dataset.f02Render;
      node.outerHTML = renderer === 'detail' ? detail(s) : renderer === 'alerts' ? alerts(s) : renderer === 'badges' ? badges(s) : updated(s,node.dataset.f02Short === 'true',node.dataset.f02Prefix !== 'false');
    }
  }
  window.addEventListener('storage', event => {
    if (event.key !== window.WORTS_PRODUCT?.key && event.key !== window.FurnitureDemo?.key) return;
    const fields = document.querySelectorAll('[data-confirmed-ref]');
    let changed = false;
    for (const field of fields) {
      const status = forReference(field.dataset.confirmedRef);
      const label = window.WORTS_TIMING.confirmedLabel(status.deliveryTiming);
      if (field.textContent === label) continue;
      field.textContent = label;
      changed = true;
    }
    if (changed) refresh();
  });
  window.addEventListener('worts:status-policy',refresh);
  window.addEventListener('worts:timing-policy',refresh);
  const ready = fetch(new URL('status-policy.json',document.currentScript.src),{cache:'no-cache'}).then(r=>{if(!r.ok)throw new Error('Status policy unavailable');return r.json();}).then(configure).catch(()=>{policyState='error';window.dispatchEvent(new Event('worts:status-policy'));return null;});
  window.WORTS_REQUEST_STATUS = Object.freeze({read,forReference,badges,flags,people,updated,context,workOrder,detail,alerts,deliveryTiming,format,configure,ready,policy:()=>policy?structuredClone(policy):null});
})();
