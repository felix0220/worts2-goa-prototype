import {guideTask} from './guidance.js';
import {arrow,esc,register,taskMarkup} from './presentation.js';
import {tasks} from './tasks.js';

const $ = selector=>document.querySelector(selector);
const dialog = $('#dialog'), main = $('#app');
let timer;

function show(html, inTask=false) {
  clearTimeout(timer);
  for (const popup of document.querySelectorAll('dialog[open]')) popup.close();
  dialog.replaceChildren();
  document.body.classList.toggle('study-mode',inTask);
  main.innerHTML=html;
  $('h1').tabIndex=-1;
  $('h1').focus({preventScroll:true});
  window.scrollTo(0,0);
}

function welcome() {
  const items = tasks.map(({prompt},i)=>'<li><span>'+String(i+1).padStart(2,'0')+'</span>'+esc(prompt)+'</li>').join('');
  show(`<section class="shell intro">
    <div class="brand"><img src="/study/mark.svg" alt="">Team DART<span>PRISM Requests</span></div>
    <h1>Self-guided study</h1>
    <div class="columns">
      <ol id="tasks">${items}</ol>
      <form id="registration" autocomplete="off">
        <label for="participantName">Sample name</label>
        <input id="participantName" type="text" maxlength="90" required>
        <label for="responsibility">Your responsibilities at GOA</label>
        <textarea id="responsibility" rows="2" maxlength="360" required></textarea>
        <p class="hint" id="registration-hint">Use fictional details only.</p>
        <button class="start" type="submit">Start preview${arrow}</button>
      </form>
    </div>
  </section>`);
  register(()=>task(1));
}
function task(n) {
  show(taskMarkup(tasks,n),true);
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
    // PRISM installs its built-in draft during startup, after its first route.
    if (tasks[n-1].start.startsWith('draft/') && !doc.location.hash.startsWith('#/draft/')) {
      doc.location.replace(doc.location.pathname+'#/'+tasks[n-1].start);
    }
    clearTimeout(timer);
    holder.hidden=true;
    frame.hidden=false;
  });
  frame.addEventListener('observe',e=>{
    if (e.detail==='uploadBlocked' && !$('#files').open) $('#files').showModal();
  });
  guideTask({tasks,n,frame,dialog,preview:true,onAdvance(){
    if (n<tasks.length) task(n+1);
    else finalQuestion();
  }});
  const {start}=tasks[n-1];
  frame.src='/study/prototype/requester.html#/'+(start.startsWith('draft/') ? 'dashboard' : start);
}

function finalQuestion() {
  show(`<section class="shell finish">
    <h1>Final feedback</h1>
    <form autocomplete="off">
      <label for="feedback">Comments (optional)</label>
      <textarea id="feedback" rows="5" maxlength="2400"></textarea>
      <button type="submit">Finish preview${arrow}</button>
    </form>
  </section>`);
  main.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    show(`<section class="shell finish"><h1>Preview complete</h1>
      <div class="row"><a class="button" href="/">Back to PRISM${arrow}</a>
      <button class="quiet" id="restart">Try again</button></div></section>`);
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
