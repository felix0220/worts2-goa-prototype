/* Request Details is one form. Compact sections only after the user moves on.
 * Keep the original controls mounted so editing, validation and draft saves agree. */
window.WORTS_DETAILS = (() => {
  'use strict';
  const summaries = {
    requester: d => [d.name, d.ministry],
    location: d => [d.building, d.floor],
    contacts: d => [d.site, d.sitePhone],
    classification: d => [d.subtype, d.priority, d.funding, d.budgetStatus],
    furniture(d) {
      const lines = WORTS_INVENTORY.held(d);
      const items = lines ? lines.map(l => l.quantity + ' × ' + l.snapshot.name) : [d.quantity + ' × ' + d.item];
      if (WORTS_INTAKE.hasBoth(d)) items.push(d.newQuantity + ' × ' + d.newItem + ' (new)');
      return items;
    }
  };
  let dispose;
  // Defaults remain editable. Store no second copy of the user's answers.
  function preview(section, keys, lines, label) {
    const fields = section.querySelector('.fields');
    const prior = fields.querySelector('.answer-preview');
    prior?.remove();
    const inputs = keys.map(key => fields.querySelector(`[data-field="${key}"]`));
    for (const field of inputs) field.hidden = false;
    if (!lines.every(Boolean)) return;
    const display = document.createElement('div');
    display.className = 'answer-preview full';
    const description = document.createElement('div');
    lines.forEach((text,i)=>{
      const line = document.createElement(i ? 'span' : 'strong');
      line.textContent = text;
      description.append(line);
    });
    const button = document.createElement('goa-button');
    button.setAttribute('type','text');
    button.setAttribute('size','compact');
    button.textContent = label;
    const show = () => {
      display.remove();
      inputs.forEach(field => field.hidden=false);
    };
    display.addEventListener('edit-answers',show);
    button.addEventListener('_click',()=>{
      show();
      inputs[0].scrollIntoView({block:'nearest'});
      window.WORTS_UI.focusControl(inputs[0].querySelector('goa-input,goa-dropdown'));
    });
    display.append(description,button);
    inputs[0].before(display);
    for (const field of inputs) field.hidden = true;
  }
  function address(d) {
    const location = document.querySelector('#sec-location');
    if (!location) return;
    const keys = ['building','city','address','postal'];
    if (!d.facility && !keys.some(key=>d[key])) {
      location.querySelector('.answer-preview')?.remove();
      for (const key of keys) location.querySelector(`[data-field="${key}"]`).hidden = true;
      return;
    }
    const line = d.address && d.city && d.postal ? [d.address,d.city,d.postal].join(', ') : '';
    preview(location,keys,[d.building,line],'Edit address');
  }
  function reveal(el) {
    if (el?.closest('[data-field][hidden]')) el.closest('.fields')?.querySelector('.answer-preview')?.dispatchEvent(new Event('edit-answers'));
    const section = el?.closest('.form-section[data-complete-summary]');
    if (!section) return;
    section.querySelector('.form-section-body').hidden = false;
    section.querySelector('.details-edit').hidden = true;
    section.querySelector('.details-saved').remove();
    section.removeAttribute('data-complete-summary');
  }
  function fold(section, draft) {
    const topic = section.dataset.topic;
    const text = summaries[topic]?.(draft).filter(Boolean).join(' · ');
    if (!text) return;
    const head = section.querySelector('.form-section-head');
    const body = section.querySelector('.form-section-body');
    body.id = 'fields-' + topic;
    const saved = document.createElement('span');
    saved.className = 'details-saved';
    saved.textContent = text;
    const edit = head.querySelector('.details-edit') || document.createElement('goa-button');
    edit.className = 'details-edit';
    edit.setAttribute('type', 'text');
    edit.setAttribute('size', 'compact');
    edit.setAttribute('arialabel', 'Edit ' + head.querySelector('#heading-' + topic).textContent.trim());
    edit.setAttribute('aria-controls', body.id);
    edit.textContent = 'Edit';
    edit.hidden = false;
    head.append(saved, edit);
    section.dataset.completeSummary = '';
    body.hidden = true;
  }

  function bind({root, form, draft, errors}) {
    dispose?.();
    if (!form) return;
    const sections = [...form.querySelectorAll('.form-section[data-topic]')];
    const controller = new AbortController();
    const {signal} = controller;
    const passive = {passive:true, signal};
    let timer, gesture, focusFrame;
    const distance = el => el.getBoundingClientRect().top - root.getBoundingClientRect().top;
    const inset = () => matchMedia('(max-width:623px)').matches ? 84 : 20;
    function compactBefore(anchor, scrolling = false) {
      const position = distance(anchor);
      const invalid = new Set(errors().map(([key]) => key));
      const data = draft();
      for (const section of sections) {
        if (section === anchor) break;
        if (section.hasAttribute('data-complete-summary')) continue;
        // A wheel gesture can leave focus on the last answer. Never hide
        // a visible control or move the caret while the user is typing.
        const focus = document.activeElement;
        const ownsFocus = section.contains(focus);
        if (ownsFocus && (!scrolling || focus.getBoundingClientRect().bottom > root.getBoundingClientRect().top)) continue;
        if (section.querySelector('[error="true"],[aria-invalid="true"]')) continue;
        if ([...section.querySelectorAll('[data-field]')].some(el => invalid.has(el.dataset.field))) continue;
        if (section.dataset.topic === 'furniture' && [...invalid].some(key => key.startsWith('inventoryQuantity-'))) continue;
        // A purely optional group with no answers is not a completed task.
        if (section.dataset.topic === 'classification' && ![data.priority,data.reason,data.existing,data.space,data.funding,data.budgetAmount].some(Boolean)) continue;
        if (!summaries[section.dataset.topic]) continue;
        if (ownsFocus) {
          const heading = anchor.querySelector('[id^="heading-"]');
          heading?.focus({preventScroll:true});
          if (section.contains(document.activeElement)) continue;
        }
        fold(section, data);
      }
      // Preserve the reading position even when several sections have just closed.
      const delta = distance(anchor) - position;
      if (Math.abs(delta) > .5) root.scrollTop += delta;
    }
    function stop() {
      clearTimeout(timer);
      gesture = null;
    }
    function edit(section) {
      stop();
      reveal(section);
      const heading = section.querySelector('[id^="heading-"]');
      heading.focus({preventScroll:true});
      section.scrollIntoView({block:'start',behavior:'instant'});
    }
    form.addEventListener('_click', event => {
      if (event.target.matches('.details-edit')) edit(event.target.closest('.form-section'));
    }, {signal});

    function settle() {
      if (!gesture || !form.isConnected) return;
      const travel = root.scrollTop - gesture.start;
      stop();
      if (Math.abs(travel) < 5) return;
      const margin = inset();
      const visible = sections.filter(s => !s.hasAttribute('data-complete-summary'));
      const line = margin + (root.clientHeight - margin) * .32;
      const current = visible.findLast(s => distance(s) <= line);
      if (current && travel > 0) compactBefore(current, true);
      // Never hijack wheel input. Finish the last few pixels near a section
      // boundary. Leave room to read a long inventory or a previous summary.
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const near = Math.min(136, root.clientHeight * .18);
      const offsets = visible.filter(s=>!s.hasAttribute('data-complete-summary')).map(s => distance(s) - margin)
        .filter(n => Math.abs(n) <= near && (n * travel > 0 || Math.abs(n) < 26))
        .sort((a,b) => Math.abs(a) - Math.abs(b));
      const offset = offsets[0];
      if (offset && Math.abs(offset) >= 2 && Math.abs(offset) < Math.abs(travel) * 1.5) {
        root.scrollBy({top:offset, behavior:'smooth'});
      }
    }
    function schedule() {
      if (!gesture) return;
      clearTimeout(timer);
      timer = setTimeout(settle, 160);
    }
    function start(event) {
      if (event.ctrlKey || event.composedPath().some(node => node.matches?.('goa-dropdown,goa-calendar,goa-date-picker,textarea,dialog,[role="dialog"],.inventory-tray'))) return;
      if (!gesture) gesture = {start:root.scrollTop};
      schedule();
    }
    form.addEventListener('wheel', start, passive);
    form.addEventListener('touchmove', start, passive);
    root.addEventListener('scroll', schedule, passive);
    form.addEventListener('focusin', event => {
      stop();
      const section = event.target.closest('.form-section');
      if (!section || section.hasAttribute('data-complete-summary')) return;
      cancelAnimationFrame(focusFrame);
      focusFrame = requestAnimationFrame(() => {
        if (section.contains(document.activeElement) && distance(section) < root.clientHeight) compactBefore(section);
      });
    }, {signal});
    const data = draft();
    const keys = ['ministry','name','email','phone'];
    if (keys.every(k => data[k]) && errors().every(([k])=>!keys.includes(k))) {
      fold(form.querySelector('#sec-requester'), data);
    }
    address(data);
    dispose = () => {stop(); cancelAnimationFrame(focusFrame); controller.abort();};
  }
  return {bind, reveal, address};
})();
