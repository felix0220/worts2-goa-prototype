(() => {
'use strict';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// The installed GOA badge keeps its label on one line. Measure the actual
// control (including icon, font changes and zoom) against the available cell.
// Use wrapping text if it would cover the next column. Never edit its shadow DOM.
customElements.define('worts-queue-label',class extends HTMLElement {
  connectedCallback() {
    queueMicrotask(()=>{
      if (!this.isConnected || this.observer) return;
      const badge = this.querySelector('goa-badge');
      this.observer = new ResizeObserver(()=>{
        this.toggleAttribute('data-wrap', badge.getBoundingClientRect().width > this.clientWidth + 1);
      });
      this.observer.observe(this);
      this.observer.observe(badge);
    });
  }
  disconnectedCallback() {
    this.observer?.disconnect();
    this.observer = null;
  }
});
const zone='America/Edmonton';
const day=value=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
const short=value=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,month:'short',day:'numeric'}).format(new Date(value));
const icon=(type,size='medium',fill='var(--goa-color-text-secondary)')=>`<goa-icon type="${type.replace(/-outline$/,'')}" size="${size}" fillcolor="${fill}" ariahidden="true"></goa-icon>`;
const text=(value,as='p',size='body-s',color='primary')=>`<goa-text as="${as}" size="${size}" color="${color}" mt="none" mb="none">${esc(value)}</goa-text>`;
let period='month',scope='active',view=null;
const bound=new WeakSet();
function reportingRange(period,now){
 const today=day(now),date=new Date(today+'T12:00:00Z');
 if(period==='week')date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);else date.setUTCDate(1);
 const start=date.toISOString().slice(0,10),end=new Date(date);
 if(period==='week')end.setUTCDate(end.getUTCDate()+7);else end.setUTCMonth(end.getUTCMonth()+1);
 const year=today.slice(0,4),startLabel=short(start+'T18:00:00Z')+(start.slice(0,4)!==year?', '+start.slice(0,4):'');
 return {period,start,end:end.toISOString().slice(0,10),today,asOf:now.getTime(),label:period==='week'?'This week':'This month',dates:startLabel+'–'+short(today+'T18:00:00Z')+', '+year};
}
// Keep multi-word searches flexible, but treat a numbered location as one
// term. "Floor 3" must not match a Floor 7 order with 3 in its reference.
function matches(fields,query) {
  const normalize=value=>value.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
  const text=normalize(fields);
  const terms=normalize(query).match(/\b(?:floor|room|level|suite) \d+[a-z]?\b|\S+/g) || [];
  return terms.every(term=>term.includes(' ') ? new RegExp('\\b'+term+'\\b').test(text) : text.includes(term));
}
function model(records,meta,{period='month',now=new Date(),describe}={}){
 const orders=Object.entries(records).filter(([,d])=>d.order).map(([id,d])=>({id,d,...(describe?.(id,d) || {shortTitle:WORTS_REQUEST_CARD.cardTitle(d.order.snapshot),location:[d.order.snapshot.building,d.order.snapshot.city,d.order.snapshot.floor].filter(Boolean).join(' · ')}),m:meta(d)}));
 const drafts=Object.entries(records).filter(([,d])=>!d.order).map(([id,d])=>({id,d}));
 const events=orders.flatMap(row=>row.d.order.events.filter(e=>Number.isFinite(Date.parse(e.time))).map((e,index)=>{
  const action=row.action;
  const current=action && e.kind===action.event.kind && e.time===action.event.time && e.text===action.event.text;
  return {...e,id:row.id,index,title:row.shortTitle,location:row.location,action:current ? action : null};
 })).sort((a,b)=>Date.parse(b.time)-Date.parse(a.time));
 const last=events[0]?.time||new Date().toISOString(),end=day(last),endDate=new Date(end+'T12:00:00Z');
 const series=Array.from({length:7},(_,i)=>{const dt=new Date(endDate);dt.setUTCDate(dt.getUTCDate()-6+i);return {key:dt.toISOString().slice(0,10),date:dt.toLocaleDateString('en-CA',{weekday:'short',timeZone:'UTC'}),newCases:0,completed:0,updated:0};});
 for(const event of events){const bucket=series.find(row=>row.key===day(event.time));if(bucket)bucket[event.kind==='submitted'?'newCases':event.kind==='completed'?'completed':'updated']++;}
 const active=orders.filter(row=>row.m.stage!=='Closed'),attention=active.filter(row=>row.m.attention),closed=orders.filter(row=>row.m.stage==='Closed');
 const queue=[...orders].sort((a,b)=>Number(b.m.attention)-Number(a.m.attention)||Date.parse(b.m.updatedAt)-Date.parse(a.m.updatedAt));
 const reporting=reportingRange(period,now),closedInPeriod=closed.filter(({d})=>{const time=d.order.events.findLast(e=>e.kind==='completed')?.time;if(!Number.isFinite(Date.parse(time)))return false;const key=day(time);return key>=reporting.start&&key<reporting.end&&Date.parse(time)<=reporting.asOf;});
 return {orders,drafts,events,series,active,attention,closed,closedInPeriod,reporting,queue,start:series[0].key,end,hasEvents:events.length>0};
}

// The two segments partition active work. Drafts and completions use different
// denominators and must never be included in the same total.
function countButton(key, label, count, current, attrs='') {
 return `<button type="button" class="queue-scope" aria-pressed="${current===key}" ${attrs}>
    ${esc(label)} <span>${count}</span></button>`;
}
function verb(s) {
 if (!s.attention) return '';
 if (s.localShare) return 'View outbox';
 return ({'Provide information':'Reply','Review proposal':'Review','Share proposal':'Share',
   'Confirm receipt':'Check delivery'})[s.actionLabel] || 'Open';
}
const unread = value => value ? '<span class="unread-dot" role="img" aria-label="Unread update"></span>' : '';
const assignee = s => s.handler==='Not assigned' ? 'Handler not recorded' : s.handler.replace(/ · (Furniture Coordinator|FRC|FC)$/, '');
const time = value => {
 if (!Number.isFinite(Date.parse(value))) return '<span class="queue-date">Not recorded</span>';
 const exact=WORTS_REQUEST_STATUS.format(value);
 const label=day(value).slice(0,4)===day(new Date()).slice(0,4) ? short(value) : WORTS_REQUEST_STATUS.format(value,true);
 return `<goa-tooltip class="queue-date" content="${esc(exact)}"><time datetime="${esc(value)}" aria-label="${esc(exact)}">${esc(label)}</time></goa-tooltip>`;
};
function actionLink(row) {
 const label=verb(row.m);
 return label ? `<goa-button class="queue-action" size="compact" type="secondary" data-queue-href="${esc(row.action?.href||row.href)}" arialabel="${label} · ${esc(row.reference)}">${label}</goa-button>` : '';
}
function createButton() {
 return '<goa-button type="primary" leadingicon="add" data-action="create" arialabel="Create Work Order">Create<span class="queue-create-detail"> Work Order</span></goa-button>';
}
// Use the actual question or policy-backed next action. Do not infer
// requirements from the sample reference, a title, or a staff member's name.
function taskReason(s) {
 if(s.queuedReply||s.localShare)return s.next;
 if(s.questionText)return s.questionText;
 if(s.actionLabel==='Review proposal')return 'Check the items and costs before sharing.';
 if(s.needsProposalLink)return 'Create a response link or record the client’s decision.';
 if(s.actionLabel==='Confirm receipt')return 'Check quantities and report any damage.';
 return '';
}
function queueCard(row) {
 const s=row.m;
 const title=`<span class="request-card__description">${esc(row.shortTitle)}</span>`;
 const id=`<goa-link size="small"><a href="${esc(row.href)}">${unread(row.unread)}<span class="request-card__reference">${esc(row.reference)}</span></a></goa-link>`;
 const owner=assignee(s);
 const action=s.attention&&!row.staff;
 return `<article class="queue-line ${action?'queue-task':'queue-other'}" data-card-kind="order" data-dashboard-record="${esc(row.reference)}" data-card-reference="${esc(row.reference)}">
  ${action?`<div class="queue-symbol">${icon(s.actionLabel==='Provide information'?'chatbubble-ellipses':s.actionLabel==='Confirm receipt'?'cube':'document-text','small','var(--goa-color-interactive-default)')}</div>`:''}
  <div class="queue-intro"><div class="queue-id">${id}${time(s.updatedAt)}</div>${title}
    ${action&&taskReason(s)?`<span class="queue-reason">${esc(taskReason(s))}</span>`:''}
    ${row.location?`<span class="request-card__location" ${action?'hidden':''}>${esc(row.location)}</span>`:''}
  </div>
  <span class="queue-owner" title="${esc(s.handler)}"><span class="sr-only">Assigned to </span>${esc(owner)}</span>
  ${WORTS_REQUEST_STATUS.compactStage(s,row.staff)}
  ${row.staff?'':actionLink(row)}
 </article>`;
}
function queue(m) {
 const active=m.queue.filter(r=>r.m.stage!=='Closed');
 const mine=active.filter(r=>r.m.attention), others=active.filter(r=>!r.m.attention);
 const title={active:'Active requests',attention:'Needs you',others:'With others',closed:'Closed '+m.reporting.label.toLowerCase()}[scope];
 const showMine=scope==='active'||scope==='attention',showOthers=scope==='active'||scope==='others';
 const body=scope==='closed'?`<p class="queue-note">${esc(m.reporting.dates)}</p>${m.closedInPeriod.map(queueCard).join('')||'<p>No closures in this period.</p>'}
   <goa-button type="text" size="compact" data-action="dashboard-filter:closed">All closed requests</goa-button>`:
    (showMine && mine.length ? mine.map(queueCard).join('') : '')+
    (showOthers && others.length ? (scope==='active'&&mine.length ? '<h3>With others</h3>' : '')+others.map(queueCard).join('') : '');
 return {title,body:body||`<p class="queue-note">${scope==='attention'?'You’re all caught up.':scope==='others'?'No requests with others.':'No active requests.'}</p>`};
}
function filters(m) {
 const rows=[['active','All',m.active.length],['attention','Needs you',m.attention.length],['others','With others',m.active.length-m.attention.length]];
 return `<div class="queue-scopes" role="group" aria-label="Active requests">${rows.map(([key,label,count])=>countButton(key,label,count,scope,
   `data-dashboard-jump="${key}" aria-controls="dashboard-queue" aria-label="${label}: ${count}"`)).join('')}</div>`;
}
function orders(m) {
 const {title,body}=queue(m);
 const share=m.active.length ? (m.attention.length/m.active.length)*100 : 0;
 const chart=`<span class="queue-ring" style="--urgent:${share}%" role="img" aria-label="${m.attention.length} of ${m.active.length} active requests need you" ${m.active.length?'':'hidden'}></span>`;
 return `<section id="dashboard-orders" aria-labelledby="dashboard-orders-heading">
    <div class="queue-head"><div>${chart}<h2 id="dashboard-orders-heading" tabindex="-1">${esc(title)}</h2></div>
    <goa-button type="text" size="compact" trailingicon="arrow-forward" data-action="dashboard-filter:${scope==='active'?'all':scope}">My Requests</goa-button></div>
    ${filters(m)}
    <div class="dashboard-queue" id="dashboard-queue">${body}</div>
 </section>`;
}
function draftRow({id,d,match}) {
 const s=d.draft,title=WORTS_REQUEST_CARD.cardTitle(s);
 const location=match?.location || [s.city,s.floor?.split(',')[0]||s.building].filter(Boolean).join(' · ');
 return `<a data-card-kind="draft" class="queue-draft" data-card-reference="${esc(id)}" href="#/draft/${encodeURIComponent(id)}/${s.step||1}" aria-label="Resume draft: ${esc(s.title||id)}${match?' · '+esc(id):''}">
   <span>${match?`<span class="queue-note">Draft · ${esc(id)}</span>`:''}<strong class="request-card__name">${esc(title)}</strong><span class="queue-note">${esc(location)}${location?' · ':''}${d.saved?'Saved '+esc(short(d.saved)):'Working draft'}</span></span>
   ${icon('chevron-forward','small')}</a>`;
}
function trend(m) {
 if(!m.hasEvents) return '<p class="queue-note">No activity recorded.</p>';
 const totals=m.series.map(r=>r.newCases+r.completed+r.updated),max=Math.max(...totals,1);
 return `<div class="queue-week" role="group" aria-label="View updates by day">${m.series.map((r,i)=>{
   const date=r.key+'T18:00:00Z',count=totals[i],label=short(date)+', '+r.key.slice(0,4);
   return `<button type="button" data-queue-day="${r.key}" aria-label="${esc(label)}, ${count} ${count===1?'update':'updates'}">
     <span>${count||''}</span><i style="--count:${count/max}" aria-hidden="true"></i>${Number(r.key.slice(-2))}</button>`;
 }).join('')}</div><span class="queue-note">${short(m.start+'T18:00:00Z')}–${short(m.end+'T18:00:00Z')}, ${m.end.slice(0,4)}</span>`;
}
function render(records,{meta,describe}) {
 view={records,meta,describe};
 const m=current(),drafts=m.drafts.sort((a,b)=>Date.parse(b.d.saved)-Date.parse(a.d.saved));
 return `<div class="dashboard-page queue-page">
  <header class="dashboard-greeting"><div class="dashboard-greeting__content">${text('Dashboard','h1','heading-l')}</div>
   <div class="dashboard-greeting__actions">${createButton()}</div></header>
  <div id="feedback" class="notice" role="status"></div>
  <div class="queue-workspace">${orders(m)}
   <aside>
    <section id="dashboard-drafts" aria-labelledby="dashboard-drafts-heading">
     <div class="queue-head"><h2 id="dashboard-drafts-heading" tabindex="-1">Drafts</h2>
      <goa-button size="compact" type="text" data-action="dashboard-filter:drafts" arialabel="View all ${drafts.length} drafts">View all (${drafts.length})</goa-button></div>
     ${drafts.slice(0,3).map(draftRow).join('')||'<p class="queue-note">No saved drafts.</p>'}
    </section>
    <section><div class="queue-head"><h2>Activity</h2><goa-button type="text" size="compact" data-workspace-action="notifications">View updates</goa-button></div>
     ${trend(m)}</section>
    <div class="queue-closed">
     <button type="button" data-dashboard-jump="closed" aria-label="Closed: ${m.closedInPeriod.length}. ${m.reporting.label}" aria-controls="dashboard-queue" aria-pressed="${scope==='closed'}">
      <strong>${m.closedInPeriod.length}</strong> Closed</button>
     <div><goa-dropdown name="dashboardClosedPeriod" value="${period}" width="100%" size="compact" arialabel="Closed period"><goa-dropdown-item value="month" label="This month"></goa-dropdown-item><goa-dropdown-item value="week" label="This week"></goa-dropdown-item></goa-dropdown></div>
    </div>
   </aside>
  </div>
 </div>`;
}
function current(){return model(view.records,view.meta,{period,describe:view.describe});}
function refresh(root,focus) {
 const m=current(),panel=root.querySelector('#dashboard-orders'),updated=queue(m);
 const heading=panel.querySelector('#dashboard-orders-heading');
 heading.textContent=updated.title;
 panel.querySelector('.queue-head goa-button').dataset.action='dashboard-filter:'+(scope==='active'?'all':scope);
 panel.querySelector('.dashboard-queue').innerHTML=updated.body;
 for (const el of root.querySelectorAll('[data-dashboard-jump]')) el.setAttribute('aria-pressed',String(el.dataset.dashboardJump===scope));
 const closed=root.querySelector('[data-dashboard-jump="closed"]');
 closed.setAttribute('aria-label',`Closed: ${m.closedInPeriod.length}. ${m.reporting.label}`);
 closed.querySelector('strong').textContent=m.closedInPeriod.length;
 if (focus) {
   WORTS_UI.focusHeading(heading);
   heading.scrollIntoView({block:'nearest',behavior:'instant'});
 }
 const live=document.querySelector('#announcer');
 if(live)live.textContent=`${updated.title}. ${panel.querySelectorAll('.queue-line').length} requests.`;
}
function afterRender(root){
 if(!root){view=null;return;}
 const page=root.querySelector('.queue-page');
 if(!page||bound.has(page))return;
 bound.add(page);
 page.addEventListener('click',event=>{
   const jump=event.target.closest('[data-dashboard-jump]');
   if(!jump)return;
   scope=jump.dataset.dashboardJump;
   refresh(page,!event.detail||scope==='closed');
 });
 page.querySelector('[name="dashboardClosedPeriod"]').addEventListener('_change',event=>{
   event.stopPropagation();
   if (!['month','week'].includes(event.detail.value)) return;
   period=event.detail.value;
   refresh(page,false);
 });
}

function activity(m,date) {
 const groups=new Map();
 for(const event of m.events) {
   const key=day(event.time);
   if (date && date!==key) continue;
   if(!groups.has(key))groups.set(key,new Map());
   const group=groups.get(key);
   if(!group.has(event.id))group.set(event.id,[]);
   group.get(event.id).push(event);
 }
 const timeline=[...groups].map(([key,orders])=>{
   const heading=WORTS_REQUEST_STATUS.format(key+'T18:00:00Z',true);
   return `<section><h3>${esc(heading)}</h3>${[...orders.values()].map(events=>
     `<div class="queue-updates">${WORTS_REQUEST_CARD.activity(events)}</div>`
   ).join('')}</section>`;
 }).join('');
 const total=[...groups.values()].reduce((n,group)=>n+group.size,0);
 const heading=date?WORTS_REQUEST_STATUS.format(date+'T18:00:00Z',true):'Recent updates';
 return `<div class="queue-head"><h2 tabindex="-1">${esc(heading)}</h2>
    ${date?'<goa-button data-queue-day="" size="compact" type="text">All updates</goa-button>':'<goa-button data-history-toggle size="compact" type="text">Weekly activity</goa-button>'}</div>
    ${date&&total?`<p class="queue-note">${total} ${total===1?'work order':'work orders'}</p>`:''}
    <div class="dashboard-activity">${timeline||'<p>No updates for this period.</p>'}</div>`;
}
function notifications(root,date) {
 const m=WORTS_PRODUCT.workload();
 const panel=root.querySelector('#queue-notifications');
 if(!panel){
   root.innerHTML=`<goa-drawer id="queue-notifications" class="product-height-drawer" heading="Notifications" open="true" position="right" maxsize="36rem">
     <div class="queue-notifications"><div class="queue-history" hidden>${trend(m)}
     <goa-details heading="Weekly activity breakdown" mt="s" mb="m">
       <div class="dashboard-chart"><div id="dashboard-chart"></div></div>
       <ul class="dashboard-chart-data">${m.series.map(r=>`<li>${short(r.key+'T18:00:00Z')} · ${r.newCases} submitted, ${r.completed} closed, ${r.updated} updated</li>`).join('')}</ul>
     </goa-details></div><div class="queue-feed"></div></div></goa-drawer>`;
   const chart=root.querySelector('#dashboard-chart');
   if(m.hasEvents)window.WORTS_DASHBOARD_CHART?.mount(chart,m.series);
   else chart.closest('goa-details').hidden=true;
 }
 root.querySelectorAll('[data-queue-day]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.queueDay===date)));
 const feed=root.querySelector('.queue-feed');
 const history=root.querySelector('.queue-history');
 history.hidden=!date;
 if(!panel)feed.addEventListener('click',e=>{
    const toggle=e.target.closest('[data-history-toggle]');
    if(!toggle)return;
    history.hidden=!history.hidden;
    toggle.textContent=history.hidden?'Weekly activity':'Hide weekly activity';
    if(!history.hidden)history.querySelector('button')?.focus();
 });
 feed.innerHTML=activity(m,date);
 if(panel)WORTS_UI.focusHeading(feed.querySelector('h2'));
}
function listCard(r) {
 const s=r.m;
 const href=r.action?.href||r.href;
 return `<article class="queue-mobile" data-card-reference="${esc(r.reference)}">
    <div class="queue-head"><goa-link size="small"><a href="${esc(href)}">${unread(r.unread)}${esc(r.reference)}</a></goa-link>${r.action?actionLink(r):time(r.updated)}</div>
    <strong class="request-card__description">${esc(r.shortTitle)}</strong>
    ${r.location?`<span class="request-card__location">${esc(r.location)}</span>`:''}
    <div class="queue-card-foot">${WORTS_REQUEST_STATUS.compactStage(s,r.staff)}<span class="queue-owner">${esc(s.handler==='Not assigned'?'Handler not recorded':'Assigned to '+assignee(s))}</span></div>
    <button type="button" class="queue-expand" aria-expanded="false" aria-label="Details for ${esc(r.reference)}">
      ${icon('chevron-down','small','var(--goa-color-interactive-default)')}</button>
    <div class="queue-compact-detail" hidden>${WORTS_REQUEST_STATUS.people(r.staff?{...s,attention:false}:s)}
      <span class="queue-note">${esc(r.staff?r.next:WORTS_REQUEST_STATUS.nextInstruction(s))}</span>
      ${r.type?`<span class="queue-note">${esc(r.type)}</span>`:''}</div>
 </article>`;
}
function listRow(r,actionView,searching) {
 const s=r.m;
 const place=searching&&r.location?`<span class="queue-note">${esc(r.location)}</span>`:'';
 const expandedId=`more-${encodeURIComponent(r.reference)}`;
 const action=actionView&&!r.draft?actionLink(r):'';
 const href=r.action?.href||r.href;
 const cell=markup=>`<td role="cell" data-grid="cell">${markup}</td>`;
 return `<tr role="row" data-request-row data-grid="row" data-reference="${esc(r.reference)}" data-stage="${esc(r.stage)}" data-updated="${esc(r.updated)}">
    ${cell(`<goa-link size="small"><a href="${esc(href)}">${unread(r.unread)}${esc(r.reference)}</a></goa-link>`)}
    ${cell(`<strong>${esc(r.shortTitle)}</strong>${place}`)}
    ${cell(esc(r.draft?'You':assignee(s)))}
    ${cell(r.draft?'<goa-badge type="information" emphasis="subtle" content="Draft"></goa-badge>':WORTS_REQUEST_STATUS.compactStage(s,r.staff))}
    ${cell(action||time(r.updated))}
    ${cell(`<button type="button" class="queue-expand" aria-expanded="false" aria-label="Details for ${esc(r.reference)}" data-expand-id="${expandedId}">
       ${icon('chevron-down','small','var(--goa-color-interactive-default)')}</button>`)}
   </tr>`;
}
function expand(button) {
 if(button.closest('.queue-mobile')) {
   const detail=button.nextElementSibling;
   detail.hidden=!detail.hidden;
   button.setAttribute('aria-expanded',String(!detail.hidden));
   return;
 }
 const row=button.closest('tr'),ref=row.dataset.reference;
 const open=button.getAttribute('aria-expanded')==='true';
 if(open) {
   document.getElementById(button.dataset.expandId)?.remove();
   button.removeAttribute('aria-controls');
 } else {
   const r=(window.WORTS_FRC||WORTS_PRODUCT).searchRecords(true).find(item=>item.reference===ref);
   if(!r)return;
   const s=r.m;
   const pair=(title,value)=>value?`<div><dt>${esc(title)}</dt><dd>${esc(value)}</dd></div>`:'';
   const next=r.staff?r.next:WORTS_REQUEST_STATUS.nextInstruction(s);
   const detail=r.draft ? `<goa-button type="secondary" size="compact" data-queue-href="${esc(r.href)}">Resume draft</goa-button>` :
     `<div class="queue-responsibility">${WORTS_REQUEST_STATUS.people(r.staff?{...s,attention:false}:s)}<div class="queue-next">${next?`<span class="f02-next">${esc(next)}</span>`:''}
       ${r.staff?'':actionLink(r)}</div></div>`;
   const context=`<dl>${pair('Request type',r.type)}${pair('Location',r.location)}
       ${pair(r.draft?'Saved':'Updated',WORTS_REQUEST_STATUS.format(r.updated))}</dl>`;
   row.insertAdjacentHTML('afterend',`<tr class="queue-details" id="${button.dataset.expandId}"><td colspan="6"><div class="queue-expanded">${detail}${context}</div></td></tr>`);
   button.setAttribute('aria-controls',button.dataset.expandId);
 }
 button.setAttribute('aria-expanded',String(!open));
}
// Return to the position of the opened order, even when the layout changes
// from rows to cards. Never resurrect a record removed by its active filter.
let returnRow;
document.addEventListener('click',event=>{
 const link=event.target.closest?.('a,[data-queue-href]');
 if(!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey) return;
 const row=link.closest('[data-request-row],.queue-mobile') || link.closest('.queue-details')?.previousElementSibling;
 if(!row) return;
 returnRow={
   ref:row.dataset.reference || row.dataset.cardReference,
   y:row.getBoundingClientRect().top,
   expanded:row.querySelector('.queue-expand')?.getAttribute('aria-expanded')==='true'
 };
},true);
function returnToList(page,scroller) {
 if (!returnRow) return;
 if (/^request(?:\/|$)/.test(page)) return;
 const saved=returnRow;
 returnRow=null;
 if (page!=='requests') return;
 const hash=location.hash;
 requestAnimationFrame(()=>{
   if (location.hash!==hash) return;
   const ref=CSS.escape(saved.ref);
   const row=Array.from(document.querySelectorAll(`[data-request-row][data-reference="${ref}"],.queue-mobile[data-card-reference="${ref}"]`)).find(n=>n.getClientRects().length);
   if(!row)return;
   const toggle=row.querySelector('.queue-expand');
   if(saved.expanded && toggle?.getAttribute('aria-expanded')==='false') expand(toggle);
   const box=scroller.getBoundingClientRect();
   const y=Math.max(box.top,Math.min(saved.y,box.bottom-100));
   scroller.scrollTop+=row.getBoundingClientRect().top-y;
   row.querySelector('a')?.focus({preventScroll:true});
 });
}
document.addEventListener('click',event=>{
 const control=event.target.closest?.('[data-queue-href],.queue-expand');
 if(!control)return;
 if(control.matches('.queue-expand'))expand(control);
 else location.hash=control.dataset.queueHref;
});
window.WORTS_DASHBOARD=Object.freeze({matches,render,model,afterRender,notifications,createButton,countButton,listRow,listCard,draftRow,queueCard,returnToList});
})();
