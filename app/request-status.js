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
    const status = state?.label || (queuedReply ? 'Reply saved · Awaiting delivery' : stage === 'Closed' ? 'Work order closed' : order.information?.status === 'required' ? 'Waiting for information' : order.proposal && !order.clientDecision ? 'Proposal ready' : stage === 'Submitted' ? 'Awaiting initial review' : stage === 'Fulfilling' ? 'Delivery being arranged' : order.pending || 'In review');
    // The case handler and whoever owes the next action are different facts.
    const handler = person(record?.assignment?.person) || person(record?.assignedTo) || person(order.owner) || 'Not assigned';
    const actionBy = stage === 'Closed' ? 'No action required' : queuedReply ? 'Messaging service' : state?.owner || (required ? requester : handler);
    const next = stage === 'Closed' ? 'No action required. The historical record remains available.' : queuedReply ? 'Your reply is saved on this device. The furniture team has not received it. No further action is needed in this demo.' : state?.next || order.information?.text || order.next || (stage === 'Submitted' ? 'FRC to review the request.' : 'The handling team needs to record the next action.');
    const waiting = queuedReply ? actionBy : state?.waiting || (required ? actionBy : handler);
    const eventList = events(order,record), last = eventList.at(-1);
    const updatedAt = last?.at || (valid(order.submitted) ? order.submitted : valid(record?.createdAt) ? record.createdAt : '');
    const updateLabels = {submitted:'Submission record',review:'Initial review',assigned:'Assignment record',proposal:'Proposal record',reply:'Message activity',message:'Message activity',question:'Information request',shared:'Sharing activity','information-requested':'Information request','review-complete':'Review record',completed:'Closure record',fulfilling:'Fulfilment record',fulfilment:'Fulfilment record'};
    return {reference:id,stage,status,owner:handler,handler,actionBy,next,waiting,attention:!!required,actionLabel,pending:queuedReply ? next : order.pending || next,updatedAt,updateSummary:last ? updateLabels[last.kind] || 'Work order activity' : '',...timing(order,record,stage,options.now || new Date())};
  }
  function forReference(id, options = {}) {
    let data = {};
    try { data = JSON.parse(localStorage.getItem(window.WORTS_PRODUCT?.key || 'worts-furniture-demo-requester-v1'))?.records?.[id] || {}; } catch (_) { /* no mutation on unreadable storage */ }
    return read(data,{...options,reference:id});
  }
  const badge = (label,type='information') => `<goa-badge type="${type}" emphasis="subtle" content="${esc(label)}"></goa-badge>`;
  function flags(s) { return (s.overdueDays ? badge('Delivery overdue · '+s.overdueDays+'d','emergency') : '') + (s.stagnant ? badge('No stage change · '+s.inactiveDays+'d','important') : ''); }
  function badges(s) { return `<div class="f02-status-badges" data-f02-render="badges" data-f02-ref="${esc(s.reference)}">${badge(s.stage,s.stage==='Closed'?'success':'information')}${s.status!==s.stage?badge(s.status):''}${s.attention?badge('Action required','important'):''}${flags(s)}</div>`; }
  function people(s, {includeNext = true} = {}) { return `<dl class="f02-people"><div><dt>Handled by</dt><dd>${esc(s.handler)}</dd></div>${includeNext ? `<div><dt>Next action by</dt><dd>${esc(s.actionBy)}</dd></div>` : ''}</dl>`; }
  function updated(s, short=false, prefix=true) { return `<time class="f02-updated" data-f02-render="updated" data-f02-short="${short}" data-f02-ref="${esc(s.reference)}"${s.updatedAt?` datetime="${esc(s.updatedAt)}"`:''} title="${esc(format(s.updatedAt))}">${prefix ? '<span class="update-prefix">Updated </span>' : ''}${esc(format(s.updatedAt,short))}</time>`; }
  function context(s) { return `${people(s)}<p class="f02-next"><span>Next:</span> ${esc(s.next)}</p>`; }
  function overview(s) {
    return `<div class="f02-overview">
      <div class="f02-status-heading"><h2>${esc(s.status)}</h2></div>
      <span class="f02-stage">Stage: ${esc(s.stage)}</span>${people(s,{includeNext:false})}
      ${s.attention && s.updatedAt ? updated(s, true) : ''}
    </div>`;
  }
  function nextAction(s, actions = '') {
    const waiting = s.waiting !== s.actionBy && s.waiting !== s.handler ? s.waiting : '';
    const actor = s.stage === 'Closed' ? '' : `<strong class="f02-next-actor">${esc(s.actionBy)}</strong>`;
    return `<section class="cmac-next" aria-label="Next action">
      <div class="action-owner">
        <span class="f02-next-label">${actor ? 'Next action by' : 'Next action'}</span>
        ${actor}${s.attention ? badge('Action required','important') : ''}
      </div>
      <p class="action-instruction">${esc(s.next)}</p>
      ${waiting ? `<p class="f02-waiting">Waiting on ${esc(waiting)}</p>` : ''}${actions}
    </section>`;
  }
  function detail(s) {
    const note = s.stage==='Closed' ? 'Closed work orders are excluded from overdue and inactivity alerts.' : s.monitoring==='loading' ? 'Loading stage inactivity policy…' : s.monitoring==='error' ? 'Stage inactivity policy unavailable. Delivery-date monitoring remains available.' : s.monitoring==='unconfigured' ? 'Stage inactivity monitoring is not configured. The threshold awaits GOA confirmation.' : s.monitoring==='missing-entry' ? 'Stage inactivity cannot be evaluated: no dated stage-entry evidence is recorded.' : 'Stage inactivity threshold: '+s.threshold+' calendar days. Messages do not reset the stage-entry date.';
    return `<div class="f02-detail" data-f02-render="detail" data-f02-ref="${esc(s.reference)}">
      <div class="f02-last-update"><span>Last updated</span>${updated(s,false,false)}${s.updateSummary && s.updateSummary !== 'Work order activity' ? `<span>${esc(s.updateSummary)}</span>` : ''}</div>
      <goa-details heading="Timing monitoring" mt="xs" mb="none"><p>${esc(note)}</p>${s.stage !== 'Closed' && !s.confirmedDate ? '<p>Only confirmed delivery dates can be overdue. Required dates and estimates are shown in Request Summary.</p>' : ''}</goa-details>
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
      node.outerHTML = renderer === 'detail' ? detail(s) : renderer === 'alerts' ? alerts(s) : renderer === 'badges' ? badges(s) : updated(s,node.dataset.f02Short === 'true');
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
  window.WORTS_REQUEST_STATUS = Object.freeze({read,forReference,badges,flags,people,updated,context,overview,nextAction,detail,alerts,deliveryTiming,format,configure,ready,policy:()=>policy?structuredClone(policy):null});
})();
