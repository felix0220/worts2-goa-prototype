import {feedbackFor} from './feedback.js';
import {renderResults,metric,duration} from './results.js';
const $ = selector => document.querySelector(selector);
const main = $('main'), pick = $('#pick');
const esc = value => String(value).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let data, study, sessions, tab='setup', draft, toastTimer, request = 0;
function toast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent=message;
  $('#toast').hidden=false;
  toastTimer=setTimeout(()=>$('#toast').hidden=true,4000);
}
async function api(path,value) {
  const res = await fetch('/api/'+path, value ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)} : {});
  if (!res.ok) throw Error();
  return res.json();
}
function option(value, label, selected) {
  return '<option value="'+esc(value)+'" '+(value===selected?'selected':'')+'>'+esc(label)+'</option>';
}
const link = () => data.studyOrigin+'/s/'+study.slug;
const local = () => data.studyOrigin.startsWith('http://127.');
const preview = () => study.active ? '<a class="button secondary" target="_blank" rel="noopener" href="'+link()+'?preview=1">Preview ↗</a>' : '';
const goal = t => t.goal ? esc(data.events[t.goal]) : 'Self-report only';
const badge = (text,type='') => '<span class="pill '+type+'">'+esc(text)+'</span>';
function header() {
  return '<div class="top row between"><div><div class="row"><p class="kicker">PRISM · '+(study.slug==='pilot'?'Sample study':'Study '+study.slug.slice(0,6))+
    '</p>'+badge(study.active?'Open':'Paused',study.active?'':'off')+'</div><h1>'+esc(study.title)+'</h1></div><div class="row">'+
    preview()+'<button id="copy" '+(!study.active?'disabled':'')+'>'+(local()?'Copy local link':'Copy participant link')+'</button></div></div>'+
    '<nav class="tabs" aria-label="Study"><button id="setup" '+(tab==='setup'?'aria-current="page"':'')+'>Study setup</button>'+
    '<button id="results" '+(tab==='results'?'aria-current="page"':'')+'>Results ('+sessions.length+')</button><a class="demoLink" href="/demo">Simulated results</a></nav>';
}
function setup() {
  return '<div class="split"><div><section class="box"><div class="boxhead row between"><h2>Tasks</h2><button class="secondary" id="edit">Edit as new study</button></div>'+
    study.tasks.map((t,i)=>'<article class="task"><span class="number">'+(i+1)+'</span><div><h3>'+esc(t.name)+'</h3><p>'+esc(t.prompt)+'</p>'+
    '<p class="hint">Follow-up · '+esc(feedbackFor(t,'automatic').note)+'</p><p class="hint">Starts on '+esc(data.starts[t.start])+'<br><b>'+goal(t)+'</b></p></div></article>').join('')+
    '</section><section class="box pad"><h3>Final feedback</h3><p>'+esc(study.question)+'</p><p class="hint">Optional. Each task requires an ease rating, a confidence rating and a short response.</p></section></div>'+
    '<aside class="rail"><div class="box pad"><h2>'+(local()?'Local pilot':'Participant link')+'</h2><p>'+
    (local()?'This link works only on this Mac. Use Preview to rehearse without saving responses.':'Anyone with the link can take part while the study is open. Preview saves no responses.')+
    '</p><input readonly aria-label="Participant link" id="url" value="'+link()+'">'+
    '<button class="secondary" id="toggle">'+(study.active?'Pause new sessions':'Reopen study')+'</button></div>'+
    '<div class="box pad"><h2>What counts as success?</h2><p>The green line under each task shows the action we can observe. Participants won’t see it.</p>'+
    '<p>The Results tab separates observed actions from feedback. Reaching a screen can’t tell us what someone understood.</p>'+
    '<p class="hint">WORTS 2 · '+esc(study.revision.slice(0,7))+'</p></div></aside></div>';
}
function results() {
  if (sessions.length) return '<div id="research"></div>';
  return '<section class="box"><div class="boxhead row between"><h2>Responses</h2><button id="refresh" class="quiet">Refresh</button></div>'+
    '<div class="empty"><h2>No responses yet</h2><p>Preview sessions stay out of these totals.</p><a class="button" href="/demo">View simulated results</a> '+
    (study.active?'<a class="button secondary" target="_blank" rel="noopener" href="'+link()+'">Open participant link ↗</a>':'')+'</div></section>';
}
function download(format) {
  const rows = [['session','name','responsibility','started_utc','submitted','task','prompt','target','observed','outcome','elapsed_ms','first_hit_ms','ease','confidence','confidence_prompt','task_prompt','task_note','final_feedback','path','truncated','simulated']];
  for (const s of sessions) s.attempts.forEach((a,i)=>{
    const task=study.tasks[i];
    rows.push([s.code,s.profile?.name,s.profile?.responsibility,s.started,s.complete,i+1,task.prompt,task.goal,metric(a,task),a.outcome,a.ms ?? a.firstHit,a.firstHit,a.rating,a.confidence,
      a.confidence?feedbackFor(task,a.outcome).confidence:'',a.confidence?feedbackFor(task,a.outcome).note:'',a.note,s.feedback,
      a.path.map(e=>duration(e.ms)+' '+data.events[e.code]).join(' → '),!!a.truncated,!!data.simulated]);
  });
  const cell = v => {
    let text=String(v??'');
    if (/^[\s]*[=+\-@]/.test(text)) text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  };
  const value = format==='json' ? JSON.stringify({study,events:data.events,simulated:!!data.simulated,sessions},null,2) :
    '\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([value],{type:format==='json'?'application/json':'text/csv;charset=utf-8'}));
  a.download='PRISM-'+(data.simulated?'simulated-':'')+study.slug+'-'+new Date().toISOString().slice(0,10)+'.'+format;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function show(view) {
  tab = view;
  main.innerHTML = header() + (tab==='setup'?setup():results());
  $('#setup').onclick=()=>show('setup');
  $('#results').onclick=()=>load(study.slug,'results');
  $('#copy').onclick=async()=>{
    try {await navigator.clipboard.writeText(link());toast(local()?'Local link copied. It only opens on this Mac.':'Participant link copied.');}
    catch {show('setup');$('#url').select();toast('Select and copy the participant link.');}
  };
  if (tab==='setup') {
    $('#edit').onclick=()=>edit(true);
    $('#url').onclick=e=>e.target.select();
    $('#toggle').onclick=async e=>{
      const button=e.target;
      button.disabled=true;
      try {
        await api('study/'+study.slug+'/active',{active:!study.active});
        await load(study.slug);
      } catch {button.disabled=false;toast('Could not update the link. Try again.');}
    };
  } else {
    const refresh=()=>load(study.slug,'results');
    if (sessions.length) renderResults($('#research'),{...data,study,sessions},download,refresh);
    else $('#refresh').onclick=refresh;
  }
}
async function load(slug,view='setup') {
  const id=++request;
  try {
    const fetched=await api('team');
    const selected=fetched.studies.find(s=>s.slug===slug) || fetched.studies[0];
    const responses=await api('study/'+selected.slug+'/sessions');
    if (id!==request) return;
    data=fetched;study=selected;sessions=responses;
    pick.innerHTML=data.studies.map(s=>option(s.slug,s.title+' · '+s.slug.slice(0,6),study.slug)).join('');
    history.replaceState(null,'','#'+study.slug);
    pick.disabled=$('#new').disabled=false;
    show(view);
  } catch {
    if (!data) main.innerHTML='<p class="loading">Unable to load the workspace. Reload this page to retry.</p>';
    else toast('Couldn’t refresh the study. Check the server.');
  }
}
function edit(copy) {
  request++;
  pick.disabled=$('#new').disabled=true;
  draft=copy?structuredClone(study):{title:'',question:study.question,tasks:[]};
  if (copy) draft.title=(draft.title+' (copy)').slice(0,75);
  main.innerHTML='<form class="editor"><div class="top"><p class="kicker">Study builder</p><h1>New study</h1></div>'+
    '<section class="box pad"><label for="title">Study title</label><input id="title" maxlength="75" required value="'+esc(draft.title)+'">'+
    '<p class="hint">Visible to participants. A new link keeps these responses separate.</p></section>'+
    '<section class="box"><div class="boxhead"><h2>Tasks</h2><p class="hint">Keep the action and demo record consistent with the target. Choose open exploration if the goal is subjective.</p></div>'+
    '<div id="tasks"></div><div class="add row"><select id="template" aria-label="Task template">'+data.templates.map(t=>option(t.key,t.name)).join('')+'</select>'+
    '<button type="button" class="secondary" id="add">Add task</button></div></section>'+
    '<section class="box pad"><label for="question">Final feedback question</label><textarea id="question" required maxlength="280">'+esc(draft.question)+'</textarea></section>'+
    '<div class="row between save"><button type="button" class="quiet" id="cancel">Cancel</button><button type="submit" id="save">'+(local()?'Create local link':'Create study link')+'</button></div></form>';
  $('#add').onclick=()=>{
    draft.tasks.push({...data.templates.find(t=>t.key===$('#template').value)});
    renderTasks(draft.tasks.length-1);
  };
  $('#cancel').onclick=()=>load(study.slug);
  $('form').onsubmit=async e=>{
    e.preventDefault();
    const btn=$('#save');
    if (btn.disabled) return;
    const empty=[...main.querySelectorAll('textarea,input')].find(el=>!el.value.trim());
    if (empty) {empty.focus();toast('Enter text before continuing.');return;}
    const payload={title:$('#title').value,question:$('#question').value,tasks:draft.tasks};
    btn.disabled=true;
    try {
      const result=await api('studies',payload);
      await load(result.slug);
      window.scrollTo(0,0);
      toast('Study created. Preview the tasks before sharing.');
    } catch {btn.disabled=false;toast('Could not create the link. Try again.');}
  };
  renderTasks();
  $('#title').focus();
}
function renderTasks(focus) {
  const tasks=draft.tasks;
  $('#tasks').innerHTML=tasks.map((t,i)=>'<div class="task"><div class="row"><span class="number">'+(i+1)+'</span><strong>'+esc(t.name)+'</strong><div class="row tools">'+
    ['Up','Down','Remove'].map((label,k)=>'<button type="button" class="quiet" data-move="'+k+'" data-at="'+i+'" '+((!k&&!i)||(k===1&&i===tasks.length-1)?'disabled':'')+'>'+label+'</button>').join('')+'</div></div>'+
    (t.goal?'<p class="hint">Starts on '+esc(data.starts[t.start])+' · Target <b>'+goal(t)+'</b></p>':
    '<label for="start'+i+'">Start screen</label><select id="start'+i+'">'+Object.entries(data.starts).map(([v,l])=>option(v,l,t.start)).join('')+'</select>')+
    '<label for="prompt'+i+'">Task instructions</label><textarea id="prompt'+i+'" required maxlength="420">'+esc(t.prompt)+'</textarea>'+
    '<label for="followUp'+i+'">Required written follow-up</label><textarea id="followUp'+i+'" rows="2" maxlength="240" required>'+esc(feedbackFor(t,'done').note)+'</textarea></div>').join('')||
    '<p class="empty">Add a task below to begin.</p>';
  tasks.forEach((t,i)=>{
    t.followUp=$('#followUp'+i).value;
    $('#followUp'+i).oninput=e=>t.followUp=e.target.value;
    $('#prompt'+i).oninput=e=>t.prompt=e.target.value;
    if (!t.goal) $('#start'+i).onchange=e=>t.start=e.target.value;
  });
  $('#tasks').querySelectorAll('button').forEach(btn=>btn.onclick=()=>{
    const {at,move}=btn.dataset, i=Number(at), dest=i+(move==='0'?-1:1);
    if (move==='2') {
      if (!confirm('Remove this task from the new study?')) return;
      tasks.splice(i,1);renderTasks();return;
    }
    [tasks[i],tasks[dest]]=[tasks[dest],tasks[i]];
    renderTasks(dest);
  });
  $('#add').disabled=tasks.length>=8;
  $('#save').disabled=!tasks.length;
  if (focus!==undefined) $('#prompt'+focus).focus();
}
pick.onchange=()=>load(pick.value);
$('#new').onclick=()=>edit(false);
$('#new').disabled=true;
if (location.pathname==='/demo') {
  document.title='Simulated results · PRISM';
  document.body.classList.add('demo');
  $('header .wrap').innerHTML='<div class="brand"><img src="/mark.svg" alt="">Team DART<span>PRISM research</span></div>'+
    '<div class="demoTools"><span class="pill warn">Simulated data</span><a href="/">Study workspace</a></div>';
  try {
    data=await api('demo');
    ({study,sessions}=data);
    renderResults(main,data,download);
  } catch (e) {
    console.error(e);
    main.innerHTML='<p class="loading">Unable to load simulated results. Reload this page to retry.</p>';
  }
} else load(location.hash.slice(1));
