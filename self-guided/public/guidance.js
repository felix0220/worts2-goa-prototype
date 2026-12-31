import {feedbackFor} from './feedback.js';
import {targetFor} from './targets.js';
import {arrow,reviewMarkup} from './presentation.js';

// Observe the rendered workspace, never the search text or the clicked label.
// Each navigation to a fresh document needs its own observer.
function observeScreens(frame, emit, onRender) {
  const document = frame.contentDocument, window = frame.contentWindow;
  if (!document?.body || document.URL === 'about:blank') return;
  let previous = {}, pending = false;
  function observe() {
    if (!frame.isConnected || frame.contentDocument !== document) return;
    pending = false;
    const main = document.querySelector('#main');
    const page = main?.dataset.routePage;
    if (!page || document.documentElement.dataset.demoAuth !== 'in' || !main.childElementCount) return;
    const id = main.dataset.requestRef;
    const known = /^PR-2026-(1060|1038|1027|1016|1011|0984)$/.test(id);
    const ref = known ? id.slice(-4) : null;
    let view = ['dashboard','requests','admin','help','receipt'].includes(page) ? page : 'other';
    if (page.startsWith('request/') && ref && window.WORTS_PRODUCT?.ref === id) view = 'order:'+ref;
    if (page.startsWith('create/')) {
      const draft = window.WORTS_PRODUCT?.ref;
      view = /^DRAFT-2026-00[12]$/.test(draft) ? 'draft:'+draft.slice(-3) : 'create';
    }
    const shown = selector => !!document.querySelector(selector)?.getClientRects().length;
    const messages = view === 'order:'+ref && shown('dialog.work-order-messages[open]');
    const next = {
      view, messages:messages ? ref : null, files:shown('[data-resource-panel="files"]:not([hidden])'),
      search:shown('#workspace-search-modal'),
      preview:ref==='1038' && messages && shown('#action-modal .text-preview'),
      reply:view==='order:1038' && !!main.querySelector('.outbox-reply')
    };
    if (next.view !== previous.view) emit(view);
    if (next.messages && previous.messages !== next.messages) emit('messages:'+ref);
    if (!next.messages && previous.messages && previous.view === view) emit('close');
    for (const key of ['files','search','preview','reply']) {
      if (next[key] && !previous[key]) emit(['preview','reply'].includes(key) ? key+':1038' : key);
    }
    previous = next;
    onRender?.({main,view,shown});
  }
  function schedule() {
    if (!pending) {pending=true;requestAnimationFrame(observe);}
  }
  const observer = new window.MutationObserver(schedule);
  observer.observe(document.body,{
    childList:true,subtree:true,attributes:true,
    attributeFilter:['data-route-page','data-request-ref','data-demo-auth','open','hidden','aria-expanded']
  });
  window.addEventListener('pagehide',()=>observer.disconnect(),{once:true});
  schedule();
}

// The public preview supplies no recorder. Only the current task can advance.
export function guideTask({tasks,n,frame,dialog,preview,restored=false,onScreen,onAdvance}) {
  const task = tasks[n-1];
  const target = targetFor(task);
  const end = document.querySelector('#end'), bar = document.querySelector('.taskbar');
  let reached = false, advanced = false, timer, openedAt;
  function prepare() {
    dialog.classList.toggle('success',reached);
    dialog.classList.remove('revisit');
    dialog.innerHTML = reviewMarkup(n,tasks.length,tasks[n-1],reached,preview);
    if (reached) dialog.setAttribute('aria-describedby','confirmation');
    else dialog.removeAttribute('aria-describedby');
    const form = dialog.querySelector('form');
    form.querySelector('#back').onclick = ()=>dialog.close();
    const note = form.elements.note;
    note.oninput = ()=>note.setCustomValidity(note.value.trim() ? '' : 'Enter a short answer to continue.');
    form.onchange = e=>{
      if (e.target.name!=='outcome') return;
      const prompts = feedbackFor(tasks[n-1],e.target.value);
      form.querySelector('#confidence-question').textContent = prompts.confidence;
      form.querySelector('[for=note]').textContent = prompts.note;
    };
    form.onsubmit = e=>{
      e.preventDefault();
      if (advanced || !frame.isConnected) return;
      advanced = true;
      clearTimeout(timer);
      dialog.close();
      onAdvance({form,reached,openedAt});
    };
    return form;
  }
  function open() {
    if (!frame.isConnected || dialog.open || advanced) return;
    openedAt = performance.now();
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  function complete() {
    if (!target || reached || advanced || !frame.isConnected) return;
    reached = true;
    if (dialog.open) dialog.close();
    // Reaching the goal changes the questions. Never submit a discarded skip reason.
    prepare();
    bar.classList.add('complete');
    bar.querySelector('h1').textContent = 'Task '+n+' complete';
    end.innerHTML = 'Give feedback'+arrow;
    end.onclick = ()=>{
      clearTimeout(timer);
      dialog.classList.add('revisit');
      open();
    };
    // Give the participant a moment to see the destination before covering it.
    timer = setTimeout(open,450);
  }
  prepare();
  end.onclick = open;
  frame.addEventListener('load',()=>{
    const baseline = target?.baseline?.(frame.contentDocument);
    observeScreens(frame,code=>{
      if (advanced || !frame.isConnected) return;
      onScreen?.(code);
      if (code === target?.event) complete();
    },target?.matches && (state=>{
      if (!advanced && !reached && target.matches(state,baseline)) complete();
    }));
  });
  if (restored) complete();
}
