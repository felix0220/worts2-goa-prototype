// Runs only inside the study's copy of the requester page.
(() => {
  const emit = code => window.frameElement?.dispatchEvent(new CustomEvent('observe',{detail:code}));
  document.addEventListener('click', e => {
    const path = e.composedPath();
    const match = selector => path.find(el=>el.matches?.(selector));
    const stat = match('[data-dashboard-jump]')?.dataset.dashboardJump;
    if (['active','closed','drafts','attention'].includes(stat)) emit(stat);
    else if (match('[data-workspace-result]')) emit('result');
    else if (match('[data-process-open]')) emit('milestone');
    else if (match('goa-dropdown,goa-checkbox') && ['requests','dashboard'].includes(document.querySelector('#main')?.dataset.routePage)) emit('filter');
  },true);
})();
