import {guideTask} from './guidance.js';
import {arrow,icon,esc,registration,register,taskMarkup,finalMarkup} from './presentation.js';
import {study} from './sample.js';

// The public preview only advances from one screen to the next.
// No session is created. The profile stays in this tab and is discarded on start.
const $ = selector=>document.querySelector(selector);
const dialog = $('#dialog'), main = $('#app');
const mast = '<header class="shell mast row between"><div class="brand"><img src="/study/mark.svg" alt="">Team DART<span>PRISM study</span></div><div class="hint">Self-guided · WORTS 2</div></header>';
const foot = '<footer class="shell foot row between"><span>Team DART · Prototype research</span><span>Simulated requests only</span></footer>';
let timer;
function show(html,task=false) {
  clearTimeout(timer);
  for (const popup of document.querySelectorAll('dialog[open]')) popup.close();
  dialog.replaceChildren();
  document.body.classList.toggle('study-mode',task);
  main.innerHTML=task?html:mast+html+foot;
  $('h1').tabIndex=-1;
  $('h1').focus({preventScroll:true});
  window.scrollTo(0,0);
}
function welcome() {
  show(`<section class="shell hero"><div>
    <p class="kicker">${esc(study.title)}</p>
    <h1>Try the PRISM prototype</h1>
    <p class="lead">Step into Kevin’s role to find a furniture request and follow up with the furniture team.</p>
    <div class="meta"><span>${icon('M8 5h13M8 12h13M8 19h13M2 5h3M2 12h3M2 19h3')}${study.tasks.length} tasks</span>
    <span>${icon('M3 4h18v13H9l-6 4zM7 9h10M7 13h6')}Task feedback</span></div>
    <div class="consent"><p><b>Try each task at your own pace.</b> We’ll let you know when you’ve completed a task. After each task, even if you skip it, answer three short questions.</p>
    <p>Use sample information only. Each task starts fresh. The study won’t record your actions or send your answers to Team DART.</p></div>
    ${registration('Start preview',true)}
    </div><div class="art"><img src="/study/chair.svg" alt=""></div></section>`);
  register(()=>task(1));
}

function task(n) {
  show(taskMarkup(study.tasks,n),true);
  const frame=$('iframe'), holder=$('.placeholder');
  const retry=()=>{
    if (!frame.isConnected || !frame.hidden) return;
    holder.innerHTML='<p>The workspace didn’t load. Try again or skip this task.</p><button>Try again</button>';
    holder.querySelector('button').onclick=()=>task(n);
  };
  timer=setTimeout(retry,12000);
  frame.addEventListener('load',()=>{
    const doc=frame.contentDocument;
    if (!doc || doc.URL==='about:blank') return;
    if (doc.documentElement.dataset.demoAuth!=='in') return retry();
    clearTimeout(timer);
    holder.hidden=true;
    frame.hidden=false;
  });
  frame.addEventListener('observe',e=>{
    if (e.detail==='uploadBlocked' && !$('#files').open) $('#files').showModal();
  });
  guideTask({tasks:study.tasks,n,frame,dialog,preview:true,onAdvance(){
    if (n<study.tasks.length) task(n+1);
    else finalQuestion();
  }});
  frame.src='/study/prototype/requester.html#/'+study.tasks[n-1].start;
}

function finalQuestion() {
  show(finalMarkup(study.question,'Finish preview'));
  $('#privacy').textContent='Optional · This answer won’t be sent or saved.';
  main.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    show(`<section class="shell finish"><p class="kicker">Preview complete</p>
      <h1>You’ve reached the end.</h1>
      <p class="lead">No report was sent. Your sample details and answers weren’t saved. Your PRISM workspace is unchanged.</p>
      <div class="row actions"><a class="button" href="/">Back to PRISM${arrow}</a><button class="quiet" id="restart">Try again</button></div></section>`);
    $('#restart').onclick=welcome;
  };
}
$('#files button').onclick=()=>$('#files').close();
document.addEventListener('keydown',e=>{
  if (e.target.tagName==='TEXTAREA' && e.key==='Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault();
    e.target.form.requestSubmit();
  }
});
welcome();
