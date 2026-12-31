import {guideTask} from './guidance.js';
import {targets} from './targets.js';
import {esc,arrow,icon,registration,register,taskMarkup,finalMarkup} from './presentation.js';
const $ = selector => document.querySelector(selector);
const app = $('#app'), dialog = $('#dialog'), status = $('#sync');
const slug = location.pathname.split('/').pop();
const api = '/api/study/'+slug;
const preview = new URLSearchParams(location.search).get('preview') === '1';
const rehearsal = !preview && slug==='pilot' && location.hostname==='127.0.0.1' &&
  new URLSearchParams(location.search).get('rehearsal')==='1';
const ephemeral = preview || rehearsal;
$('#preview').hidden = !ephemeral;
if (rehearsal) $('#preview').textContent='Local rehearsal · Use fictional details only';
const slot = 'prism.study.'+slug;
const mast = '<header class="shell mast row between"><div class="brand"><img src="/mark.svg" alt="">Team DART<span>PRISM study</span></div><div class="hint">Self-guided · WORTS 2</div></header>';
const foot = '<footer class="shell foot row between"><span>Team DART · Prototype research</span><span>Simulated requests only</span></footer>';
let study, session, started, reportURL, active = false, loadingTimer, hit;
let busy = false, ack = 0, retryTimer, pending, failure = 0;
const index = () => session.attempts.length-1;
const current = () => session.attempts.at(-1);
const elapsed = () => Math.min(604800000, Math.max(0, Math.round(performance.now()-started)));
const feedbackPage = () => current()?.outcome && study.tasks.length === session.attempts.length;
function render(html, task=false) {
  clearTimeout(loadingTimer);
  if (dialog.open) dialog.close();
  dialog.replaceChildren();
  if ($('#files').open) $('#files').close();
  active = false;
  document.body.classList.toggle('study-mode',task);
  app.innerHTML = task ? html : mast + html + foot;
  app.removeAttribute('aria-busy');
  const h1 = app.querySelector('h1');
  h1.tabIndex = -1;
  h1.focus({preventScroll:true});
  window.scrollTo(0,0);
}
function remember() {
  if (!ephemeral) {
    try {sessionStorage.setItem(slot, JSON.stringify({session,study,ack}));} catch {}
  }
}
function changed() {
  session.seq++;
  remember();
  if (!ephemeral) {
    clearTimeout(pending);
    pending = setTimeout(sync, 130);
  }
}
function send(keepalive=false) {
  return fetch(rehearsal?'/api/rehearsal':api+'/sessions', {method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify(session),keepalive,signal:AbortSignal.timeout(10000)});
}
async function sync() {
  clearTimeout(retryTimer);
  if (preview || busy || !session || (rehearsal && !session.complete) || ack >= session.seq) return;
  busy = true;
  let retry = false;
  try {
    const response = await send();
    if (!response.ok) throw Object.assign(Error(), {status:response.status});
    const result = await response.json();
    ack = result.seq;
    if (rehearsal) reportURL=result.reportURL;
    failure = 0;
    status.hidden = true;
    remember();
  } catch (e) {
    failure = e.status || 503;
    retry = failure >= 500;
    status.querySelector('span').textContent = failure === 410 ? 'This link is closed. Your response was not saved.'
      : failure === 409 ? 'This session changed in another tab. This copy could not save.'
      : 'Changes haven’t synced. Keep this tab open and retry.';
    status.hidden = false;
    status.querySelector('button').hidden = !retry;
    if (retry) retryTimer = setTimeout(sync, 5000);
  } finally {
    busy = false;
  }
  if (failure) return;
  if (ack < session.seq) return sync();
  if (session.complete) finish();
}
status.querySelector('button').onclick = sync;
window.addEventListener('online',sync);
window.addEventListener('pagehide',()=>{
  if (!ephemeral && session && ack < session.seq) send(true).catch(()=>{});
});
document.addEventListener('visibilitychange',()=>{
  if (active && !dialog.open) record(document.hidden ? 'hidden' : 'visible');
});
function welcome() {
  const count = study.tasks.length;
  render('<section class="shell hero"><div><p class="kicker">'+esc(study.title)+'</p>'+
    '<h1>Try the PRISM prototype</h1><p class="lead">Help us improve how people request furniture. You’ll step into Kevin’s role and try a few things in a simulated workspace.</p>'+
    '<div class="meta"><span>'+icon('M8 5h13M8 12h13M8 19h13M2 5h3M2 12h3M2 19h3')+count+' task'+(count>1?'s':'')+'</span><span>'+
    icon('M3 4h18v13H9l-6 4zM7 9h10M7 13h6')+'Required task feedback</span></div>'+
    '<div class="consent"><p><b>We’re testing the design.</b> Work at your own pace. We’ll let you know when you reach a task’s goal. After each task, even if you skip it, answer three short questions. Use sample information only.</p>'+
    (preview?'<p>This preview does not send your name, activity or answers to the team.</p>':
      rehearsal?'<p>Finishing sends your sample name, role, task paths and feedback to a temporary report on this Mac. It expires after 30 minutes.</p>':
      '<p>By starting, you agree to share your name, responsibilities, screens visited, selected actions, timing and answers with Team DART. Progress is saved even if you leave early. A report will be available to the research team when you finish.</p>')+
    '<p>No camera, audio or screen recording. We don’t collect what you type inside the prototype.</p></div>'+
    registration(preview?'Start preview':rehearsal?'Start rehearsal':'Agree and start',ephemeral)+'</div><div class="art"><img src="/chair.svg" alt=""></div></section>');
  register(profile=>{
    session = {id:crypto.randomUUID().replaceAll('-',''), seq:0, attempts:[], complete:false,profile};
    newTask();
    sync();
  });
}
function newTask() {
  session.attempts.push({path:[]});
  changed();
  task();
}
function record(code) {
  const a = current();
  if (a.outcome || hit) return;
  const target = targets[study.tasks[index()].key];
  // Keep the final slot for the milestone even on a very long path.
  if (target && code === target.event) {
    hit = {code,ms:elapsed()};
    a.path.push(hit);
  } else if (a.path.length >= (target ? 399 : 400)) {
    if (a.truncated) return;
    a.truncated = true;
  } else a.path.push({code, ms:elapsed()});
  changed();
}
function task(resume=false) {
  const number = index()+1, config = study.tasks[index()];
  render(taskMarkup(study.tasks,number), true);
  started = performance.now() - (current().path.at(-1)?.ms || 0);
  hit = current().path.find(e=>e.code===targets[config.key]?.event);
  if (resume) record('reload');
  const frame = $('iframe');
  const holder = $('.placeholder');
  function unavailable() {
    if (!frame.isConnected || active) return;
    record('error');
    holder.innerHTML = '<p>PRISM didn’t load. You can try again or skip this task.</p><button>Try again</button>';
    holder.querySelector('button').onclick = () => task(true);
  }
  frame.addEventListener('observe', e => {
    if (!frame.isConnected || current().outcome) return;
    if (e.detail === 'uploadBlocked') {
      if (!dialog.open && !$('#files').open) $('#files').showModal();
    } else record(e.detail);
  });
  $('#files button').onclick=()=>$('#files').close();
  function onScreen(code) {
    if (!active) {
      clearTimeout(loadingTimer);
      active = true;
      holder.hidden = true;
      frame.hidden = false;
      started = performance.now() - (current().path.at(-1)?.ms || 0);
    }
    record(code);
  }
  guideTask({tasks:study.tasks,n:number,frame,dialog,preview,restored:!!hit,onScreen,
    onAdvance({form,reached,openedAt}) {
      const data = new FormData(form);
      const ms = hit?.ms ?? Math.max(current().path.at(-1)?.ms || 0,Math.round(openedAt-started));
      Object.assign(current(),{ms:Math.min(ms,604800000),outcome:reached?'automatic':data.get('outcome'),
        rating:Number(data.get('rating')),confidence:Number(data.get('confidence')),note:data.get('note').trim()});
      if (number===study.tasks.length) {changed();finalQuestion();}
      else newTask();
      sync();
    }
  });
  loadingTimer = setTimeout(unavailable, 12000);
  frame.src = '/prototype/requester.html#/'+config.start;
}
function finalQuestion() {
  render(finalMarkup(study.question,rehearsal?'Send sample report':'Finish study'));
  $('form').onsubmit = e => {
    e.preventDefault();
    session.complete = true;
    session.feedback = $('#feedback').value.trim();
    changed();
    if (preview) return finish();
    saving();
  };
}
function saving() {
  render('<section class="shell finish"><h1>Saving your response…</h1><p>Keep this tab open until you see confirmation.</p></section>');
  sync();
}
function finish() {
  try {if (!ephemeral) sessionStorage.removeItem(slot);} catch {}
  if (rehearsal) {
    render('<section class="shell finish"><p class="kicker">Rehearsal complete</p><h1>Sample report ready</h1>'+
      '<p class="lead">The report is in the research workspace on this Mac for 30 minutes. No study response was saved.</p>'+
      '<div class="actions"><a class="button" href="'+esc(reportURL)+'">View sample report'+arrow+'</a></div></section>');
    return;
  }
  render('<section class="shell finish"><p class="kicker">'+(preview?'Preview complete':'Response saved')+'</p>'+
    '<h1>Thank you.</h1><p class="lead">'+(preview?'This preview didn’t save a response.':'Your report is ready for Team DART in the study workspace.')+' You can close this tab.</p></section>');
}
document.addEventListener('keydown',e=>{
  if (e.target.tagName==='TEXTAREA' && e.key==='Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault(); e.target.form.requestSubmit();
  }
});
async function open() {
  let local;
  try { if (!ephemeral) local = JSON.parse(sessionStorage.getItem(slot)); } catch {}
  if (local) {
    ({study,session,ack} = local);
    // A pre-guidance tab only cached prompts and starting screens.
    if (study.tasks.some(t=>!t.key)) {
      try {
        const response = await fetch(api);
        if (response.ok) study = await response.json();
      } catch {} // Keep the original tasks available offline.
    }
    if (session.complete) return ack >= session.seq ? finish() : saving();
    if (feedbackPage()) finalQuestion();
    else task(true);
    sync();
    return;
  }
  try {
    const response = await fetch(api);
    if (!response.ok) throw Error();
    study = await response.json();
    welcome();
  } catch {
    render('<section class="shell finish"><h1>Study unavailable</h1><p>This link may be closed. Check your connection or contact the person who invited you.</p><div class="actions"><button>Try again</button></div></section>');
    $('.actions button').onclick = open;
  }
}
open();
