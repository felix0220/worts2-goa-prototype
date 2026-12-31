(() => {
  'use strict';

  if (new URLSearchParams(location.search).get('role') !== 'frc') return;

  const demo = window.FurnitureDemo;
  const view = window.FurnitureView;
  const { esc, button, badge, money, errorSlot } = view;
  const main = document.querySelector('#main');
  let selectedRequest = '';
  let selectedFacts;
  let queueQuery = '';
  let queueStage = 'all';

  const purchaseFields = ['unit', 'delivery', 'width', 'depth', 'height', 'specification', 'timing', 'matchNote'];
  function purchaseEditor(item, previous) {
    const { input, text } = window.FurnitureCmacUI;
    const cost = key => previous?.[key] == null ? '' : (previous[key] / 100).toFixed(2);
    return `<section class="purchase-estimate" aria-label="New furniture estimate">
      <div class="requirement-title"><h3>${esc(item.quantity)} × ${esc(item.name)}</h3>${badge('New', 'information')}</div>
      <div class="purchase-amounts">
        ${input('purchase-unit', 'Furniture per item (CAD)', cost('unit'))}
        ${input('purchase-delivery', 'Delivery per item (CAD)', cost('delivery'), 'text', 'Enter 0 for free delivery.')}
      </div>
      <goa-details heading="Specifications and timing (optional)">
        <div class="purchase-specs">
          ${['width', 'depth', 'height'].map(key => input('purchase-' + key, key[0].toUpperCase() + key.slice(1) + ' (mm)', previous?.[key])).join('')}
        </div>
        ${text('purchase-specification', 'Materials and features', previous?.note)}
        ${input('purchase-timing', 'Estimated delivery', previous?.timing)}
      </goa-details>
      <goa-details heading="Match to request (internal)" ${previous?.matchNote?'open="true"':''}>
        ${text('purchase-matchNote', 'Note for CMAC (optional)', previous?.matchNote)}
      </goa-details>
    </section>`;
  }

  function readPurchase() {
    return Object.fromEntries(purchaseFields.map(key => [key, window.FurnitureCmacUI.read(main, 'purchase-' + key)]));
  }

  function quoteEditor(request) {
    const previous = request.proposals.at(-1)?.lines || [];
    const purchase = demo.purchaseFor(request.facts);
    const requested = (request.facts.items || []).filter(item => item !== purchase);
    const matching = demo.inventory.filter(item => {
      if ((purchase || request.facts.subtype === 'Recycle') && item.type !== 'Recycled') return false;
      return previous.some(line => line.id === item.id) || (requested.length
        ? requested.some(line => line.kind === item.kind)
        : window.WORTS_INVENTORY.matches(item, request.facts.item));
    });
    if (!matching.length) {
      return '<goa-callout type="information" heading="No matching catalogue items">' +
        'Confirm specifications and sourcing with the requester.' +
        '</goa-callout>';
    }
    const preferred = demo.asset(request.preference);
    const defaultQuantity = preferred ? Math.min(preferred.stock, request.facts.quantity) : 0;
    const priority = item => previous.length ? previous.some(line=>line.id===item.id) :
      requested.length ? requested.some(line=>line.id===item.id) : item.id === preferred?.id;
    const selected = [], alternatives = [];
    for (const item of matching) {
      const prior = previous.find(line => line.id === item.id);
      const expected = requested.find(line => line.id === item.id)?.quantity;
      const quantity = previous.length ? (prior?.quantity || 0) :
        requested.length ? Math.min(item.stock ?? Infinity, expected || 0) :
        item.id === preferred?.id ? defaultQuantity : item.type === 'New' ? request.facts.quantity - defaultQuantity : 0;
      // A non-zero starting quantity must never be hidden among alternatives.
      const target = quantity || priority(item) || prior?.matchNote ? selected : alternatives;
      target.push(`<div class="furniture-estimator-row">
        <div class="quote-item">
          ${view.photoSource(item) ? `<img class="quote-thumb" width="80" height="64" src="${esc(view.photoSource(item))}" alt="">` : ''}
          <div class="requirement-title"><h3>${esc(item.name)}</h3>${expected ? badge(expected + ' requested', 'information') : ''}</div>
          <p class="furniture-meta">${item.type === 'Recycled' ? 'No charge · ' + item.stock + ' in warehouse' :
            'New · ' + money(item.unit) + ' furniture + ' + money(item.delivery) + ' delivery per item'}</p>
          <goa-details heading="Preview furniture">${view.photo(item)}${view.specs(item)}</goa-details></div>
        <goa-form-item class="quote-quantity" label="Quantity">
          <goa-input type="number" size="compact" name="quantity-${esc(item.id)}" debounce="0"
            data-quantity="${esc(item.id)}" arialabel="${esc(item.name + ' quantity')}" value="${quantity}"
            min="0" step="1" width="100%" textalign="right"></goa-input>
        </goa-form-item>
        <div class="frc-proposal-match" ${quantity || prior?.matchNote ? '' : 'hidden'}>
          <goa-details heading="Match to request (internal)" ${prior?.matchNote?'open="true"':''}>
          <goa-form-item label="Note for CMAC (optional)">
            <goa-textarea data-match-note="${esc(item.id)}" arialabel="${esc('Match to request for ' + item.name)}"
              value="${esc(prior?.matchNote || '')}" width="100%" maxwidth="100%" rows="2"></goa-textarea>
          </goa-form-item></goa-details>
        </div></div>`);
    }
    if (!selected.length) selected.push(...alternatives.splice(0));
    const missing = demo.incompleteProposal(request);
    return `<section class="furniture-card frc-quote"><h2>Prepare proposal</h2>
      ${missing ? `<goa-callout type="important" heading="Previous proposal incomplete">${esc(missing)} Prepare a new version to continue.</goa-callout>` : ''}
      <div class="quote-workspace"><div>
      ${purchase ? purchaseEditor(purchase, previous.find(item => item.id === purchase.id)) : ''}
      <div class="furniture-estimator">${selected.join('')}</div>
      ${alternatives.length ? `<goa-details class="frc-alternatives" heading="Other furniture options (${alternatives.length})" maxwidth="100%">
        <div class="furniture-estimator">${alternatives.join('')}</div></goa-details>` : ''}
      ${previous.length ? '' : WORTS_WIDTHS.render(request)}
      </div><aside class="estimate-review"><h3>Estimate · CAD</h3><div id="quote-estimate" role="status"></div>
        <div class="furniture-actions">${button('Prepare proposal', 'prepare')}</div>
        ${errorSlot()}
      </aside></div></section>`;
  }

  function staffActions(request) {
    if (request.stage === 'received') {
      return button('Start review','claim');
    }
    if (['reviewing', 'response'].includes(request.stage)) {
      const requester = window.WORTS_PRODUCT.initial(request.id)?.order?.snapshot?.name || demo.people.requester?.name || 'the requester';
      const widths = WORTS_WIDTHS.render(request);
      return `<section class="furniture-card intake-decision">
        <h2>${request.stage === 'response' ? 'Review response' : 'Review request'}</h2>
        <div class="frc-intake-actions">
          <goa-button type="secondary" data-question-open>Ask for more information</goa-button>
          ${button('Assign to Furniture Coordinator', 'assign')}
        </div>
        ${errorSlot()}
        <goa-drawer id="frc-question-panel" class="product-height-drawer" hidden position="right" heading="Request information" maxsize="36rem">
          <div class="frc-question">
            <p class="furniture-meta">${esc(request.id)} · ${esc(request.facts.title)}</p>
            <goa-form-item label="What do you need from ${esc(requester)}?" requirement="required">
              <goa-textarea id="frc-question" name="frc-question" rows="3" width="100%" maxwidth="100%"
                arialabel="Information needed from ${esc(requester)}"></goa-textarea>
            </goa-form-item>
            ${widths ? '<goa-button size="compact" type="text" data-use-question>Ask for desk widths</goa-button>' : ''}
            <p class="furniture-meta">The requester can reply in Messages. FRC keeps the review.</p>
            ${errorSlot()}
          </div>
          <goa-button-group slot="actions" class="product-action-group" alignment="end">
            <goa-button type="secondary" data-question-cancel>Cancel</goa-button>
            ${button('Request information', 'ask')}
          </goa-button-group>
        </goa-drawer>
        ${widths}</section>`;
    }
    if (['assigned', 'changes'].includes(request.stage) || demo.incompleteProposal(request)) return quoteEditor(request);
    return '';
  }

  function readQuantities() {
    return Object.fromEntries([...main.querySelectorAll('[data-quantity]')].map(input => [input.dataset.quantity, input.dataset.currentValue ?? input.value ?? input.getAttribute('value')]));
  }

  function updateEstimate() {
    const node = main.querySelector('#quote-estimate');
    if (!node || !selectedFacts) return;
    const error = main.querySelector('.frc-quote .furniture-error');
    if (error) error.textContent = '';
    const quantities = readQuantities();
    const lines = [];
    let invalid = '';
    for (const item of demo.inventory) {
      if (!(item.id in quantities)) continue;
      const quantity = Number(quantities[item.id]);
      if (!Number.isSafeInteger(quantity) || quantity < 0) invalid ||= 'Use whole quantities';
      else if (item.stock != null && quantity > item.stock) invalid ||= 'Above warehouse stock';
      if (quantity > 0) lines.push({ ...item, quantity });
    }
    const purchase = demo.purchaseFor(selectedFacts);
    let pending = '';
    if (purchase) {
      try { lines.push(demo.estimateFor(purchase, readPurchase())); }
      catch (error) {
        lines.push(purchase);
        pending = ['purchase-unit', 'purchase-delivery'].includes(error.field) ?
          'Estimate needed' : 'Check new item details';
      }
    }
    const totals = demo.totals(lines);
    const mismatch = demo.coverageIssue(selectedFacts, lines);
    const missing = selectedFacts.quantity - totals.quantity;
    const coverage = invalid || (missing > 0 ? missing + ' still needed' : missing < 0 ? -missing + ' too many' :
      mismatch ? 'Check furniture types' : pending || 'Quantities matched');
    const count = totals.quantity + ' of ' + selectedFacts.quantity + ' items';
    const price = pending || invalid ? '' :
      totals.newQuantity ? 'Estimated total ' + money(totals.furniture + totals.delivery) + ' CAD' :
      totals.quantity ? 'No charge' : '';
    node.innerHTML = `<span>${badge(coverage, invalid || mismatch || pending ? 'important' : 'success')} ${invalid ? '' : esc(count)}</span>
      ${price ? `<strong>${esc(price)}</strong>` : ''}
      ${price && totals.newQuantity ? `<dl><div><dt>New furniture</dt><dd>${esc(money(totals.furniture))}</dd></div>
        <div><dt>Delivery</dt><dd>${esc(money(totals.delivery))}</dd></div></dl>` : ''}`;
  }

  const href = id => '#/request/' + encodeURIComponent(id) + '/activity';
  const label = request => window.FurnitureFulfilment.state(request).label;
  const canAct = request => !!request && !request.fulfilment?.closure &&
    (['received','reviewing','response','assigned','changes'].includes(request.stage) || demo.incompleteProposal(request));
  const requests = () => demo.get().requests;

  // Same case identity, recorded update and stage as the requester. Urgency
  // is role-specific. A pending decision by a client isn't an FRC action.
  function searchRecords() {
    return requests().map(request=>{
      const {facts,id}=request;
      const state=window.FurnitureFulfilment.state(request);
      const m=WORTS_REQUEST_STATUS.forReference(id,{record:request});
      return {
        reference:id,id,staff:true,draft:false,title:facts.title,
        shortTitle:WORTS_REQUEST_CARD.cardTitle({...facts,floor:facts.room}),
        location:[facts.building,facts.room].filter(Boolean).join(' · '),
        stage:state.label,type:facts.subtype,href:href(id),updated:m.updatedAt,
        next:state.stage==='Closed'?'':state.next,actionable:canAct(request),m
      };
    }).sort((a,b)=>Date.parse(b.updated)-Date.parse(a.updated));
  }

  function dashboard() {
    const records=searchRecords();
    const active=records.filter(r=>r.m.stage!=='Closed');
    const mine=active.filter(r=>r.actionable),other=active.filter(r=>!r.actionable);
    return `<div class="dashboard-page queue-page staff-dashboard">
      <header class="dashboard-greeting"><div class="dashboard-greeting__content">
      <goa-text as="h1" size="heading-l" mt="none" mb="none">Dashboard</goa-text></div>
      <goa-link><a href="#/requests">View all requests</a></goa-link></header>
      <div class="dashboard-queue">
        ${[[mine,'For review or preparation'],[other,'With others']].map(([rows,title])=>
          `<section><h2 data-goa-size="heading-s">${title} · ${rows.length}</h2>
            ${rows.slice(0,5).map(WORTS_DASHBOARD.queueCard).join('') || '<p class="queue-note">No active requests.</p>'}</section>`).join('')}
      </div></div>`;
  }

  function queue() {
    const stages = new Set(searchRecords().map(r=>r.stage));
    if(queueStage!=='all')stages.add(queueStage);
    return `<div class="header-row">${window.WORTS_UI.pageHead('Request Queue')}</div>
      <section class="request-filters" aria-label="Find requests">
        <goa-form-item label="Search requests"><goa-input name="frcQueueSearch" type="search" value="${esc(queueQuery)}"
          placeholder="Number, title or location" leadingicon="search" width="100%" arialabel="Search requests" debounce="0"></goa-input></goa-form-item>
        <goa-form-item label="Stage"><goa-dropdown name="frcQueueStage" value="${esc(queueStage)}" width="100%" arialabel="Filter by stage">
          <goa-dropdown-item value="all" label="All stages"></goa-dropdown-item>${[...stages].sort().map(value=>
          `<goa-dropdown-item value="${esc(value)}" label="${esc(value)}"></goa-dropdown-item>`).join('')}
        </goa-dropdown></goa-form-item>
      </section><div class="results-summary"><p id="frc-queue-count" role="status"></p>
      <goa-button data-clear-queue type="text" size="compact">Clear filters</goa-button></div>
      <div class="table-wrap requests-table-region" tabindex="0" aria-label="Requests">
        <table><thead><tr><th>Work order</th><th>Summary</th><th>Assigned to</th><th>Stage</th><th id="queue-time-heading">Updated</th>
          <th><span class="sr-only">Details</span></th></tr></thead><tbody></tbody></table>
      </div><p id="frc-no-results" hidden>No requests match these filters.</p>`;
  }

  function filterQueue() {
    const body=main.querySelector('.requests-table-region tbody');
    if(!body)return;
    const results=searchRecords().filter(r=>(queueStage==='all'||r.stage===queueStage) &&
      WORTS_DASHBOARD.matches([r.id,r.title,r.location,r.m.handler,r.type].join(' '),queueQuery));
    body.innerHTML=results.map(row=>WORTS_DASHBOARD.listRow(row,false,!!queueQuery.trim())).join('');
    main.querySelector('.requests-card-region').innerHTML=results.map(WORTS_DASHBOARD.listCard).join('');
    main.querySelector('.requests-table-region').toggleAttribute('data-empty',!results.length);
    main.querySelector('[data-clear-queue]').hidden=!queueQuery&&queueStage==='all';
    main.querySelector('#frc-queue-count').textContent=results.length+(results.length===1?' request':' requests');
    main.querySelector('#frc-no-results').hidden=results.length!==0;
  }

  function activity(request) {
    return '<div class="process-thread activity-history"><h3 class="process-visually-hidden">Activity</h3><ol class="furniture-thread">' +
      [...request.activity].reverse().map(event => `<li>${WORTS_PROCESS.messageHeader(event.actor,event.at)}<p>${esc(event.text)}</p></li>`).join('') +
      '</ol></div>';
  }

  let refresh;
  function render({ top, getScroller, syncNavigation, helpPage }) {
    if (document.documentElement.dataset.demoAuth !== 'in') return;
    const route = location.hash.replace(/^#\//, '') || 'dashboard';
    const [page, ref] = route.split('/');
    const records = requests();
    const request = page === 'request' && records.find(item => encodeURIComponent(item.id) === ref);
    selectedRequest = request?.id || '';
    if (request) request.facts = demo.submittedFacts(request);
    selectedFacts = request?.facts;
    const context = { dashboard: 'Dashboard', requests: 'Request Queue', admin: 'Admin', help: 'Get help' }[page] ||
      (request ? request.id : 'Work order');
    syncNavigation();
    document.title = 'WORTS 2 — ' + context;
    main.classList.add('product-foundations');
    main.classList.toggle('product-request-list', page === 'requests');
    main.classList.toggle('dashboard-example', page === 'dashboard');
    main.classList.toggle('dashboard-pilot', page === 'dashboard');
    const ui = window.WORTS_UI;
    window.FurnitureCmacUI.cleanup();
    main.innerHTML = page === 'dashboard' ? dashboard() : page === 'requests' ? queue() :
      page === 'admin' ? window.WORTS_WORKSPACE.adminPage() : page === 'help' ? helpPage() :
      request ? view.requestPanel(request, { action: staffActions(request), after: activity(request) }) :
      ui.pageHead('Request not found') + '<goa-link><a href="#/requests">Back to Request Queue</a></goa-link>';
    window.WORTS_SURFACES.prepare(main, page);
    if (!request) window.WORTS_WORKSPACE.afterRender(page);
    if (page === 'requests') filterQueue();
    ui.enhance(main);
    if (request) {
      WORTS_PROCESS.bind(main);
      window.FurnitureCmacUI.restore(main, request);
    }
    updateEstimate();
    refresh = () => render({ top: false, getScroller, syncNavigation, helpPage });
    if (top) {
      sessionStorage.setItem('worts-furniture-frc-return', location.hash || '#/dashboard');
      main.focus({ preventScroll: true });
      getScroller().scrollTop = 0;
      WORTS_DASHBOARD.returnToList(page,getScroller());
    }
  }

  document.querySelector('#workspace-notifications')?.remove();
  document.querySelector('[data-nav="requests"]').setAttribute('label', 'Request Queue');
  // GOA sends _change on a later tick, even at debounce=0. Use the latest edit
  // for a submit in the same turn. Keep GOA events for steppers and keyboard input.
  for (const eventName of ['input', '_input', '_change']) {
    main.addEventListener(eventName, event => {
      const field = event.target;
      const name = field.getAttribute('name');
      const quantity = field.matches('[data-quantity]');
      if (quantity || name?.startsWith('purchase-') || name === 'frc-question') {
        const value = eventName === 'input' ? event.composedPath()[0]?.value : event.detail?.value;
        if (value === undefined || field.dataset.currentValue === String(value)) return;
        field.dataset.currentValue = value;
        if (name === 'frc-question') {
          main.querySelector('[data-use-question]')?.toggleAttribute('hidden',!!value);
          main.querySelector('#frc-question-panel .furniture-error').textContent = '';
          return;
        }
        if (quantity) {
          const row = field.closest('.furniture-estimator-row');
          row.querySelector('.frc-proposal-match').hidden = !(Number(value) > 0);
        } else {
          field.removeAttribute('error');
          field.closest('goa-form-item')?.removeAttribute('error');
        }
        updateEstimate();
        return;
      }
      if (eventName === 'input') return;
      if (name === 'frcQueueSearch') queueQuery = event.detail?.value || '';
      else if (name === 'frcQueueStage') queueStage = event.detail?.value || 'all';
      else return;
      filterQueue();
    });
  }
  function toggleQuestion(open) {
    const panel = main.querySelector('#frc-question-panel');
    if (!panel) return;
    panel.hidden = !open;
    if (open) panel.setAttribute('open','true');
    else {
      panel.removeAttribute('open');
      requestAnimationFrame(()=>WORTS_UI.focusControl(main.querySelector('[data-question-open]')));
    }
  }
  main.addEventListener('_close',event=>{
    if (event.target.id === 'frc-question-panel') toggleQuestion(false);
  },true);
  main.addEventListener('_click', event => {
    if (event.target.matches('[data-question-open]')) return toggleQuestion(true);
    if (event.target.matches('[data-question-cancel]')) return toggleQuestion(false);
    if (event.target.matches('[data-use-question]')) {
      const field = main.querySelector('#frc-question');
      if (!window.FurnitureCmacUI.read(main,'frc-question')) {
        const prompt = 'What is the clear width under each desk? Please include the room or desk number and the width in millimetres.';
        field.setAttribute('value',prompt);
        field.dataset.currentValue = prompt;
        field.dataset.edited = 'true';
        event.target.hidden = true;
        main.querySelector('#frc-question-panel .furniture-error').textContent = '';
      }
      WORTS_UI.focusControl(field);
      return;
    }
    if(event.target.closest('[data-clear-queue]')){
      queueQuery='';queueStage='all';refresh();
      window.WORTS_UI.focusControl(main.querySelector('[name="frcQueueSearch"]'));
      return;
    }
    if (selectedRequest && event.target.closest('[data-cmac-action="retry"]')) {
      window.FurnitureCmacUI.restore(main, requests().find(item => item.id === selectedRequest));
      return;
    }
    const control = event.target.closest('goa-button[data-demo-action]');
    if (!control || !selectedRequest) return;
    try {
      const request = demo.act(selectedRequest, control.dataset.demoAction, {
        revision: Number(control.closest('#furniture-coordination').dataset.revision),
        message: window.FurnitureCmacUI.read(main, 'frc-question'), quantities: readQuantities(), purchase: readPurchase(),
        matchNotes: Object.fromEntries([...main.querySelectorAll('[data-match-note]')].map(control =>
          [control.dataset.matchNote, control.value]))
      });
      refresh();
      document.querySelector('#announcer').textContent = label(request);
      main.querySelector('#case-title')?.focus();
    } catch (error) {
      const field = error.field && main.querySelector('[name="' + error.field + '"]');
      if (field) {
        field.setAttribute('error', 'true');
        field.closest('goa-form-item').setAttribute('error', error.message);
        const section = field.closest('goa-details');
        if (section) section.setAttribute('open','true');
        field.scrollIntoView({ block: 'nearest' });
        window.WORTS_UI.focusControl(field);
      } else if (control.dataset.demoAction==='ask') view.showError(main.querySelector('#frc-question-panel'),error);
      else view.showError(main, error);
    }
  });
  window.addEventListener('storage', event => { if (event.key === demo.key && window.FurnitureCmacUI.canRefresh(main, event)) refresh?.(); });
  window.WORTS_FRC = { render, searchRecords, canAct };
})();
