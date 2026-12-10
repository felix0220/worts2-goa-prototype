/* F-01: requested dates and read-only delivery timing; no record migration or promises. */
(() => {
  'use strict';
  const scriptURL = document.currentScript?.src || location.href;
  const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const copy = x => JSON.parse(JSON.stringify(x));
  const keys = ['date','dateRecycled','dateNew'];
  const labels = {date:'Date required on site',dateRecycled:'Recycled furniture — date required on site',dateNew:'New furniture — date required on site'};
  let config = null, state = 'loading';
  const validDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v+'T12:00:00Z')) && new Date(v+'T12:00:00Z').toISOString().slice(0,10) === v;
  const addDays = (v,n) => {const d=new Date(v+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
  function validate(p) {
    if(p?.schemaVersion!==1 || !p.leadTimes || !p.closureCalendar || !['provisional','confirmed'].includes(p.status))throw new Error('Invalid timing policy.');
    new Intl.DateTimeFormat('en-CA',{timeZone:p.timeZone}).format(new Date());
    if(p.calculation!=='calendar-weeks-then-next-open-day')throw new Error('Unsupported planning calculation.');
    for(const rule of Object.values(p.leadTimes))if(!Number.isInteger(rule.weeks)||rule.weeks<0||rule.weeks>520)throw new Error('Invalid lead time.');
    const c=p.closureCalendar;
    if(!['unconfigured','configured'].includes(c.status)||!Array.isArray(c.periods)||!Array.isArray(c.nonWorkingWeekdays))throw new Error('Invalid closure calendar.');
    if(c.nonWorkingWeekdays.some(d=>!Number.isInteger(d)||d<0||d>6)||new Set(c.nonWorkingWeekdays).size===7)throw new Error('No open weekday in calendar.');
    for(const r of c.periods)if(!validDate(r.start)||!validDate(r.end)||r.start>r.end||!r.label)throw new Error('Invalid closure period.');
    return copy(p);
  }
  function configure(policy) {config=validate(policy);state='ready';window.dispatchEvent(new Event('worts:timing-policy'));return copy(config);}
  function today() {
    const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:config?.timeZone||'UTC',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
    return parts.year+'-'+parts.month+'-'+parts.day;
  }
  function bothSources(d) {
    const lines=d.inventorySelections||d.furnitureLines||d.items||[];
    const types=new Set(lines.map(l=>l.snapshot?.type||l.type));
    return types.has('Recycled')&&types.has('New');
  }
  const supportsSplit = d => d.subtype==='Combination'||bothSources(d);
  function separate(d) {
    if(!supportsSplit(d))return false;
    if(d.timingMode)return d.timingMode==='separate';
    if(d.requiredDates?.recycled!==undefined||d.requiredDates?.new!==undefined||d.dateRecycled!==undefined||d.dateNew!==undefined)return true;
    return bothSources(d) || !String(d.date||d.needed||'').trim();
  }
  function value(d,key) {
    if(key==='date')return String(d.date ?? d.needed ?? '');
    if(Object.hasOwn(d,key))return String(d[key]||'');
    const source=key==='dateRecycled'?'recycled':'new';
    if(Object.hasOwn(d.requiredDates||{},source))return String(d.requiredDates[source]||'');
    return String(d.sharedRequiredDate ?? d.date ?? d.needed ?? '');
  }
  function syncLegacyDate(d) {
    const values=['dateRecycled','dateNew'].map(k=>value(d,k));
    d.date=values.every(validDate)?values.sort()[0]:'';
  }
  function setMode(d,mode) {
    if(!['shared','separate'].includes(mode))return;
    if(mode==='separate'){
      if(d.sharedRequiredDate===undefined)d.sharedRequiredDate=d.date||'';
      for(const k of ['dateRecycled','dateNew'])if(d[k]===undefined)d[k]=value(d,k);
      d.timingMode=mode;syncLegacyDate(d);
    }else{d.timingMode=mode;d.date=d.sharedRequiredDate ?? d.date ?? '';}
  }
  function setDate(d,key,next,source='manual') {
    if(!keys.includes(key))return;
    if(key==='date'){d.date=next;d.sharedRequiredDate=next;d.dateSource=source;return;}
    if(d.sharedRequiredDate===undefined)d.sharedRequiredDate=d.date||'';
    const other=key==='dateRecycled'?'dateNew':'dateRecycled';
    if(d[other]===undefined)d[other]=value(d,other);
    d[key]=next;d[key+'Source']=source;d.timingMode='separate';syncLegacyDate(d);d.dateSource='source-dates';
  }
  function active(d) {return separate(d)?['dateRecycled','dateNew']:['date'];}
  function sourceFor(d,key) {return key==='dateRecycled'?'Recycle':key==='dateNew'?'Purchase New':d.subtype;}
  function plan(d,key='date',base=today()) {
    if(state!=='ready'||!validDate(base))return null;
    const type=sourceFor(d,key),rule=config.leadTimes[type];if(!rule)return null;
    const rawDate=addDays(base,rule.weeks*7),calendar=config.closureCalendar;
    let date=rawDate,shifted=0;const reasons=new Set();
    if(calendar.status==='configured'){
      while(shifted<3660){
        const period=calendar.periods.find(p=>date>=p.start&&date<=p.end);
        const off=calendar.nonWorkingWeekdays.includes(new Date(date+'T12:00:00Z').getUTCDay());
        if(!period&&!off)break;
        reasons.add(period?.label||'Configured non-working day');date=addDays(date,1);shifted++;
      }
      if(shifted===3660)return null;
    }
    return {type,weeks:rule.weeks,base,date,rawDate,shiftedDays:shifted,reasons:[...reasons],status:config.status,calendarStatus:calendar.status,source:config.source,revision:config.revision};
  }
  function planning(data) {const d=data.draft||data;return separate(d)?null:plan(d);}
  function errors(d) {return separate(d)?active(d).filter(k=>!validDate(value(d,k))).map(k=>[k,'Enter a valid '+(k==='dateRecycled'?'recycled-furniture':'new-furniture')+' date required on site.']):[];}
  function requiredRows(d) {return active(d).map(k=>[labels[k],value(d,k)||'Not provided']);}
  function toFacts(d) {
    if(!d || !('date' in d||'dateRecycled' in d||'dateNew' in d||'timingMode' in d))return {};
    return separate(d)?{timingMode:'separate',requiredDates:{recycled:value(d,'dateRecycled'),new:value(d,'dateNew')}}:{timingMode:'shared'};
  }
  function confirmedDelivery(timing) {
    const confirmation = timing?.confirmed;
    const by = confirmation?.by;
    const name = typeof by === 'string' ? by.trim() : String(by?.name || by?.person || '').trim();
    if (confirmation?.status !== 'confirmed' || !validDate(confirmation.date) || !name || !String(confirmation.source || '').trim()) return null;
    return {date: confirmation.date, by: name, source: confirmation.source};
  }
  function confirmedLabel(timing) {
    const booking = confirmedDelivery(timing);
    return booking ? [booking.date, booking.by, booking.source].join(' · ') : 'Not confirmed';
  }
  function recordedEstimate(timing) {
    const estimate = timing?.estimated;
    return validDate(estimate?.date) ? [estimate.date, estimate.source].filter(Boolean).join(' · ') : '';
  }
  function proposalEstimates(proposal) {
    const estimates = new Map();
    for (const line of proposal?.lines || proposal?.items || []) {
      const source = line.type === 'Recycled' ? 'Recycled furniture' : 'New furniture';
      if (!estimates.has(source)) estimates.set(source, new Set());
      if (line.timing && !/^(to be confirmed|not confirmed)$/i.test(line.timing)) estimates.get(source).add(line.timing);
    }
    return estimates;
  }
  function proposalSummary(request, proposal, timing) {
    const split = separate(request);
    const groups = [...proposalEstimates(proposal)];
    const sharedDate = !split ? value(request, 'date') : '';
    const estimate = recordedEstimate(timing);
    const rows = groups.map(([source, estimates]) => {
      const dateKey = source === 'Recycled furniture' ? 'dateRecycled' : 'dateNew';
      const required = split ? value(request, dateKey) : sharedDate;
      return `<div><dt>${source}</dt><dd>${split ? `Required on site: ${esc(required || 'Not provided')}<br>` : ''}Estimated delivery: ${esc([...estimates].join(' / ') || 'No estimate recorded')}</dd></div>`;
    });
    return `<section class="f01-timing-summary" aria-label="Proposal delivery timing"><h3>Delivery timing</h3><dl class="f01-date-facts">
      ${split ? '' : `<div><dt>Required on site${groups.length > 1 ? ' · all items' : ''}</dt><dd>${esc(sharedDate || 'Not provided')}</dd></div>`}
      ${rows.join('')}
      ${estimate ? `<div><dt>Work order delivery estimate</dt><dd>${esc(estimate)}</dd></div>` : ''}
      <div><dt>Confirmed delivery · work order</dt><dd>${esc(confirmedLabel(timing))}</dd></div>
      </dl><p class="f01-timing-note">Estimates can change. A range in weeks is shown as recorded in the proposal.</p></section>`;
  }
  function deliveryRows(context={}) {
    const timing=context.deliveryTiming||context.fulfilment?.deliveryTiming||{};
    const estimates = [...proposalEstimates(context.proposal)].filter(([, values]) => values.size);
    const estimate = recordedEstimate(timing) || (estimates.length
      ? estimates.map(([name, values]) => name + ': ' + [...values].join(' / ')).join('; ')
      : 'No estimate recorded');
    return [['Estimated delivery timing',estimate],['Confirmed delivery date',confirmedLabel(timing)]];
  }
  function summary(d,context={},includeRequired=true) {
    const rows=[...(includeRequired?requiredRows(d):[]),...deliveryRows(context)];
    return `<section class="f01-timing-summary" aria-label="Requested and delivery dates"><h3>${includeRequired?'Requested and delivery dates':'Delivery timing'}</h3><dl class="f01-date-facts">${rows.map(([label,val])=>`<div><dt>${esc(label)}</dt><dd${label === 'Confirmed delivery date' && context.reference ? ' data-confirmed-ref="' + esc(context.reference) + '"' : ''}>${esc(val)}</dd></div>`).join('')}</dl><p class="f01-timing-note">Required dates describe your need. Estimates can change. Delivery is confirmed separately by the furniture team.</p></section>`;
  }
  const ready=fetch(new URL('timing-policy.json',scriptURL),{cache:'no-cache'}).then(r=>{if(!r.ok)throw new Error('Timing policy unavailable');return r.json();}).then(configure).catch(()=>{state='error';window.dispatchEvent(new Event('worts:timing-policy'));return null;});
  window.WORTS_TIMING=Object.freeze({ready,configure,policy:()=>config?copy(config):null,status:()=>state,keys,labels,validDate,supportsSplit,separate,value,setMode,setDate,active,plan,planning,errors,requiredRows,toFacts,confirmedDelivery,confirmedLabel,deliveryRows,summary,proposalSummary});
})();
