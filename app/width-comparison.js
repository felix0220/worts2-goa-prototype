// A temporary ruler. Values come only from a known chair and a person's entry.
// No extraction, fit score, write to a record, or automatic decision.
window.WORTS_WIDTHS = (() => {
  'use strict';
  const {esc} = FurnitureView;
  const format = new Intl.NumberFormat('en-CA',{maximumFractionDigits:3});
  const mm = value => {
    const s = String(value ?? '').trim();
    if (!/^(?:\d+|\d*\.\d{1,3})$/.test(s)) return null;
    const units = Math.round(Number(s) * 1000);
    return Number.isSafeInteger(units) && units > 0 ? units : null;
  };
  function options(request) {
    const facts = request.facts || request.snapshot || {};
    const proposed = request.proposals?.at(-1) || request.proposal;
    const requested = [...(facts.items || []), request.preferenceSnapshot, facts.inventoryPreferenceSnapshot,
      ...(facts.inventorySelections || []).map(l=>l.snapshot)];
    const proposal = proposed?.lines || proposed?.items || [];
    // Older work orders can point to an inventory ID without a snapshot.
    // Never treat the first unrelated sample chair as the requested one.
    const preferred = WORTS_INVENTORY.get(request.preference || facts.inventoryPreferenceId);
    const isChair = item => /\bchair(s)?\b/i.test([item?.kind,item?.name,item?.description].filter(Boolean).join(' '));
    if (![...requested,...proposal,preferred,{name:facts.item}].some(isChair)) return {chairs:[]};
    const seen = new Set(), choices = [];
    function add(items, source) {
      for (const item of items) {
        if (!isChair(item) || !mm(item.width)) continue;
        const name = String(item.name || item.kind || item.description);
        const key = JSON.stringify([item.id || name,mm(item.width)]);
        if (seen.has(key)) continue;
        seen.add(key);
        choices.push({name,width:mm(item.width),source:[source,item.id].filter(Boolean).join(' · ')});
      }
    }
    add(proposal,'Proposal');
    add(requested,'Request');
    if (!choices.length && preferred) add([preferred],'Inventory preference');
    const initial = choices.length === 1 ? '0' : '';
    add(WORTS_INVENTORY.items.filter(item=>item.type==='Recycled'),'Sample inventory');
    return {chairs:choices,initial};
  }
  const sourceLabel = chair => chair
    ? chair.source + ' · ' + format.format(chair.width/1000) + ' mm wide'
    : 'Choose the chair you want to compare.';
  const entry = () => `<div class="opening-measure">
    <div class="opening-inputs">
      <goa-form-item label="Room or desk"><goa-input data-room arialabel="Room or desk" width="100%" debounce="0"></goa-input></goa-form-item>
      <goa-form-item label="Opening (mm)"><goa-input type="number" data-opening min="0" step="any" arialabel="Opening (mm)" width="100%" debounce="0"></goa-input></goa-form-item>
      <goa-icon-button data-ruler="remove" hidden icon="trash" type="tertiary" arialabel="Remove opening"></goa-icon-button>
    </div>
    <output></output>
  </div>`;
  function render(request, forReply=false) {
    const {chairs,initial} = options(request);
    if (!chairs.length) return '';
    return `<goa-details heading="Compare chair widths" class="width-tool" maxwidth="100%" mt="s" mb="none">
      <div class="manual-width" data-chairs="${esc(JSON.stringify(chairs))}">
        <p>Enter the clear width under a desk. The difference alone cannot confirm fit.</p>
        <goa-form-item label="Chair">
          <goa-dropdown arialabel="Chair" data-chair width="100%" data-entry="${initial}" value="${initial}" placeholder="Choose a chair">
            ${chairs.map((item,i)=>`<goa-dropdown-item value="${i}" label="${esc(item.name)} · ${format.format(item.width/1000)} mm"></goa-dropdown-item>`).join('')}
          </goa-dropdown>
        </goa-form-item>
        <p class="chair-source">${esc(sourceLabel(chairs[initial]))}</p>
        <div class="width-entries">${entry()}</div>
        <div class="width-tools">
          <goa-button data-ruler="add" leadingicon="add" type="text" size="compact">Add opening</goa-button>
          ${forReply ? '<goa-button data-ruler="append" type="secondary" size="compact">Add widths to reply</goa-button>' : ''}
        </div>
        <p class="width-note" role="status">Temporary comparison.${forReply?' Only the openings you add to the reply will be shared.':''}</p>
      </div>
    </goa-details>`;
  }
  const value = field => field.dataset.entry ?? '';
  const rows = tool => [...tool.querySelectorAll('.opening-measure')];
  function update(tool) {
    const notice = tool.querySelector('.width-note');
    if (notice.dataset.hint) {
      notice.textContent = notice.dataset.hint;
      delete notice.dataset.hint;
    }
    const chairs = JSON.parse(tool.dataset.chairs);
    const chair = chairs[value(tool.querySelector('[data-chair]'))];
    const all = rows(tool);
    tool.querySelector('.chair-source').textContent = sourceLabel(chair);
    for (const row of all) {
      const room = value(row.querySelector('[data-room]')).trim();
      const amount = value(row.querySelector('[data-opening]'));
      const width = mm(amount);
      const difference = chair ? width - chair.width : null;
      const output = row.querySelector('output');
      const remove = row.querySelector('[data-ruler="remove"]');
      remove.hidden = all.length === 1;
      remove.setAttribute('arialabel','Remove opening' + (room ? ' for '+room : ''));
      const result = !amount ? '' : !width ? 'Enter a positive width in mm (up to 3 decimal places).' :
        !chair ? 'Choose a chair to see the difference.' :
        difference === 0 ? 'Same width as the chair' :
        'Opening is ' + format.format(Math.abs(difference)/1000) + ' mm ' + (difference > 0 ? 'wider' : 'narrower') + ' than the chair';
      const label = result && room ? room + ' · ' + result : result;
      if (output.textContent !== label) output.textContent = label;
    }
  }
  function addToReply(tool) {
    const notice = tool.querySelector('.width-note');
    notice.dataset.hint ??= notice.textContent;
    const openings = [];
    for (const row of rows(tool)) {
      const room = row.querySelector('[data-room]'), field = row.querySelector('[data-opening]');
      const name = value(room).trim(), units = mm(value(field));
      if (!name || !units) {
        notice.textContent = !name ? 'Name the room or desk before adding it to the reply.' : 'Enter a positive width for ' + name + '.';
        WORTS_UI.focusControl(!name ? room : field);
        return;
      }
      openings.push(name + ' · clear width ' + format.format(units/1000) + ' mm');
    }
    const reply = tool.closest('.reply-fields').querySelector('goa-textarea');
    const text = reply.dataset.currentValue ?? reply.value ?? '';
    const added = openings.filter(line=>!text.split('\n').includes(line));
    const next = [text,...new Set(added)].filter(Boolean).join('\n');
    if (next.length > 2000) {notice.textContent='Your reply would exceed 2,000 characters. Shorten it first.';return;}
    update(tool);
    reply.dataset.currentValue = next;
    reply.setAttribute('value',next);
    reply.dispatchEvent(new CustomEvent('_change',{detail:{name:reply.getAttribute('name'),value:next},bubbles:true,composed:true}));
    tool.closest('goa-details').setAttribute('open','false');
    reply.scrollIntoView({block:'nearest'});
    WORTS_UI.focusControl(reply);
  }
  document.addEventListener('input',event=>{
    if (event.target.matches?.('.reply-fields goa-textarea[name="reply"]'))
      event.target.dataset.currentValue = event.composedPath()[0].value;
  });
  for (const type of ['input','_input','_change']) document.addEventListener(type,event=>{
    const field = event.target.closest?.('[data-room],[data-opening],[data-chair]');
    const tool = field?.closest('.manual-width');
    if (!tool) return;
    const next = type==='input' ? event.composedPath()[0]?.value : event.detail?.value;
    if (next == null || (field.hasAttribute('data-chair') && next !== '' && !JSON.parse(tool.dataset.chairs)[next])) return;
    if (type !== 'input') event.stopPropagation();
    field.dataset.entry = String(next);
    tool.dataset.edited = 'true';
    update(tool);
  },true);
  document.addEventListener('_click', event=>{
    const action = event.target.closest?.('[data-ruler]');
    const tool = action?.closest('.manual-width');
    if (!tool) return;
    event.stopPropagation();
    const list = tool.querySelector('.width-entries');
    if (action.dataset.ruler === 'append') return addToReply(tool);
    if (action.dataset.ruler === 'add') {
      list.insertAdjacentHTML('beforeend',entry());
      update(tool);
      WORTS_UI.focusControl(list.lastElementChild.querySelector('[data-room]'));
    } else if (list.childElementCount > 1) {
      const row = action.closest('.opening-measure');
      const next = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      update(tool);
      WORTS_UI.focusControl(next.querySelector('[data-room]'));
    }
  },true);
  return Object.freeze({render});
})();
