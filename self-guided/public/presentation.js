import {feedbackFor} from './feedback.js';
import {targetFor} from './targets.js';
// Shared view templates only. No telemetry, persistence or network calls.
export const esc = value => String(value).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const arrow = '<svg class="arrow" aria-hidden="true" viewBox="0 0 24 24"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>';
export const icon = path => '<svg class="arrow" aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>';
const radio = (name,value,label,required=false) =>
  '<label class="choice"><input type="radio" name="'+name+'" value="'+value+'" '+(required?'required':'')+'><span>'+label+'</span></label>';

export function registration(action, sample) {
  return '<form id="registration" autocomplete="off">'+
    '<label for="participantName">'+(sample?'Sample name':'Your name')+'</label>'+
    '<input type="text" id="participantName" maxlength="90" required placeholder="e.g. Alex Chen" autocomplete="off">'+
    '<label for="responsibility">What are you responsible for at GOA?</label>'+
    '<textarea id="responsibility" maxlength="360" required rows="2" placeholder="e.g. I coordinate furniture requests for regional offices." autocomplete="off"></textarea>'+
    '<p class="hint" id="registration-hint">'+(sample?'Both fields are required. Use fictional details only.':'Both fields are required. Leave out contact details and sensitive information.')+'</p>'+
    '<button class="start" type="submit">'+esc(action)+arrow+'</button></form>';
}
export function register(onStart) {
  const form=document.querySelector('#registration');
  const fields=[form.querySelector('#participantName'),form.querySelector('#responsibility')];
  for (const field of fields) {
    field.setAttribute('aria-describedby','registration-hint');
    field.oninput=()=>field.setCustomValidity(field.value.trim()?'':'Enter an answer to continue.');
  }
  form.onsubmit=e=>{
    e.preventDefault();
    const [name,responsibility]=fields.map(f=>f.value.trim());
    if (name && responsibility) onStart({name,responsibility});
  };
}

export function taskMarkup(tasks, number) {
  const config = tasks[number-1];
  const segments = tasks.map((_,i)=>'<i class="'+(i<number?'on':'')+'"></i>').join('');
  return '<header class="taskbar"><div class="count">Task '+number+' of '+tasks.length+
    '<div class="progress" aria-hidden="true">'+segments+'</div></div><h1>'+esc(config.prompt)+'</h1>'+
    '<button id="end">'+(targetFor(config)?'Skip task':'End exploration')+'</button></header><div class="placeholder"><p role="status">Opening PRISM…</p></div>'+
    '<iframe title="PRISM furniture request prototype" sandbox="allow-same-origin allow-scripts allow-forms allow-downloads" hidden></iframe>';
}


const check = '<svg class="success-mark" viewBox="0 0 56 56" aria-hidden="true">'+
  '<circle cx="28" cy="28" r="27"/><path pathLength="1" d="M16 28.5 24 36 40 19.5"/></svg>';

function scale(name,question,low,high) {
  return '<fieldset><legend id="'+name+'-question">'+esc(question)+'</legend><div class="choices">'+
    [1,2,3,4,5].map(n=>radio(name,n,n,true)).join('')+
    '</div><div class="hint row between scale"><span>'+low+'</span><span>'+high+'</span></div></fieldset>';
}

export function reviewMarkup(n, total, task, reached, preview) {
  const target = targetFor(task);
  const prompts = feedbackFor(task,reached?'automatic':target?'skipped':'done');
  const heading = reached ? '<div class="success-title">'+check+'<div><h2 id="dialog-title" tabindex="-1" autofocus>Task '+n+' complete</h2>'+
    '<p id="confirmation">'+esc(target.message)+'</p></div></div>'
    : '<p class="kicker">Task '+n+' of '+total+'</p><h2 id="dialog-title" tabindex="-1" autofocus>'+(target?'Skip this task?':'How did it go?')+'</h2>'+
    '<fieldset><legend>'+(target?'What happened?':'Were you able to finish?')+'</legend><div class="choices">'+
    (target?'':radio('outcome','done','I finished',true))+radio('outcome','stuck','I couldn’t finish',true)+
    radio('outcome','skipped',target?'I’d rather skip':'I skipped it',true)+'</div></fieldset>';
  return '<form autocomplete="off">'+heading+
    (task.target ? '' : '<p class="review-intro">All questions are required to continue.'+(preview?' <span>Preview answers aren’t saved.</span>':'')+'</p>')+
    scale('rating','How easy was it?','Very difficult','Very easy')+
    scale('confidence',prompts.confidence,'Not at all confident','Very confident')+
    '<div class="field"><label for="note">'+esc(prompts.note)+'</label>'+
    '<textarea id="note" name="note" rows="2" required maxlength="1200"'+(task.target ? '' : ' placeholder="A short answer is fine. Please leave out personal details."')+'></textarea></div>'+
    '<div class="row actions"><button type="button" class="quiet" id="back">Back to task</button>'+
    '<button type="submit">'+(target&&!reached?'Skip task':n===total?'Final feedback':'Next task')+arrow+'</button></div></form>';
}

export function finalMarkup(question, action='Finish study') {
  return '<section class="shell finish"><p class="kicker">Final feedback</p><h1>One last thought</h1>'+
    '<form autocomplete="off"><div class="field"><label for="feedback" class="lead">'+esc(question)+'</label>'+
    '<p class="hint" id="privacy">Optional · Please leave out names and other personal details.</p>'+
    '<textarea id="feedback" name="feedback" rows="5" maxlength="2400" aria-describedby="privacy"></textarea></div>'+
    '<button type="submit">'+esc(action)+arrow+'</button></form></section>';
}
