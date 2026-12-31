(() => {
  'use strict';

  if (window.WORTS_FRC) return;

  const demo = window.FurnitureDemo;
  const view = window.FurnitureView;
  const product = window.WORTS_PRODUCT;
  const main = document.querySelector('#main');
  const sampleRef = 'LOCAL-CHAIR14';
  const { esc, button, badge, messageField, errorSlot } = view;
  let scheduled = false;

  function installSampleDraft() {
    const raw = localStorage.getItem(product.key);
    if (!raw) return;
    const state = JSON.parse(raw);
    if (state.records[sampleRef]) return;
    const saved = product.fresh();
    const date = new Date();
    date.setDate(date.getDate() + 120);
    saved.draft = {
      ...state.records['PR-2026-1027'].order.snapshot,
      category: 'Furniture', subtype: 'Recycle', item: 'Task chair', quantity: '14',
      title: 'Fourteen task chairs – second floor', description: 'Replace the task chairs in the west office.',
      preference: 'Prefer recycled where suitable',
      preferenceNote: 'Consider new chairs for any balance if recycled stock is limited.',
      date: date.toISOString().slice(0, 10), files: [], step: 2, maxStep: 2, completedSteps: [1]
    };
    saved.saved = new Date().toISOString();
    state.records[sampleRef] = saved;
    state.checkpoints[sampleRef] = JSON.parse(JSON.stringify(saved.draft));
    localStorage.setItem(product.key, JSON.stringify(state));
  }

  const draftState = () => window.WORTS_DRAFT_INVENTORY?.current() || product.initial().draft;
  const selections = (draft=draftState()) => window.WORTS_INVENTORY.selections(draft,demo.get().preferences[product.ref]||'');
  const quantityFor = (item,draft) => {
    const lines=selections(draft).filter(l=>l.snapshot.kind===item.kind);
    return lines.length?lines.reduce((n,l)=>n+(Number(l.quantity)||0),0):(!Array.isArray(draft.inventorySelections)&&draft.item===item.kind?Number(draft.quantity)||1:1);
  };
  const catalogueStates = new Map();
  // Nothing is listed until the requester searches or picks a category ("browse" is idle).
  const inventoryDefaults = () => ({ query: '', group: '', all: false, condition: '', availability: '', sort: 'name', layout: 'grid' });
  function catalogueState() {
    if (!catalogueStates.has(product.ref)) catalogueStates.set(product.ref, inventoryDefaults());
    return catalogueStates.get(product.ref);
  }
  const GROUPS = [['seating','Seating',/chair|seat|stool|sofa|bench/i],['desks','Desks and workstations',/desk|workstation/i],['tables','Tables',/table/i],['storage','Storage',/cabinet|storage|shel|file|locker/i]];
  const groupOf = kind => (GROUPS.find(([, , pattern]) => pattern.test(kind)) || ['other'])[0];
  const groupLabel = id => (GROUPS.find(([key]) => key === id) || [, 'Other'])[1];
  const recycled = () => demo.inventory.filter(item => item.type === 'Recycled');
  const isSearching = s => Boolean(s.query.trim() || s.group || s.all);
  const control = (label, key, choices, value) => `<goa-form-item label="${label}"><goa-dropdown data-catalogue-filter="${key}" name="catalogue-${key}" value="${esc(value)}" width="100%" arialabel="${label}">${choices.map(([v,l])=>`<goa-dropdown-item value="${esc(v)}" label="${esc(l)}"></goa-dropdown-item>`).join('')}</goa-dropdown></goa-form-item>`;
  const catalogueButton = (label, action, value = '', type = 'tertiary') => `<goa-button type="${type}" size="compact" data-catalogue-action="${action}" data-value="${esc(value)}">${label}</goa-button>`;
  function inventoryMarkup(draft) {
    const s = catalogueState();
    const present = new Set(recycled().map(item => groupOf(item.kind)));
    const groups = [...GROUPS.map(([id]) => id), 'other'].filter(id => present.has(id));
    const chip = (id, label) => `<button type="button" class="catalogue-group" data-catalogue-group="${id}" aria-pressed="false"><span>${esc(label)}</span>${id === '*' ? '' : '<span class="catalogue-group-count" data-group-count></span>'}</button>`;
    return `<div class="catalogue-heading"><h3>Recycled furniture</h3>${badge('No charge', 'success')}</div><p class="furniture-meta catalogue-intro">Search or choose a category. The furniture team confirms availability.</p><div data-catalogue-legacy></div><div class="request-inventory-browser"><div class="catalogue-search-bar" role="search" aria-label="Recycled furniture"><goa-form-item class="catalogue-search" label="Search recycled furniture"><goa-input data-catalogue-filter="query" name="catalogue-query" type="search" leadingicon="search" placeholder="Name, ID or material" value="${esc(s.query)}" width="100%" debounce="150" arialabel="Search recycled furniture"></goa-input></goa-form-item></div><div class="catalogue-browse" role="group" aria-labelledby="catalogue-browse-label"><div class="catalogue-browse-head"><p class="catalogue-browse-label" id="catalogue-browse-label">Categories</p><button type="button" class="catalogue-all" data-catalogue-group="*" aria-pressed="false">View all items</button></div><div class="catalogue-groups">${groups.map(id => chip(id, groupLabel(id))).join('')}</div></div><p class="process-visually-hidden" role="status" aria-live="polite" data-catalogue-live></p><div class="catalogue-active" data-catalogue-active hidden><div class="catalogue-refine">${control('Condition','condition',[['','Any condition'],['Good','Good'],['Fair','Fair']],s.condition)}${control('Sample availability','availability',[['','Any quantity'],['enough','Enough for your quantity'],['available','In sample stock']],s.availability)}${control('Sort by','sort',[['name','Name: A–Z'],['stock','Most available'],['width','Width: smallest first']],s.sort)}</div><div class="catalogue-active-filters" data-catalogue-chips aria-label="Active filters"></div><div class="catalogue-results-toolbar"><p class="catalogue-result-count" data-catalogue-count></p><div class="catalogue-view"><span>View</span><goa-radio-group data-catalogue-filter="layout" name="catalogue-layout" orientation="horizontal" size="compact" value="${s.layout}" arialabel="Inventory view"><goa-radio-item value="grid" label="Grid"></goa-radio-item><goa-radio-item value="list" label="List"></goa-radio-item></goa-radio-group></div></div><div class="furniture-inventory-grid catalogue-results" data-catalogue-results></div></div><p class="catalogue-source-note furniture-meta">Sample inventory and illustrative photos · No live SnapTracker connection.</p></div><div class="catalogue-cart" data-catalogue-selection id="inventory-selection-cart" tabindex="-1"></div>${errorSlot()}`;
  }
  // `ignoreGroup` gives the facet counts: what each category would show for the current search and filters.
  function matchingInventory(draft, ignoreGroup = false) {
    const s = catalogueState(), terms = s.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return recycled().filter(item => (ignoreGroup || !s.group || groupOf(item.kind) === s.group) && (!s.condition || item.condition === s.condition) && terms.every(term => [item.id,item.name,item.kind,item.upholstery,item.note].join(' ').toLowerCase().includes(term)) && (s.availability !== 'enough' || (item.stock>=quantityFor(item,draft))) && (s.availability !== 'available' || item.stock>0)).sort((a,b)=>s.sort==='stock'?b.stock-a.stock||a.name.localeCompare(b.name):s.sort==='width'?a.width-b.width||a.name.localeCompare(b.name):a.name.localeCompare(b.name));
  }
  function inventoryCard(item, selected, draft) {
    const action = cardAction(item, selected, draft);
    const src = esc(item.image?.src || ('assets/' + item.photo + '.jpg')), drawing = item.image?.style === 'illustration';
    const mm = n => Number(n).toLocaleString('en-CA');
    const stock = item.stock > 0 ? `${item.stock} in sample stock` : 'Not in sample stock';
    // One scannable card: picture, what it is, the two facts people compare (size, condition and stock), one action.
    return `<article class="furniture-card furniture-inventory-card catalogue-product${action.key.startsWith('chosen')?' is-selected':''}" data-inventory-id="${esc(item.id)}" aria-labelledby="product-${esc(item.id)}"><a class="catalogue-product-media" href="${src}" target="_blank" rel="noopener" aria-haspopup="dialog" aria-label="View photos and specifications for ${esc(item.name)}"><img src="${src}" width="1600" height="800" loading="lazy" decoding="async" alt="${esc(item.image?.alt || item.name + ', front view, side view and close-up')}">${drawing?'<span class="catalogue-product-tag">Drawing</span>':''}</a><div class="catalogue-product-body"><div class="catalogue-product-eyebrow">${esc(item.kind)} · ${esc(item.id)}</div><h4 id="product-${esc(item.id)}">${esc(item.name)}</h4><div class="catalogue-product-size"><strong>${mm(item.width)} × ${mm(item.depth)} mm</strong> <span>W × D</span></div><div class="catalogue-product-meta"><span class="catalogue-condition is-${esc(String(item.condition).toLowerCase())}">${esc(item.condition)} condition</span><span aria-hidden="true"> · </span><span>${stock}</span></div><goa-details heading="Specifications">${view.specs(item)}</goa-details></div><div class="catalogue-product-footer" data-state="${action.key}">${action.html}</div></article>`;
  }
  // One editor for both grid and list. Only applying a valid quantity changes the draft.
  main.addEventListener('click', event => {
    const trigger = event.target.closest?.('.catalogue-product-media');
    const inventory = window.WORTS_DRAFT_INVENTORY;
    if (!trigger || !inventory?.enabled() || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const id = trigger.closest('[data-inventory-id]').dataset.inventoryId;
    const ref = product.ref, item = demo.asset(id), line = selections().find(l=>l.id===id);
    if (!item) return;
    event.preventDefault();
    if (main.querySelector('#inventory-detail')) return;
    const draft = draftState();
    let amount = line?.quantity ?? (!selections().length && !Array.isArray(draft.inventorySelections) && wholeQuantity(draft.quantity) ? String(draft.quantity) : '1');
    const panel = document.createElement('goa-drawer');
    panel.id = 'inventory-detail';
    panel.className = 'product-height-drawer furniture-bridge';
    panel.setAttribute('heading',item.name);
    panel.setAttribute('maxsize','36rem');
    panel.setAttribute('position','right');
    panel.innerHTML = `<div class="inventory-detail">
      <div class="inventory-stock"><span>${esc(item.id)} · ${esc(item.stock)} in sample stock</span>${badge('No charge','success')}</div>
      ${view.photo(item)}
      <goa-form-item label="Quantity" requirement="required">
        <goa-input type="number" min="1" step="1" debounce="0" arialabel="Quantity" width="100%" value="${esc(amount)}"></goa-input>
      </goa-form-item>
      <div role="status"></div>
      ${view.specs(item)}
    </div>
    <goa-button-group slot="actions" alignment="end" class="product-action-group">
      <goa-button type="secondary">Cancel</goa-button>
      <goa-button type="primary" data-apply>${line?'Update quantity':'Add to list'}</goa-button>
    </goa-button-group>`;
    const field = panel.querySelector('goa-form-item'), input = panel.querySelector('goa-input');
    const warn = () => {
      panel.querySelector('[role="status"]').textContent = wholeQuantity(amount) && Number(amount) > item.stock
        ? 'Above sample stock of ' + item.stock + '. Your quantity will be kept.' : '';
    };
    const close = () => {
      panel.removeAttribute('open');
      panel.remove();
      const focus = trigger.isConnected ? trigger : main.querySelector('.catalogue-cart');
      focus?.focus({preventScroll:true});
      focus?.scrollIntoView({block:'nearest'});
    };
    const apply = () => {
      try {
        if (!wholeQuantity(amount) || !Number.isSafeInteger(Number(amount))) throw new Error('Enter a whole number greater than zero.');
        if (line) inventory.quantity(ref,id,amount);
        else inventory.select(ref,id,amount);
        if (catalogueState().undo?.line.id === id) catalogueState().undo = null;
        refresh();
        close();
        announce(item.name + ', quantity ' + amount);
      } catch (error) {
        field.setAttribute('error',error.message);
        input.setAttribute('error','true');
        window.WORTS_UI.focusControl(input);
      }
    };
    for (const type of ['_input','_change']) input.addEventListener(type,event=>{
      event.stopPropagation();
      amount = String(event.detail.value ?? '');
      field.removeAttribute('error');
      input.removeAttribute('error');
      warn();
    });
    input.addEventListener('keydown',event=>{
      if (event.key==='Enter' && !event.isComposing) { event.preventDefault(); apply(); }
    });
    panel.addEventListener('_click',event=>{
      if (event.target.localName === 'goa-button') event.target.hasAttribute('data-apply') ? apply() : close();
    });
    panel.addEventListener('_close',close);
    warn();
    main.append(panel);
    panel.setAttribute('open','true');
  });
  const heldLabel = line => 'In your list' + (/^[1-9]\d*$/.test(String(line.quantity)) ? ' · ' + line.quantity : '');
  const cardAction = (item, selected, draft) => selected.some(l=>l.id===item.id)
    ? (line => ({ key: 'chosen:' + line.quantity, html: `<goa-button type="tertiary" size="compact" leadingicon="checkmark" data-catalogue-action="focus-item" data-value="${esc(item.id)}" arialabel="${esc(item.name)}: ${esc(heldLabel(line))}. Edit its quantity">${esc(heldLabel(line))}</goa-button>` }))(selected.find(l=>l.id===item.id))
    : Boolean(window.WORTS_DRAFT_INVENTORY?.enabled()) || !draft.item || draft.item === item.kind
      ? { key: 'add', html: `<goa-button type="secondary" size="compact" leadingicon="add" data-demo-action="pick" data-value="${esc(item.id)}" arialabel="Add ${esc(item.name)} to your list">Add to list</goa-button>` }
      : { key: 'blocked', html: '<p class="furniture-meta">Choose an available furniture type.</p>' };
  function syncCard(card, item, selected, draft) {
    if (!card) return;
    const next = cardAction(item, selected, draft), footer = card.querySelector('.catalogue-product-footer');
    card.classList.toggle('is-selected', next.key.startsWith('chosen'));
    if (footer.dataset.state === next.key) return;
    const template = document.createElement('template');
    template.innerHTML = next.html;
    const fresh = template.content.firstElementChild, current = footer.firstElementChild;
    footer.dataset.state = next.key;
    if (current.tagName !== 'GOA-BUTTON' || fresh.tagName !== 'GOA-BUTTON') { current.replaceWith(fresh); return; }
    // Same control, new purpose: patching it keeps focus on the button the user just pressed.
    for (const name of ['data-demo-action','data-catalogue-action','data-value','leadingicon','arialabel','size','type']) current.removeAttribute(name);
    for (const attribute of fresh.attributes) current.setAttribute(attribute.name, attribute.value);
    current.textContent = fresh.textContent;
  }

  const scroller = () => document.querySelector('goa-workspace-layout')?.shadowRoot?.querySelector('.card') || main.parentElement;
  const viewHeight = () => Math.min(scroller()?.clientHeight || innerHeight, innerHeight);
  // Short viewports start with the one-line summary so the held list never hides the catalogue.
  const cartOpen = () => catalogueState().cartOpen ?? viewHeight() >= 700;
  function syncCartDisclosure(selection) {
    const list = selection.querySelector('.catalogue-cart-items'), toggle = selection.querySelector('[data-catalogue-action="toggle-cart"]');
    if (!list || !toggle) return;
    const open = cartOpen();
    selection.classList.toggle('is-collapsed', !open);
    list.hidden = !open;
    toggle.textContent = open ? 'Hide list' : 'Edit list';
    toggle.setAttribute('trailingicon', open ? 'chevron-down' : 'chevron-up');
    paintSummary(selection);
    toggle.setAttribute('arialabel', open ? 'Hide list of selected furniture' : 'Edit list of selected furniture and quantities');
    fitCart(selection);
  }
  // Size the list to whole rows, so a quantity field is never half visible at rest.
  function fitCart(selection) {
    const list = selection.querySelector('.catalogue-cart-items');
    if (!list || list.hidden) return;
    const rows = [...list.children], budget = Math.max(0, viewHeight() * .45 - 64 - (selection.querySelector('.catalogue-cart-undo')?.offsetHeight || 0));
    let height = 0, shown = 0;
    for (const row of rows) {
      const next = row.offsetHeight;
      if (shown && height + next > budget) break;
      height += next; shown++;
    }
    const value = shown < rows.length && height ? height + 'px' : '';
    if (list.style.maxHeight !== value) list.style.maxHeight = value;
    selection.classList.toggle('has-more', Boolean(value));
    selection.querySelector('.catalogue-cart-more').textContent = value ? 'Scroll to see all ' + rows.length + '. ' : '';
  }
  const cartSizes = new ResizeObserver(entries => {
    const carts = new Set(entries.map(entry => entry.target.closest('.catalogue-cart')).filter(Boolean));
    requestAnimationFrame(() => carts.forEach(fitCart));
  });
  window.addEventListener('resize', () => main.querySelectorAll('.catalogue-cart').forEach(syncCartDisclosure));

  function cartRow(line) {
    const id = esc(line.id), name = esc(line.snapshot.name);
    return `<li class="catalogue-cart-item" data-selected-id="${id}"><img src="${esc(line.snapshot.image?.src||('assets/'+line.snapshot.photo+'.jpg'))}" width="56" height="42" alt=""><div class="catalogue-cart-info"><strong>${name}</strong><div class="catalogue-cart-meta">${Number(line.snapshot.width).toLocaleString('en-CA')} × ${Number(line.snapshot.depth).toLocaleString('en-CA')} mm · ${id}</div><p class="catalogue-cart-stock" data-line-stock hidden></p></div><goa-icon-button class="catalogue-step is-less" icon="remove" variant="dark" data-line-step="-1" data-value="${id}" arialabel="One fewer ${name}" title="One fewer"></goa-icon-button><goa-form-item class="catalogue-line-quantity" id="field-inventoryQuantity-${id}" data-field="inventoryQuantity-${id}"><goa-input name="inventory-quantity-${id}" data-inventory-quantity="${id}" type="number" size="compact" min="1" step="1" value="${esc(line.quantity)}" width="100%" arialabel="Quantity for ${name}, required" debounce="0" textalign="right"></goa-input></goa-form-item><goa-icon-button class="catalogue-step is-more" icon="add" variant="dark" data-line-step="1" data-value="${id}" arialabel="One more ${name}" title="One more"></goa-icon-button><goa-icon-button class="catalogue-cart-remove" icon="trash" variant="dark" data-demo-action="remove-preference" data-value="${id}" arialabel="Remove ${name}" title="Remove ${name}"></goa-icon-button></li>`;
  }
  const wholeQuantity = value => /^[1-9]\d*$/.test(String(value));
  function paintSelection(panel, selected) {
    const selection = panel.querySelector('[data-catalogue-selection]');
    selection.classList.toggle('is-empty', !selected.length);
    if (!selected.length) {
      if (!selection.querySelector('.catalogue-cart-empty')) selection.innerHTML = '<p class="catalogue-cart-empty">Choose items to start your warehouse list.</p>';
      paintUndo(selection);
      return;
    }
    let list = selection.querySelector('.catalogue-cart-items'), added = null;
    const mounted = Boolean(list);
    if (!list) {
      selection.innerHTML = '<div class="catalogue-cart-bar"><div class="catalogue-cart-heading"><h4 data-cart-title></h4><p class="catalogue-cart-summary" data-cart-summary></p></div><span class="catalogue-cart-toggle"><goa-button type="text" size="compact" data-catalogue-action="toggle-cart"></goa-button></span></div><ul class="catalogue-cart-items" id="inventory-selection-list" aria-label="Selected furniture quantities"></ul><p class="catalogue-cart-note furniture-meta"><span class="catalogue-cart-more"></span>No charge · Items are not reserved.</p>';
      list = selection.querySelector('.catalogue-cart-items');
    }
    // Reconcile by catalogue ID: existing rows are never remounted.
    for (const row of [...list.children]) if (!selected.some(l => l.id === row.dataset.selectedId)) { cartSizes.unobserve(row); row.remove(); }
    for (const line of selected) {
      let row = list.querySelector('[data-selected-id="' + line.id + '"]');
      if (!row) {
        list.insertAdjacentHTML('beforeend', cartRow(line));
        row = list.lastElementChild;
        const place = list.children[selected.indexOf(line)];
        if (place !== row) list.insertBefore(row, place);
        if (mounted) added = row;
        cartSizes.observe(row);
      }
      const stock = demo.asset(line.id)?.stock, note = row.querySelector('[data-line-stock]');
      const above = wholeQuantity(line.quantity) && Number(line.quantity) > stock;
      const message = above ? 'Above sample stock of ' + stock + '. Your quantity is kept.' : '';
      if (note.textContent !== message) note.textContent = message;
      note.hidden = !above;
      const input = row.querySelector('goa-input');
      if (input.value !== line.quantity) input.setAttribute('value', line.quantity);
      const less = row.querySelector('.is-less'), atMinimum = !(Number(line.quantity) > 1);
      if (less.hasAttribute('disabled') !== atMinimum) less.toggleAttribute('disabled', atMinimum), atMinimum && less.setAttribute('disabled', 'true');
      const item = row.querySelector('goa-form-item');
      if (item.hasAttribute('data-inline-error') && wholeQuantity(line.quantity)) { item.removeAttribute('data-inline-error'); item.removeAttribute('error'); }
    }
    const count = selected.length;
    selection.querySelector('[data-cart-title]').textContent = 'Warehouse list';
    const totals = new Map();
    for (const line of selected) if (wholeQuantity(line.quantity)) totals.set(line.snapshot.kind, (totals.get(line.snapshot.kind) || 0) + Number(line.quantity));
    const invalid = selected.filter(l => !wholeQuantity(l.quantity)).length;
    const units = [...totals.values()].reduce((sum, n) => sum + n, 0), target = selection.querySelector('[data-cart-summary]');
    target.dataset.attention = invalid ? invalid + (invalid === 1 ? ' quantity needs' : ' quantities need') + ' a whole number' : '';
    const kind = count === 1 ? selected[0].snapshot.kind : '';
    const noun = /chair$/i.test(kind) ? 'chair' : /desk$/i.test(kind) ? 'desk' :
      /table$/i.test(kind) ? 'table' : /cabinet$/i.test(kind) ? 'cabinet' :
      /workstation$/i.test(kind) ? 'workstation' : 'unit';
    const total = units + ' ' + noun + (units === 1 ? '' : 's');
    target.dataset.open = count === 1 ? total : total + ' · ' + count + ' styles';
    target.dataset.closed = target.dataset.open;
    target.setAttribute('role', 'status');
    paintUndo(selection);
    syncCartDisclosure(selection);
    if (added) {
      // Bring a new row into view inside the list (never the page) and mark it briefly.
      const top = added.offsetTop - list.offsetTop;
      if (top < list.scrollTop || top + added.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + added.offsetHeight - list.clientHeight;
      added.classList.add('is-new');
      added.addEventListener('animationend', () => added.classList.remove('is-new'), { once: true });
    }
  }
  // Open, the rows already say what is held, so the header gives the total; closed, it names the furniture.
  function paintSummary(selection) {
    const target = selection.querySelector('[data-cart-summary]'), { attention, open, closed } = target.dataset;
    const text = attention || (cartOpen() ? open : closed);
    if (target.textContent !== text) target.textContent = text;
    target.classList.toggle('needs-attention', Boolean(attention));
  }
  // The last removal can be undone until the list next gains or loses an item.
  function paintUndo(selection) {
    const undo = catalogueState().undo, name = undo?.line.snapshot.name;
    let bar = selection.querySelector('.catalogue-cart-undo');
    if (!undo) { bar?.remove(); return; }
    if (bar?.dataset.id === undo.line.id) return;
    bar?.remove();
    const html = `<div class="catalogue-cart-undo" data-id="${esc(undo.line.id)}"><span>${esc(name)} removed.</span><span class="catalogue-cart-toggle"><goa-button type="text" size="compact" data-catalogue-action="undo-remove" arialabel="Undo: put ${esc(name)} back in your list">Undo</goa-button></span></div>`;
    (selection.querySelector('.catalogue-cart-bar') || selection.querySelector('.catalogue-cart-empty')).insertAdjacentHTML('afterend', html);
  }
  const announce = text => { const region = document.querySelector('#announcer'); if (region) region.textContent = text; };
  function stepQuantity(control) {
    const panel = control.closest('#furniture-demo-inventory'), id = control.dataset.value;
    const line = selections().find(l => l.id === id); if (!line) return;
    const next = Math.max(1, (Math.floor(Number(line.quantity)) || 0) + Number(control.dataset.lineStep));
    if (String(next) === line.quantity) return;
    try {
      window.WORTS_DRAFT_INVENTORY.quantity(product.ref, id, String(next));
      const row = control.closest('.catalogue-cart-item');
      paintInventory(panel, draftState(), selections());
      announce(line.snapshot.name + ', quantity ' + next);
      if (next === 1 && control.classList.contains('is-less')) window.WORTS_UI.focusControl(row.querySelector('.is-more'));
    } catch (error) { view.showError(panel, error); }
  }
  // After leaving a quantity, an unusable value is explained on its own row. The delay keeps the row still under a click.
  document.addEventListener('focusout', event => {
    const row = event.target.closest?.('.catalogue-cart-item');
    if (!row || !event.target.closest('[data-inventory-quantity]')) return;
    setTimeout(() => {
      const line = row.isConnected && selections().find(l => l.id === row.dataset.selectedId), item = row.querySelector('goa-form-item');
      if (!line || wholeQuantity(line.quantity) || item.contains(document.activeElement) || item.getAttribute('error')) return;
      item.setAttribute('data-inline-error', ''); item.setAttribute('error', 'Enter a whole number, 1 or more.');
    }, 250);
  });
  function openCart(panel) {
    catalogueState().cartOpen = true;
    syncCartDisclosure(panel.querySelector('[data-catalogue-selection]'));
  }
  window.WORTS_INVENTORY_TRAY = Object.freeze({
    reveal(field) { const panel = field?.closest?.('#furniture-demo-inventory'); if (panel && field.closest('.catalogue-cart')) openCart(panel); }
  });
  // Keyboard focus must not end up underneath the held list.
  document.addEventListener('focusin', event => {
    const browser = event.target.closest?.('#furniture-demo-inventory .request-inventory-browser');
    if (!browser) return;
    const control = event.composedPath()[0];
    if (!control.matches?.(':focus-visible')) return;
    requestAnimationFrame(() => {
      const cart = browser.closest('#furniture-demo-inventory').querySelector('.catalogue-cart:not(.is-empty)');
      if (!cart || !control.isConnected) return;
      const overlap = control.getBoundingClientRect().bottom - cart.getBoundingClientRect().top + 8;
      if (overlap > 8) scroller().scrollBy({ top: overlap, behavior: 'instant' });
    });
  });

  // goa-details keeps its open state as a property; a click never reflects to the attribute.
  const openSpecs = results => [...results.querySelectorAll('goa-details')].filter(d => d.shadowRoot?.querySelector('details')?.open ?? d.getAttribute('open') === 'true');
  // Cards share a row height until one shows its specifications, so its neighbour isn't stretched into blank space.
  document.addEventListener('click', event => {
    const results = event.target.closest?.('#furniture-demo-inventory goa-details')?.closest('[data-catalogue-results]');
    if (results) requestAnimationFrame(() => results.classList.toggle('has-open-specs', openSpecs(results).length > 0));
  });
  function paintInventory(panel, draft, selected) {
    const s=catalogueState(), signature=JSON.stringify([s,draft.item,draft.quantity,selected]);
    if(panel.dataset.renderSignature===signature)return;
    panel.dataset.renderSignature=signature;
    const active=isSearching(s), query=s.query.trim(), results=panel.querySelector('[data-catalogue-results]');
    // Category chips are patched in place (focus stays on the chip). Counts follow the search and filters.
    const facets=matchingInventory(draft,true);
    for(const chip of panel.querySelectorAll('[data-catalogue-group]')){
      const id=chip.dataset.catalogueGroup, n=id==='*'?facets.length:facets.filter(item=>groupOf(item.kind)===id).length;
      chip.setAttribute('aria-pressed',String(id==='*'?s.all&&!s.group:s.group===id));
      chip.classList.toggle('is-empty',active&&n===0);
      const count=chip.querySelector('[data-group-count]');if(count)count.textContent=n;
    }
    panel.querySelector('[data-catalogue-active]').hidden=!active;
    const live=panel.querySelector('[data-catalogue-live]');
    if(!active){
      results.dataset.items='';results.replaceChildren();live.textContent='';
      paintSelection(panel,selected);paintLegacy(panel,draft,selected);return;
    }
    const rows=matchingInventory(draft);
    // Rebuild cards only when the visible set changes. Selection changes patch each card's button,
    // so keyboard focus, open specifications and photo layout stay where they are.
    const refined=Boolean(s.condition||s.availability);
    const gridKey=rows.length?rows.map(item=>item.id).join('|'):'empty:'+s.availability+':'+refined+':'+query;
    results.classList.toggle('catalogue-list-view',s.layout==='list');
    if(results.dataset.items!==gridKey){
      const opened=openSpecs(results).map(d=>d.closest('[data-inventory-id]').dataset.inventoryId);
      results.dataset.items=gridKey;
      const empty=s.availability==='enough'
        ? ['No single item covers your full quantity','Choose “Any quantity” to see items that could supply part of it.',catalogueButton('Clear filters','clear','','secondary')]
        : refined
          ? ['No items match these filters','Try another condition or availability.',catalogueButton('Clear filters','clear','','secondary')]
          : [query?`No recycled furniture matches “${esc(query)}”`:'Nothing in this category yet','Check the spelling, try a broader word such as chair or desk, or browse by category.',catalogueButton(query?'Clear search':'Back to categories','reset','','secondary')];
      results.innerHTML=rows.length?rows.map(item=>inventoryCard(item,selected,draft)).join(''):`<div class="catalogue-empty"><goa-icon type="search" size="large" ariahidden="true"></goa-icon><h4>${empty[0]}</h4><p>${empty[1]}</p>${empty[2]}</div>`;
      for(const id of opened)results.querySelector('[data-inventory-id="'+id+'"] goa-details')?.setAttribute('open','true');
      results.classList.toggle('has-open-specs',opened.some(id=>rows.some(item=>item.id===id)));
    } else for(const item of rows)syncCard(results.querySelector('[data-inventory-id="'+item.id+'"]'),item,selected,draft);
    const n=rows.length, noun=n===1?'item':'items';
    const summary=query?`${n} ${n===1?'result':'results'} for “${query}”${s.group?' in '+groupLabel(s.group):''}`:s.group?`${n} ${noun} in ${groupLabel(s.group)}`:`All ${n} ${noun}`;
    panel.querySelector('[data-catalogue-count]').textContent=summary;
    if(live.textContent!==summary)live.textContent=summary;
    const chips=[['condition','Condition',s.condition],['availability','Availability',s.availability==='enough'?'Enough for your quantity':s.availability?'In sample stock':'']].filter(([, ,v])=>v);
    panel.querySelector('[data-catalogue-chips]').innerHTML=chips.map(([key,label,value])=>`<goa-filter-chip data-catalogue-action="remove-filter" data-value="${key}" content="${esc(value)}" secondarytext="${label}" arialabel="Remove ${label.toLowerCase()} filter"></goa-filter-chip>`).join('')+(chips.length>1?catalogueButton('Clear filters','clear'):'');
    paintSelection(panel,selected);paintLegacy(panel,draft,selected);
  }
  function paintLegacy(panel,draft,selected){
    const legacy=panel.querySelector('[data-catalogue-legacy]');
    const html=!selected.length&&draft.item&&!Array.isArray(draft.inventorySelections)?`<p class="catalogue-saved-requirement furniture-meta">Saved requirement: ${esc(draft.quantity)} × ${esc(draft.item)}. It stays on your request until you add furniture from the inventory.</p>`:'';
    if(legacy.innerHTML!==html)legacy.innerHTML=html;
  }
  function syncInventoryControls(panel) {
    const state=catalogueState();
    for(const c of panel.querySelectorAll('[data-catalogue-filter]'))c.setAttribute('value',state[c.dataset.catalogueFilter]);
  }
  function addInventory(state) {
    const target=main.querySelector('#sec-furniture'),draft=draftState(),current=target?.querySelector('#furniture-demo-inventory');
    if(!target||!target.querySelector('#inventory-primary-slot')||!WORTS_INTAKE.inventoryRoute(draft)){current?.remove();return;}
    const selected=selections(draft),context=JSON.stringify([product.ref,draft.subtype]);
    const panel=current||document.createElement('section');
    if(!current||panel.dataset.catalogueContext!==context){
      catalogueState().undo=null;panel.className='furniture-bridge furniture-card request-inventory';panel.id='furniture-demo-inventory';panel.dataset.catalogueContext=context;panel.dataset.requestKind=draft.item||'';delete panel.dataset.renderSignature;panel.innerHTML=inventoryMarkup(draft);if(!current)(target.querySelector('#inventory-primary-slot')||target).append(panel);
    }
    paintInventory(panel,draft,selected);
  }
  for(const type of ['_input','_change'])document.addEventListener(type,event=>{
    const field=event.target.closest?.('#furniture-demo-inventory [data-catalogue-filter]');
    if(!field||event.target!==field||event.detail?.value===undefined)return;
    event.stopPropagation();
    const key=field.dataset.catalogueFilter,value=String(event.detail.value);
    if(!Object.hasOwn(inventoryDefaults(),key))return;
    catalogueState()[key]=value.slice(0,160);
    paintInventory(field.closest('#furniture-demo-inventory'),draftState(),selections());
  },true);
  for(const type of ['_input','_change'])document.addEventListener(type,event=>{
    const field=event.target.closest?.('[data-inventory-quantity]');
    if(!field||event.target!==field||event.detail?.value===undefined)return;
    event.stopPropagation();
    try{window.WORTS_DRAFT_INVENTORY.quantity(product.ref,field.dataset.inventoryQuantity,event.detail.value);paintInventory(field.closest('#furniture-demo-inventory'),draftState(),selections());}
    catch(error){view.showError(field.closest('#furniture-demo-inventory'),error);}
  },true);
  document.addEventListener('_click',event=>{
    const c=event.target.closest?.('#furniture-demo-inventory [data-catalogue-action]');if(!c)return;
    event.stopPropagation();
    const panel=c.closest('#furniture-demo-inventory'),s=catalogueState();
    if(c.dataset.catalogueAction==='toggle-cart'){s.cartOpen=!cartOpen();syncCartDisclosure(panel.querySelector('[data-catalogue-selection]'));return;}
    if(c.dataset.catalogueAction==='undo-remove'){
      const undo=s.undo;if(!undo)return;
      try{
        window.WORTS_DRAFT_INVENTORY.restore(product.ref,undo.line,undo.index);s.undo=null;
        paintInventory(panel,draftState(),selections());announce(undo.line.snapshot.name+' is back in your list.');
        const cart=panel.querySelector('.catalogue-cart');
        if(cartOpen()&&!matchMedia('(pointer: coarse)').matches)window.WORTS_UI.focusControl(cart.querySelector('[data-selected-id="'+undo.line.id+'"] goa-input'));else cart.focus({preventScroll:true});
      }catch(error){view.showError(panel,error);}
      return;
    }
    if(c.dataset.catalogueAction==='focus-item'){openCart(panel);const row=panel.querySelector('[data-selected-id="'+c.dataset.value+'"]');row?.scrollIntoView({block:'nearest'});window.WORTS_UI.focusControl(row?.querySelector('goa-input'));return;}
    if(c.dataset.catalogueAction==='clear')Object.assign(s,{condition:'',availability:''});
    else if(c.dataset.catalogueAction==='reset')Object.assign(s,inventoryDefaults(),{layout:s.layout,sort:s.sort});
    else if(c.dataset.catalogueAction==='remove-filter')s[c.dataset.value]='';
    else if(c.dataset.catalogueAction==='show'){const item=demo.asset(c.dataset.value);Object.assign(s,inventoryDefaults(),{query:item.id,layout:s.layout,sort:s.sort});}
    syncInventoryControls(panel);paintInventory(panel,draftState(),selections());
    // The control that was clicked may be gone; continue from the search box.
    if(c.tagName==='GOA-FILTER-CHIP'||!c.isConnected)window.WORTS_UI.focusControl(panel.querySelector('[data-catalogue-filter="query"]'));
  },true);
  // Category chips are native toggle buttons: pressing the active one again returns to browsing.
  document.addEventListener('click',event=>{
    const chip=event.target.closest?.('#furniture-demo-inventory [data-catalogue-group]');if(!chip)return;
    const s=catalogueState(),id=chip.dataset.catalogueGroup;
    if(id==='*'){s.all=!(s.all&&!s.group);s.group='';}
    else{s.group=s.group===id?'':id;s.all=false;}
    paintInventory(chip.closest('#furniture-demo-inventory'),draftState(),selections());
  });
  // Escape in the search box clears it, as in any search field.
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    const field=event.composedPath().find(node=>node.matches?.('#furniture-demo-inventory goa-input[data-catalogue-filter="query"]'));
    const s=catalogueState();if(!field||!s.query)return;
    event.preventDefault();s.query='';field.setAttribute('value','');
    paintInventory(field.closest('#furniture-demo-inventory'),draftState(),selections());
  },true);

  function requestPanel(request) {
    return window.FurnitureCmacUI.request(request);
  }

  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== parent || event.data?.type !== 'worts-demo-shortcut') return;
    if (document.documentElement.dataset.demoAuth !== 'in') return;
    if (event.data.shortcut === 'chair-request') {
      const sample = JSON.parse(localStorage.getItem(product.key))?.records[sampleRef];
      if (!sample) return;
      location.hash = sample.order ? '/request/' + sampleRef + '/activity' :
        '/draft/' + sampleRef + '/' + (sample.draft.step || 2);
    } else if (event.data.shortcut === 'proposal') {
      location.hash = '/request/PR-2026-1027/activity';
    }
  });

  function refresh(force = false) {
    const raw = localStorage.getItem(product.key);
    if (!raw || document.documentElement.dataset.demoAuth !== 'in') return;
    const productState = JSON.parse(raw);
    for (const [id, record] of Object.entries(productState.records)) {
      if (id.startsWith('LOCAL-') && record.order?.submission?.mode === 'demo') {
        demo.importSubmission(id, record.order);
      }
    }
    const state = demo.get();
    // Mount coordination only for the submitted record resolved by the CMAC router.
    const route = main.dataset.routePage;
    const request = state.requests.find(item => item.id === main.dataset.requestRef);
    const detail = route?.startsWith('request/') && route !== 'request/attachments';
    if (request && detail) {
      const current = main.querySelector('#furniture-coordination');
      if (force || !current || current.dataset.ref !== request.id) {
        const openResource = current?.dataset.ref === request.id && current.querySelector('[data-resource-toggle][aria-expanded="true"]')?.dataset.resourceToggle;
        const openMilestone = current?.dataset.ref === request.id && current.querySelector('[data-process-open][aria-selected="true"]:not(.is-current)')?.dataset.processOpen;
        main.querySelector('[data-workspace-breadcrumb]')?.remove();
        main.innerHTML = requestPanel(request);
        if (openMilestone) WORTS_PROCESS.showMilestone(main.querySelector('.work-order-process'), openMilestone);
        if (openResource) WORTS_PROCESS.showResource(main.querySelector('.work-order-process'),openResource);
        window.WORTS_SURFACES.prepare(main, 'request/activity');
        window.FurnitureCmacUI.enhance(main, request);
        if (!current) product.openRequestDestination(main,request.id,route.split('/')[1],main.dataset.requestAction);
      }
      return;
    }
    if (route?.startsWith('create/')) {
      addInventory(state);
      const review = main.querySelector('.review-sections');
      const draft = draftState();
      const legacy=selections(draft)[0];
      const chosen = legacy?.snapshot;
      const valid = chosen && WORTS_INTAKE.inventoryRoute(draft) && window.WORTS_INVENTORY.matches(chosen,draft.item);
      if (review && valid && !Array.isArray(draft.inventorySelections) && !review.querySelector('#furniture-review-choice')) {
        const note = document.createElement('div');
        note.id = 'furniture-review-choice';
        note.className = 'furniture-bridge';
        note.innerHTML = view.preferredItem(chosen, draft.quantity);
        review.append(note);
      }
    }
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      refresh();
    });
  }

  function demoAction(control) {
    const { demoAction: action, value } = control.dataset;
    const owner = control.closest('#furniture-coordination,#furniture-demo-inventory');
    try {
      if (action === 'pick' || action === 'remove-preference') {
        const held = !!window.WORTS_DRAFT_INVENTORY?.enabled();
        const before = held ? selections() : [], order = before.map(l => l.id);
        if(held){if(action==='pick')window.WORTS_DRAFT_INVENTORY.select(product.ref,value);else window.WORTS_DRAFT_INVENTORY.remove(product.ref,value);}
        else demo.preference(product.ref, action === 'pick' ? value : '');
        const removed = action === 'remove-preference' && held ? before.find(l => l.id === value) : null;
        catalogueState().undo = removed ? { line: removed, index: order.indexOf(value) } : null;
        if (removed) announce(removed.snapshot.name + ' removed. Undo is available in your list.');
        const panel = main.querySelector('#furniture-demo-inventory');
        if (panel) { const slot = panel.querySelector('.furniture-error'); if (slot) slot.textContent = ''; }
        refresh();
        const card = main.querySelector('#furniture-demo-inventory [data-inventory-id="'+value+'"] .catalogue-product-footer goa-button');
        if (action === 'pick' || !held) { if (card && card !== control) window.WORTS_UI.focusControl(card); return; }
        // Removal: continue at the neighbouring quantity. Touch users stay on the list, without a keyboard popping up.
        const remaining = selections().map(l => l.id), index = order.indexOf(value);
        const neighbour = remaining[Math.min(index, remaining.length - 1)];
        const cart = main.querySelector('#furniture-demo-inventory .catalogue-cart');
        if (neighbour && cartOpen() && !matchMedia('(pointer: coarse)').matches) window.WORTS_UI.focusControl(cart.querySelector('[data-selected-id="'+neighbour+'"] goa-input'));
        else cart?.focus({ preventScroll: true });
        return;
      }
      demo.act(product.ref, action, {
        message: document.querySelector(action === 'reply' ? '#requester-reply' : '#share-note')?.value,
        recipient: document.querySelector('#demo-recipient')?.value
      });
      refresh(true);
    } catch (error) {
      view.showError(owner, error);
    }
  }
  document.addEventListener('_click', event => {
    const control = event.target.closest('goa-button[data-demo-action]');
    if (control) demoAction(control);
  });
  // goa-icon-button's _click does not bubble, so the row's remove control is read during capture.
  document.addEventListener('_click', event => {
    const step = event.target.closest?.('#furniture-demo-inventory goa-icon-button[data-line-step]');
    if (step) { stepQuantity(step); return; }
    const control = event.target.closest?.('goa-icon-button[data-demo-action]');
    if (control) demoAction(control);
  }, true);
  document.addEventListener('_change', schedule);
  // Resolve the interactive work order before the first paint. A later replacement
  // would discard a milestone selection or dialog opened during navigation.
  main.addEventListener('worts:request-rendered', () => refresh());
  window.addEventListener('hashchange', schedule);
  window.addEventListener('storage', event => { if (event.key === demo.key && window.FurnitureCmacUI.canRefresh(main, event)) refresh(true); });
  window.addEventListener('cmac-refresh', () => refresh(true));
  new MutationObserver(schedule).observe(document.documentElement, { attributes: true, attributeFilter: ['data-demo-auth'] });
  new MutationObserver(schedule).observe(main, { childList: true });

  installSampleDraft();
  schedule();
})();
