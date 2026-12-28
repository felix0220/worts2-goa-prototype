(() => {
  'use strict';

  if (new URLSearchParams(location.search).get('role') !== 'frc') return;

  const demo = window.FurnitureDemo;
  const view = window.FurnitureView;
  const { esc, button, badge, timestamp, money, errorSlot } = view;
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
      ${text('purchase-matchNote', 'Match to request (internal, optional)', previous?.matchNote)}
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
    const rows = matching.map(item => {
      const prior = previous.find(line => line.id === item.id);
      const expected = requested.find(line => line.id === item.id)?.quantity;
      const quantity = previous.length ? (prior?.quantity || 0) :
        requested.length ? Math.min(item.stock ?? Infinity, expected || 0) :
        item.id === preferred?.id ? defaultQuantity : item.type === 'New' ? request.facts.quantity - defaultQuantity : 0;
      return `<div class="furniture-estimator-row">
        <div><div class="requirement-title"><h3>${esc(item.name)}</h3>${expected ? badge(expected + ' requested', 'information') : ''}</div>
          <p class="furniture-meta">${item.type === 'Recycled' ? 'No charge · ' + item.stock + ' in warehouse' :
            'New · ' + money(item.unit) + ' furniture + ' + money(item.delivery) + ' delivery per item'}</p>
          <goa-details heading="Preview furniture">${view.photo(item)}${view.specs(item)}</goa-details></div>
        <goa-form-item class="quote-quantity" label="Quantity">
          <goa-input type="number" size="compact" name="quantity-${esc(item.id)}" debounce="0"
            data-quantity="${esc(item.id)}" arialabel="${esc(item.name + ' quantity')}" value="${quantity}"
            min="0" step="1" width="100%" textalign="right"></goa-input>
        </goa-form-item>
        <div class="frc-proposal-match" ${quantity || prior?.matchNote ? '' : 'hidden'}>
          <goa-form-item label="Match to request (internal, optional)">
            <goa-textarea data-match-note="${esc(item.id)}" arialabel="${esc('Match to request for ' + item.name)}"
              value="${esc(prior?.matchNote || '')}" width="100%" maxwidth="100%" rows="2"></goa-textarea>
          </goa-form-item>
        </div></div>`;
    }).join('');
    const missing = demo.incompleteProposal(request);
    return `<section class="furniture-card frc-quote"><h2>Prepare proposal</h2>
      ${missing ? `<goa-callout type="important" heading="Previous proposal incomplete">${esc(missing)} Prepare a new version to continue.</goa-callout>` : ''}
      <div class="furniture-estimator">${rows}</div>
      ${purchase ? purchaseEditor(purchase, previous.find(item => item.id === purchase.id)) : ''}
      <div class="estimate-review"><p id="quote-estimate" role="status"></p>
        <div class="furniture-actions">${button('Prepare proposal', 'prepare')}</div>
      </div>${errorSlot()}</section>`;
  }

  function staffActions(request) {
    if (request.stage === 'received') {
      return `<section class="furniture-card intake-decision">
        <h2>Initial review</h2>${button('Start review', 'claim')}</section>`;
    }
    if (['reviewing', 'response'].includes(request.stage)) {
      const requester = window.WORTS_PRODUCT.initial(request.id)?.order?.snapshot?.name || demo.people.requester?.name || 'the requester';
      return `<section class="furniture-card intake-decision">
        <h2>${request.stage === 'response' ? 'Review response' : 'Review request'}</h2>
        ${button('Assign to Furniture Coordinator', 'assign')}
        <goa-details heading="Ask for more information" maxwidth="100%">
          <div class="frc-question">
            <goa-form-item label="What do you need from ${esc(requester)}?" requirement="required">
              <goa-textarea id="frc-question" name="frc-question" rows="3" width="100%" maxwidth="100%"
                arialabel="Information needed from ${esc(requester)}"></goa-textarea>
            </goa-form-item>
            ${button('Request information', 'ask', 'secondary')}
          </div>
        </goa-details>${errorSlot()}</section>`;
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
    node.innerHTML = `<span>${badge(coverage, invalid || mismatch || pending ? 'important' : 'success')} ${invalid ? '' : esc(count)}</span>${price ? `<strong>${esc(price)}</strong>` : ''}`;
  }

  const href = id => '#/request/' + encodeURIComponent(id) + '/activity';
  const updated = request => [request.createdAt, ...request.activity.map(event => event.at),
    ...request.thread.map(message => message.at)].sort().at(-1);
  const label = request => demo.stageFor(request).label;
  const requests = () => demo.get().requests.sort((a, b) => updated(b).localeCompare(updated(a)));
  const locationFor = request => [request.facts.building, request.facts.room].filter(Boolean).join(' · ');

  function searchRecords() {
    return requests().map(request => ({
      id: request.id, draft: false, title: request.facts.title, location: locationFor(request),
      stage: label(request), type: request.facts.subtype, href: href(request.id)
    }));
  }

  function card(request) {
    const { facts } = request;
    return window.WORTS_REQUEST_CARD.order({
      id: request.id, d: { order: { snapshot: { title: facts.title, building: facts.building, floor: facts.room } } },
      m: { stage: label(request) }, time: updated(request), action: demo.stageFor(request).next
    });
  }

  function dashboard(records) {
    const firstName = demo.people.frc.name.split(' ')[0];
    const metrics = [
      ['Needs review', records.filter(request => ['received', 'response'].includes(request.stage)).length],
      ['Being handled', records.filter(request => ['reviewing', 'assigned', 'changes'].includes(request.stage)).length],
      ['Waiting for a reply', records.filter(request => ['information', 'ready', 'shared'].includes(request.stage)).length]
    ];
    return `<div class="dashboard-page"><header class="dashboard-greeting"><div class="dashboard-greeting__content">
      <goa-text as="h1" size="heading-m" mt="none" mb="none">Welcome, ${esc(firstName)}</goa-text>
      <span class="dashboard-greeting__subtitle">Furniture requests and coordinator handoffs</span></div></header>
      <section class="dashboard-summary" aria-label="Workload"><div class="product-stage-counts frc-workload">${metrics.map(([title, count]) =>
        `<div><span>${title}</span><strong>${count}</strong></div>`).join('')}</div></section>
      <goa-container type="non-interactive" accent="thick" padding="compact">
        <div slot="title" class="frc-panel-title"><goa-text as="h2" size="heading-xs" mt="none" mb="none">Request queue</goa-text>
          <goa-link><a href="#/requests">View all requests</a></goa-link></div>
        <div class="request-card-list">${records.slice(0, 5).map(card).join('') || '<p>No requests in the queue.</p>'}</div>
      </goa-container></div>`;
  }

  function queue() {
    return `<div class="header-row">${window.WORTS_UI.pageHead('Request Queue')}</div>
      <section class="request-filters" aria-label="Find requests">
        <goa-form-item label="Search requests"><goa-input name="frcQueueSearch" type="search" value="${esc(queueQuery)}"
          placeholder="Reference, title or location" leadingicon="search" width="100%" arialabel="Search requests" debounce="0"></goa-input></goa-form-item>
        <goa-form-item label="Stage"><goa-dropdown name="frcQueueStage" value="${queueStage}" width="100%" arialabel="Filter by stage">
          <goa-dropdown-item value="all" label="All stages"></goa-dropdown-item>${Object.entries(demo.stages).map(([key, stage]) =>
          `<goa-dropdown-item value="${key}" label="${esc(stage.label)}"></goa-dropdown-item>`).join('')}
        </goa-dropdown></goa-form-item>
      </section><div class="results-summary"><h2 data-goa-size="heading-s">Requests</h2><p id="frc-queue-count" role="status"></p></div>
      <div class="table-wrap requests-table-region" tabindex="0" aria-label="Requests">
        <table><thead><tr><th>Work order</th><th>Location</th><th>Stage</th><th>Updated</th></tr></thead><tbody></tbody></table>
      </div><p id="frc-no-results" hidden>No requests match these filters.</p>`;
  }

  function filterQueue(records = requests()) {
    const body = main.querySelector('.requests-table-region tbody');
    if (!body) return;
    const query = queueQuery.trim().toLowerCase();
    const results = records.filter(request => (queueStage === 'all' || request.stage === queueStage) &&
      [request.id, request.facts.title, locationFor(request)].join(' ').toLowerCase().includes(query));
    body.innerHTML = results.map(request => `<tr data-request-row data-grid="row" data-reference="${esc(request.id)}">
      <td data-grid="cell"><goa-link><a href="${href(request.id)}">${esc(request.id)}</a></goa-link>
        <goa-text as="div" size="body-xs" color="secondary" mt="none" mb="none">${esc(request.facts.title)}</goa-text></td>
      <td data-grid="cell">${esc(locationFor(request))}</td><td data-grid="cell">${badge(label(request))}</td>
      <td data-grid="cell"><time datetime="${esc(updated(request))}">${timestamp(updated(request))}</time></td></tr>`).join('');
    main.querySelector('.requests-card-region').innerHTML = results.map(card).join('');
    main.querySelector('#frc-queue-count').textContent = results.length + (results.length === 1 ? ' request' : ' requests');
    main.querySelector('#frc-no-results').hidden = results.length !== 0;
  }

  function activity(request) {
    return '<section class="furniture-card activity-history"><h2>Activity</h2><ol class="furniture-thread">' +
      [...request.activity].reverse().map(event => `<li><div class="furniture-thread-head"><strong>${esc(event.actor)}</strong>
        <time datetime="${esc(event.at)}">${timestamp(event.at)}</time></div><p>${esc(event.text)}</p></li>`).join('') +
      '</ol></section>';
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
    main.innerHTML = page === 'dashboard' ? dashboard(records) : page === 'requests' ? queue() :
      page === 'admin' ? window.WORTS_WORKSPACE.adminPage() : page === 'help' ? helpPage() :
      request ? view.requestPanel(request, { queue: 'Request Queue', action: staffActions(request), after: activity(request) }) :
      ui.pageHead('Request not found') + '<goa-link><a href="#/requests">Back to Request Queue</a></goa-link>';
    window.WORTS_SURFACES.prepare(main, page);
    if (!request) window.WORTS_WORKSPACE.afterRender(page);
    if (page === 'requests') filterQueue(records);
    ui.enhance(main);
    if (request) window.FurnitureCmacUI.restore(main, request);
    updateEstimate();
    refresh = () => render({ top: false, getScroller, syncNavigation, helpPage });
    if (top) {
      sessionStorage.setItem('worts-furniture-frc-return', location.hash || '#/dashboard');
      main.focus({ preventScroll: true });
      getScroller().scrollTop = 0;
    }
  }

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
        if (name === 'frc-question') return;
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
  main.addEventListener('_click', event => {
    if (selectedRequest && event.target.closest('[data-cmac-action="retry"]')) {
      window.FurnitureCmacUI.restore(main, requests().find(item => item.id === selectedRequest));
      return;
    }
    const control = event.target.closest('goa-button[data-demo-action]');
    if (!control || !selectedRequest) return;
    try {
      const request = demo.act(selectedRequest, control.dataset.demoAction, {
        message: window.FurnitureCmacUI.read(main, 'frc-question'), quantities: readQuantities(), purchase: readPurchase(),
        matchNotes: Object.fromEntries([...main.querySelectorAll('[data-match-note]')].map(control =>
          [control.dataset.matchNote, control.value]))
      });
      refresh();
      document.querySelector('#announcer').textContent = label(request);
      main.querySelector('#case-title')?.focus({ preventScroll: true });
    } catch (error) {
      const field = error.field && main.querySelector('[name="' + error.field + '"]');
      if (field) {
        field.setAttribute('error', 'true');
        field.closest('goa-form-item').setAttribute('error', error.message);
        const section = field.closest('goa-details');
        if (section) section.setAttribute('open','true');
        field.scrollIntoView({ block: 'nearest' });
        window.WORTS_UI.focusControl(field);
      } else view.showError(main, error);
    }
  });
  window.addEventListener('storage', event => { if (event.key === demo.key) refresh?.(); });
  window.WORTS_FRC = { render, searchRecords };
})();
