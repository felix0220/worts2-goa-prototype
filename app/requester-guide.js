(() => {
  'use strict';
  if (window.WORTS_FRC) return;

  const steps = [
    {selector:'.dashboard-greeting [data-action="create"]',title:'Start a work order',body:'Use Create Work Order to make a request for yourself or someone else.'},
    {selector:'[data-dashboard-jump="drafts"]',title:'Continue a draft',body:'Open Drafts to pick up an unfinished request where you left off.'},
    {selector:'#workspace-search',title:'Find a work order',body:'Search by reference number, title or location.'},
    {selector:'#dashboard-orders [data-dashboard-record] a, #dashboard-orders-heading',title:'Check progress',body:'Under Your work orders, open a request to see its status and latest activity.'},
    {selector:'[data-dashboard-jump="attention"]',title:'See what needs your response',body:'Open Needs your attention to find requests waiting for your reply.'}
  ];
  const $ = s => document.querySelector(s);
  const card = $('#f17-guide'), home = $('#f17-home'), main = $('#main'), menu = $('goa-work-side-menu');
  const {autoUpdate, computePosition, offset, flip, shift, hide} = window.FloatingUIDOM;
  const shown = new Set();
  let disconnect = null, revision = 0, focusOnPlacement = false;
  const waiting = new Set();
  let index = -1, anchor = null, entered = false, replay = false, menuWasOpen = null, frame = 0;
  const waitingForSize = new ResizeObserver(schedule);
  const accountKey = 'prism.requests.intro.' + window.WORTS_PRODUCT_AUTH.profile.email;
  const moduleKey = accountKey + '.session';
  try { entered = sessionStorage.getItem(moduleKey) === 'open'; } catch {}
  const signedIn = () => document.documentElement.dataset.demoAuth === 'in';
  function seen(){
    try{return shown.has(accountKey) || localStorage.getItem(accountKey)==='1'}catch{return shown.has(accountKey)}
  }
  function remember(){
    shown.add(accountKey);
    try{localStorage.setItem(accountKey,'1')}catch{}
  }
  function visible(el){
    const r=el.getBoundingClientRect();
    return r.width>0 && r.height>0 && getComputedStyle(el).visibility!=='hidden';
  }
  function target(){
    const nodes=[...document.querySelectorAll(steps[index].selector)].filter(visible);
    if(index===3)return nodes.find(n=>n.tagName==='A')||nodes[0];
    return nodes[0];
  }
  function release(){
    revision++;
    waitingForSize.disconnect();waiting.clear();
    disconnect?.();
    disconnect=null;
    if(!anchor)return;
    anchor.removeAttribute('data-f17-target');
    const ids=(anchor.getAttribute('aria-describedby')||'').split(' ').filter(id=>id && id!=='f17-body');
    if(ids.length)anchor.setAttribute('aria-describedby',ids.join(' '));else anchor.removeAttribute('aria-describedby');
    anchor=null;
  }
  function setAnchor(node){
    if(anchor===node)return;
    release();
    anchor=node;
    anchor.setAttribute('data-f17-target','');
    anchor.setAttribute('aria-describedby',[anchor.getAttribute('aria-describedby'),'f17-body'].filter(Boolean).join(' '));
  }
  function restoreMenu(){
    if(menuWasOpen!==null){menu.open=menuWasOpen;menuWasOpen=null}
  }
  function stop(restoreFocus=false){
    const previous=anchor;
    index=-1;focusOnPlacement=false;card.hidden=true;release();restoreMenu();
    if(restoreFocus && previous?.isConnected && visible(previous))window.WORTS_UI.focusControl(previous);
    else if(restoreFocus)main.focus({preventScroll:true});
  }
  async function place(node){
    if(index<0 || anchor!==node)return;
    const request=++revision;
    const {x,y,middlewareData}=await computePosition(node,card,{
      strategy:'fixed',
      placement:index===2 && !matchMedia('(max-width: 623px)').matches?'right-start':'bottom-start',
      middleware:[offset(10),flip({padding:12,fallbackAxisSideDirection:'end'}),shift({padding:12}),hide()]
    });
    if(request!==revision || !node.isConnected || node!==anchor)return;
    card.style.left=x+'px';
    card.style.top=y+'px';
    const clipped=middlewareData.hide.referenceHidden;
    card.style.visibility=clipped?'hidden':'visible';
    if(!clipped && focusOnPlacement){
      focusOnPlacement=false;
      card.focus({preventScroll:true});
    }
  }
  function bindTarget(){
    frame=0;
    if(index<0 || card.hidden)return;
    const node=target();
    if(!node){
      if(anchor)release();
      card.style.visibility='hidden';
      for(const candidate of document.querySelectorAll(steps[index].selector)){
        if(!waiting.has(candidate)){waiting.add(candidate);waitingForSize.observe(candidate)}
      }
      return;
    }
    if(anchor===node){place(node);return}
    setAnchor(node);
    disconnect=autoUpdate(node,card,()=>place(node),{animationFrame:index===2});
  }
  function schedule(){if(index>=0 && !frame)frame=requestAnimationFrame(bindTarget)}
  function move(next){
    if(next<0 || next>=steps.length)return;
    release();
    index=next;
    if(next===2){if(menuWasOpen===null)menuWasOpen=Boolean(menu.open);menu.open=true}else restoreMenu();
    card.style.visibility='hidden';
    const s=steps[next];
    $('#f17-step').textContent='Step '+(next+1)+' of '+steps.length;
    $('#f17-title').textContent=s.title;
    $('#f17-body').textContent=s.body;
    $('#f17-back').style.display=next===0?'none':'';
    $('#f17-next').hidden=next===steps.length-1;
    $('#f17-done').hidden=next!==steps.length-1;
    requestAnimationFrame(()=>{
      if(index!==next)return;
      const node=target();
      if(node)node.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
      card.hidden=false;focusOnPlacement=true;bindTarget();
    });
  }
  function sync(){
    // A request action link already specifies where the requester wants to go.
    if(signedIn() && !entered && main.dataset.requestAction){enterWorkspace();return}
    const showHome=signedIn()&&!entered;
    home.hidden=!showHome;document.documentElement.toggleAttribute('data-f17-home',showHome);
    if(!signedIn()){
      if(entered){try{sessionStorage.removeItem(moduleKey)}catch{}}
      entered=false;replay=false;stop();return;
    }
    if(showHome){document.title='PRISM home';stop();return}
    if(!main.querySelector('.dashboard-page')){stop();return}
    if(index<0 && (replay||!seen())){replay=false;remember();move(0)}
    else if(index>=0)schedule();
  }
  function enterWorkspace(){
    entered=true;
    try{sessionStorage.setItem(moduleKey,'open')}catch{}
    if(!location.hash)location.hash='/dashboard';
    sync();
    if(index<0)main.focus({preventScroll:true});
  }
  document.addEventListener('_click',e=>{
    switch(e.target.id){
      case 'f17-enter': enterWorkspace();break;
      case 'f17-replay': replay=true;location.hash='/dashboard';break;
      case 'f17-next': if(index>=0)move(index+1);break;
      case 'f17-done': if(index===steps.length-1)stop(true);break;
      case 'f17-back': if(index>0)move(index-1);break;
      case 'f17-skip': stop(true);break;
    }
  });
  document.addEventListener('click',e=>{
    if(index<0||e.composedPath().includes(card))return;
    if(e.composedPath().some(n=>n instanceof Element && n.matches('button,a,goa-button,goa-work-side-menu-item')))stop();
  },true);
  document.addEventListener('keydown',e=>{
    if(index>=0 && e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();stop(true)}
  },true);
  new MutationObserver(sync).observe(main,{childList:true});
  new MutationObserver(()=>{sync();if(!home.hidden)$('#f17-home-title').focus({preventScroll:true})})
    .observe(document.documentElement,{attributes:true,attributeFilter:['data-demo-auth']});
  new MutationObserver(schedule).observe(main,{childList:true,subtree:true});
  window.addEventListener('resize',schedule);
  window.addEventListener('hashchange',sync);
  sync();
})();
