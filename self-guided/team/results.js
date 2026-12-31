import {feedbackFor} from './feedback.js';

const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stamp = iso=>new Date(iso).toLocaleString('en-CA',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
export function duration(ms) {
  if (!Number.isFinite(ms)) return '—';
  const seconds = Math.floor(ms/1000);
  return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
export function metric(a,t) {
  if (!t.goal) return 'Self-report only';
  if (a.firstHit!=null) return 'Target reached';
  if (!a.outcome) return 'Pending';
  return a.truncated || a.path.some(e=>e.code==='error') ? 'Inconclusive' : 'Not observed';
}
function status(a,t) {
  if (!a) return 'Not started';
  if (metric(a,t)==='Inconclusive') return 'Inconclusive';
  if (a.firstHit!=null) return 'Completed';
  if (a.outcome==='done') return t.goal?'Unverified':'Self-reported';
  return {skipped:'Skipped',stuck:'Blocked'}[a.outcome] || 'In progress';
}
function tone(s) {
  if (s==='Completed') return 'good';
  if (s==='Blocked') return 'blocked';
  if (['Skipped','Inconclusive','Unverified'].includes(s)) return 'warn';
  return 'off';
}
const badge = s=>'<span class="state '+tone(s)+'">'+s+'</span>';
const median = times=>{
  const sorted = times.filter(Number.isFinite).sort((a,b)=>a-b);
  const mid = sorted.length/2;
  return sorted.length ? (sorted[Math.floor(mid)]+sorted[Math.ceil(mid)-1])/2 : null;
};
const mean = nums=>nums.length ? (nums.reduce((a,b)=>a+b,0)/nums.length).toFixed(1) : '—';
export function summarize(t,attempts) {
  const started = attempts.filter(Boolean);
  const ended = started.filter(a=>a.outcome || a.firstHit!=null);
  const scored = ended.filter(a=>metric(a,t)!=='Inconclusive');
  const hits = scored.filter(a=>a.firstHit!=null);
  const ratings = ended.map(a=>a.rating).filter(Number.isFinite);
  return {total:scored.length,hits:hits.length,rate:scored.length && t.goal?Math.round(hits.length*100/scored.length):null,
    median:median(hits.map(a=>a.firstHit)),ease:mean(ratings),rated:ratings.length,
    pending:started.length-ended.length,unknown:ended.length-scored.length,started:started.length};
}

const svg = path=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
const icons = {
  check:svg('M4 12l5 5L20 6'), arrow:svg('m9 6 6 6-6 6'), clock:svg('M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2'),
  start:svg('M4 4h16v16H4zM4 10h16M10 10v10'), search:svg('M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6'),
  click:svg('M5 5l14 5-6 2 5 6-2 2-5-6-2 6z'), screen:svg('M3 4h18v13H3zM9 21h6M12 17v4'),
  note:svg('M4 4h16v13h-9l-6 4v-4H4zM8 9h8M8 13h5'),
  path:svg('M5 8v7a3 3 0 0 0 3 3h10M15 15l3 3-3 3M8 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M11 5h5a3 3 0 0 1 0 6h-5'),
  file:svg('M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h4'), stop:svg('M6 6l12 12M6 18 18 6'),
  export:svg('M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5')
};
function card(t,i,s) {
  const progress=s.rate===null?'—':s.rate+'%';
  const context=t.goal ? s.hits+' of '+s.total+' completed' : s.total+' self-reports';
  const extra=[s.pending && s.pending+' in progress',s.unknown && s.unknown+' inconclusive'].filter(Boolean).join(' · ');
  return '<button type="button" class="taskChoice" data-task="'+i+'" aria-pressed="'+(i===0)+'">'+
    '<span class="cardLine"><span><small>Task '+(i+1)+'</small><strong>'+esc(t.name)+'</strong></span>'+
    (t.goal?'<b>'+progress+'</b>':'')+'</span>'+
    (t.goal?'<span class="meter"><i style="width:'+(s.rate||0)+'%"></i></span>':'')+
    '<span class="facts"><span>'+context+'</span>'+(t.goal?'<span>Median '+duration(s.median)+'</span>':'')+
    '<span title="'+s.rated+' ratings">Ease '+s.ease+(s.rated?'/5':'')+'</span></span>'+
    (extra?'<span class="minor">'+extra+'</span>':'')+'</button>';
}
function eventIcon(code) {
  if (code==='search') return icons.search;
  if (code.startsWith('order:')) return icons.file;
  if (code.startsWith('messages:')) return icons.note;
  if (['active','closed','drafts','attention','result','milestone','filter'].includes(code)) return icons.click;
  return icons.screen;
}
function pathView(a,t,data) {
  const steps = a.path.map(({code,ms},i)=>{
    const hit = code===t.goal && ms===a.firstHit;
    const start = !i && ['dashboard','requests','order:1038'].includes(code);
    const title = start ? 'Started on '+data.starts[t.start] : data.events[code] || code;
    return {ms,title,icon:hit?icons.check:start?icons.start:eventIcon(code),type:hit?'goal':''};
  });
  if (['skipped','stuck'].includes(a.outcome)) steps.push({ms:a.ms,icon:icons.stop,type:'stop',title:data.outcomes[a.outcome]});
  if (!steps.length) return '<p class="hint">No events recorded yet.</p>';
  return '<ol class="journey">'+steps.map(({ms,title,icon,type},i)=>{
    const delta=i ? ms-steps[i-1].ms : 0;
    const gap=delta ? (delta<100?'&lt;0.1s':Number((delta/1000).toFixed(1))+'s') : '';
    return '<li class="'+type+'"><time title="'+ms+' ms">'+duration(ms)+(ms%1000>=100?'.'+Math.floor(ms%1000/100):'')+'</time><span class="node">'+icon+'</span><span>'+
      esc(title)+(type==='goal'?'<small>Target reached</small>':'')+'</span>'+
      (gap?'<small class="gap" title="Since previous event">+'+gap+'</small>':'')+'</li>';
  }).join('')+'</ol>'+(a.truncated?'<p class="hint">Some events are missing from this long path.</p>':'');
}
function score(name,value,prompt) {
  return '<div class="score" title="'+esc(prompt)+'"><span>'+name+'</span><b>'+(value?value+'<small>/5</small>':'—')+'</b></div>';
}
function profile(s) {
  return s.profile?'<div class="identity"><strong>'+esc(s.profile.name)+'</strong><p>'+esc(s.profile.responsibility)+'</p></div>':'';
}
function detail(s,i,data,report=false) {
  const a=s.attempts[i], t=data.study.tasks[i];
  const state=status(a,t), prompts=feedbackFor(t,a?.outcome);
  const mismatch=t.goal && a?.outcome && a.outcome!=='automatic' && state!=='Inconclusive' && (a.outcome==='done')!==(a.firstHit!=null);
  const elapsed=a?.firstHit ?? a?.ms;
  const heading=report?'Task '+(i+1)+' · '+esc(t.name):'Session '+esc(s.code);
  const title='<div class="focusHead"><div><div class="row"><h2>'+heading+'</h2>'+badge(state)+
    (mismatch?'<span class="pill warn">Review difference</span>':'')+'</div><p>'+(report?esc(t.prompt):'Task '+(i+1)+' · '+esc(t.name))+'</p></div>'+
    '<div class="elapsed">'+icons.clock+duration(elapsed)+'</div></div>'+
    (report?'':'<div class="identityLine">'+profile(s)+(s.complete?'<button class="secondary compact" id="openReport">View report</button>':'<span class="hint">Report pending</span>')+'</div>');
  const final=report?'':'<div class="finalNote"><h4>Final feedback</h4>'+(s.feedback?'<blockquote>'+esc(s.feedback)+'</blockquote>':
    '<p class="hint">'+(s.complete?'No final comment.':'Study not yet submitted.')+'</p>')+'</div>';
  const footer=report?'':'<div class="sessionMeta"><span>'+(s.complete?'Study submitted':'Study in progress')+' · Updated '+esc(stamp(s.updated))+'</span>'+
    '<span>'+s.attempts.filter((x,j)=>status(x,data.study.tasks[j])==='Completed').length+' of '+data.study.tasks.filter(t=>t.goal).length+' targets reached</span></div>';
  if (!a) return title+'<div class="empty">This session hasn’t started this task.</div>'+footer;
  const responses = !a.outcome ? '<p class="waiting">'+(a.firstHit!=null?'Target reached. Task feedback pending.':'Task in progress. No answers yet.')+'</p>' :
    '<div class="scores">'+score('Ease',a.rating,'How easy was it?')+score('Confidence',a.confidence,prompts.confidence)+'</div>'+
    (report && a.confidence?'<p class="question">'+esc(prompts.confidence)+'</p>':'')+
    (a.note?'<p class="question">'+esc(a.confidence?prompts.note:'What stood out or got in your way?')+'</p><blockquote>'+esc(a.note)+'</blockquote>':'<p class="hint">No task comment.</p>')+
    (mismatch||state==='Inconclusive'?'<p class="hint">Reported outcome · '+esc(data.outcomes[a.outcome])+'</p>':'');
  return title+'<div class="inspection"><div><h3>'+icons.path+'Action path</h3>'+pathView(a,t,data)+'</div>'+
    '<div><h3>'+icons.note+'Task feedback</h3>'+responses+final+'</div></div>'+footer;
}
function reportMarkup(s,data) {
  const total=s.attempts.reduce((sum,a)=>sum+(a.firstHit ?? a.ms ?? 0),0);
  const guided=data.study.tasks.map((t,i)=>t.goal?i:-1).filter(i=>i!==-1);
  const reached=guided.filter(i=>s.attempts[i]?.firstHit!=null).length;
  return '<div class="reportNav row between"><button class="quiet" id="backResults">← Back to results</button>'+
    '<button id="printReport">Print / Save PDF</button></div>'+
    '<div class="reportIntro"><p class="kicker">'+(data.simulated?'Simulated data · ':'')+'Session report · '+esc(s.code)+'</p>'+
    '<h1 tabindex="-1">'+esc(data.study.title)+'</h1>'+profile(s)+
    '<div class="totals">'+(guided.length?'<span><b>'+reached+' of '+guided.length+'</b> targets reached</span>':'')+
    '<span><b>'+duration(total)+'</b> total task time</span><span>Submitted '+esc(stamp(s.updated))+'</span></div></div>'+
    data.study.tasks.map((t,i)=>'<section class="box">'+detail(s,i,data,true)+'</section>').join('')+
    '<section class="box pad"><h2>Final feedback</h2><p class="question">'+esc(data.study.question)+'</p>'+
    (s.feedback?'<blockquote>'+esc(s.feedback)+'</blockquote>':'<p class="hint">No final comment.</p>')+'</section>'+
    '<p class="hint reportNote">Times cover each task until the target was reached or the attempt ended. Feedback time is excluded. The path includes selected actions and screen changes. Ease and confidence use a 1–5 scale, with 5 highest.</p>';
}
export function renderResults(root,data,download,refresh) {
  const {study,sessions,simulated}=data;
  let task=0,selected=0,filter='All outcomes';
  const params=new URLSearchParams(location.search);
  const requested=params.get('report');
  const demoRows=data.rehearsals || [];
  const done=sessions.filter(s=>s.complete).length;
  const targets=study.tasks.map((t,i)=>t.goal?i:-1).filter(i=>i!==-1);
  const all=sessions.filter(s=>targets.every(i=>s.attempts[i]?.firstHit!=null)).length;
  const withFeedback=sessions.filter(s=>s.feedback).length;
  const stats=study.tasks.map((t,i)=>summarize(t,sessions.map(s=>s.attempts[i])));
  root.innerHTML='<div class="research">'+
    '<div class="researchHead"><div>'+(simulated?'<h1>'+esc(study.title)+'</h1>':'<h2>Study results</h2>')+
    '<div class="totals"><span><b>'+sessions.length+'</b> sessions</span><span><b>'+done+'</b> submitted</span>'+
    (targets.length?'<span><b>'+all+'</b> reached all targets</span>':'')+'<span><b>'+withFeedback+'</b> with final comments</span></div></div>'+
    '<div class="row tools">'+(data.rehearsalURL?'<a class="button secondary" href="'+esc(data.rehearsalURL)+'">Run a rehearsal</a>':'')+
    (simulated?'':'<button id="refresh" class="quiet">Refresh</button>')+
    '<button id="csv">'+icons.export+'Export CSV</button><button class="secondary" id="json">JSON</button></div></div>'+
    (demoRows.length?'<div class="rehearsals box"><b>Local rehearsals · Separate from sample totals</b><div class="row">'+
      demoRows.map((s,i)=>'<button class="quiet" data-rehearsal="'+i+'">'+esc(s.profile.name)+' · View report</button>').join('')+'</div></div>':'')+
    '<div class="taskChoices" role="group" aria-label="Select a task">'+study.tasks.map((t,i)=>card(t,i,stats[i])).join('')+'</div>'+
    '<div class="explorer"><section class="roster box"><div class="listHead"><h2>Sessions</h2><select id="outcome" aria-label="Filter sessions by outcome"></select></div>'+
    '<div id="list"></div><select id="mobileSession" aria-label="Select session"></select></section>'+
    '<section id="detail" class="box" aria-live="polite" aria-atomic="true"></section></div>'+
    '<details class="rules"><summary>Task instructions and measurement details</summary><div class="pad"></div></details></div><article class="research" id="report" hidden></article>';
  const $=sel=>root.querySelector(sel);
  function showReport(session) {
    if (!session?.complete) return;
    const previous=document.activeElement;
    const report=$('#report');
    report.innerHTML=reportMarkup(session,data);
    $('.research').hidden=true;
    report.hidden=false;
    if(simulated) history.replaceState(null,'','/demo?report='+encodeURIComponent(session.code));
    $('#printReport').onclick=()=>window.print();
    $('#backResults').onclick=()=>{
      report.hidden=true;
      report.replaceChildren();
      $('.research').hidden=false;
      if(simulated) history.replaceState(null,'','/demo');
      if (previous?.isConnected) previous.focus();
      window.scrollTo(0,0);
    };
    $('#report h1').focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  for (const el of root.querySelectorAll('[data-rehearsal]')) el.onclick=()=>showReport(demoRows[+el.dataset.rehearsal]);
  function select(n) {
    selected=n;
    for(const el of root.querySelectorAll('[data-session]')) el.setAttribute('aria-pressed',String(+el.dataset.session===n));
    $('#mobileSession').value=String(n);
    $('#detail').innerHTML=detail(sessions[n],task,data);
    if ($('#openReport')) $('#openReport').onclick=()=>showReport(sessions[n]);
  }
  function list() {
    const t=study.tasks[task];
    const rows=sessions.map((s,n)=>({s,n,a:s.attempts[task],state:status(s.attempts[task],t)}))
      .filter(x=>filter==='All outcomes'||x.state===filter);
    $('#list').innerHTML=rows.map(({s,n,a,state})=>'<button class="sessionLine" data-session="'+n+'"><strong>'+esc(s.code)+(s.profile?'<small>'+esc(s.profile.name)+'</small>':'')+'</strong>'+
      badge(state)+'<time>'+duration(a?.firstHit ?? a?.ms)+'</time>'+icons.arrow+'</button>').join('');
    $('#mobileSession').replaceChildren(...rows.map(({s,n,a,state})=>new Option(s.code+(s.profile?' · '+s.profile.name:'')+' · '+state+' · '+duration(a?.firstHit ?? a?.ms),n)));
    select(rows.some(x=>x.n===selected)?selected:rows[0].n);
  }
  function choose(i) {
    task=i;
    filter='All outcomes';
    const t=study.tasks[i];
    const opts=new Set([filter,...sessions.map(s=>status(s.attempts[i],t))]);
    $('#outcome').replaceChildren(...[...opts].map(s=>new Option(s,s)));
    for (const el of root.querySelectorAll('[data-task]')) el.setAttribute('aria-pressed',String(+el.dataset.task===task));
    $('.rules .pad').innerHTML='<p><b>Task '+(i+1)+'</b> · '+esc(t.prompt)+'</p><p><b>Target</b> · '+esc(t.goal?data.events[t.goal]:'Self-report only')+
      '</p><p><b>Final feedback</b> · '+esc(study.question)+'</p>'+
      '<p>Completion counts first target hits among ended, measurable attempts. Blocked and skipped attempts count in the denominator. Pending feedback does not undo a hit. Median time measures successful attempts through their first hit, including time away from the tab. Ease averages submitted ratings only.</p>'+
      '<p>Paths show selected actions and screen changes. Times are minutes and seconds since the start of the task. The gap is time since the previous event. Session filters change the list only. Exports include every session and task.</p>'+
      (simulated?'<p>All sessions and comments are simulated. They are separate from saved study responses.</p>':'');
    list();
  }
  $('#list').onclick=e=>{const el=e.target.closest('[data-session]');if(el)select(+el.dataset.session);};
  $('#mobileSession').onchange=e=>select(+e.target.value);
  $('#outcome').onchange=e=>{filter=e.target.value;list();};
  $('.taskChoices').onclick=e=>{const el=e.target.closest('[data-task]');if(el)choose(+el.dataset.task);};
  if (refresh) $('#refresh').onclick=refresh;
  for(const ext of ['csv','json']) $('#'+ext).onclick=()=>download(ext);
  if (simulated) selected=Math.max(0,sessions.findIndex(s=>s.code===(requested||params.get('session'))));
  const index=Number(params.get('task'))-1;
  choose(simulated && Number.isInteger(index) && study.tasks[index]?index:0);
  if (simulated && requested) {
    const report=[...demoRows,...sessions].find(s=>s.code===requested && s.complete);
    if (report) showReport(report);
    else $('.researchHead').insertAdjacentHTML('beforebegin','<p class="waiting" role="status">This report is no longer available. Rehearsal reports expire after 30 minutes.</p>');
  }
}
