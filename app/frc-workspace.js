(() => {
  'use strict';

  if (new URLSearchParams(location.search).get('role') !== 'frc') return;

  const demo = window.FurnitureDemo;
  const view = window.FurnitureView;
  const { esc, button, badge, timestamp, money, messageField, errorSlot } = view;
  const main = document.querySelector('#main');
  let selectedRequest = '';
  let queueQuery = '';
  let queueStage = 'all';

  function quoteEditor(request) {
    const previous = request.proposals.at(-1)?.lines || [];
    const requested = request.facts.items || [];
    const matching = demo.inventory.filter(item => ((requested.length ? requested.some(line=>line.kind===item.kind) : window.WORTS_INVENTORY.matches(item, request.facts.item)) || previous.some(line=>line.id===item.id)) && (request.facts.subtype !== 'Recycle' || item.type === 'Recycled'));
    if (!matching.length) {
      return '<goa-callout type="information" heading="No matching catalogue items">' +
        'No suitable sample inventory is listed for this furniture type. Specifications and sourcing still need confirmation.' +
        '</goa-callout>';
    }
    const preferred = demo.asset(request.preference);
    const defaultQuantity = preferred ? Math.min(preferred.stock, request.facts.quantity) : 0;
    const rows = matching.map(item => {
      const quantity = previous.length ? (previous.find(line => line.id === item.id)?.quantity || 0) :
        requested.length ? Math.min(item.stock ?? Infinity, requested.find(line=>line.id===item.id)?.quantity || 0) : item.id === preferred?.id ? defaultQuantity : item.type === 'New' && request.facts.subtype !== 'Recycle' ? request.facts.quantity - defaultQuantity : 0;
      return '<div class="furniture-estimator-row"><div><h3>' + esc(item.name) + '</h3>' +
        '<p class="furniture-meta">' + (item.type === 'Recycled' ? 'Recycled · No charge · ' + item.stock + ' sample units' :
          'New · ' + money(item.unit) + ' furniture + ' + money(item.delivery) + ' delivery per item') + '</p>' +
        '<goa-details heading="Preview furniture">' + view.photo(item) + view.specs(item) + '</goa-details></div>' +
        '<label class="furniture-field"><span>Quantity</span><input type="number" inputmode="numeric" min="0" step="1" ' +
        'data-quantity="' + esc(item.id) + '" aria-label="' + esc(item.name + ' quantity') + '" value="' +
        quantity + '"></label>' +
        '<div class="frc-proposal-match"><goa-form-item label="Match to request (optional)" helptext="Describe known similarities, differences or fit checks for this item.">' +
        '<goa-textarea data-match-note="' + esc(item.id) + '" arialabel="' + esc('Match to request for ' + item.name) +
        '" value="' + esc(previous.find(line => line.id === item.id)?.matchNote || '') +
        '" width="100%" maxwidth="100%" rows="2"></goa-textarea></goa-form-item></div></div>';
    }).join('');
    return '<section class="furniture-card"><h2>Prepare proposal</h2><p>Choose ' + request.facts.quantity +
      (requested.length ? ' items, keeping each requested type and quantity. ' : ' items. ') + 'Warehouse recycled furniture is provided at no charge.</p><div class="furniture-estimator">' +
      rows + '</div><p id="quote-estimate" aria-live="polite"></p>' + errorSlot() + '<div class="furniture-actions">' +
      button('Prepare proposal', 'prepare') + '</div></section>';
  }

  function staffActions(request) {
    if (request.stage === 'received') {
      return '<section class="furniture-card"><h2>Initial review</h2><p>Review the request details and confirm any missing information.</p>' +
        button('Start review', 'claim') + '</section>';
    }
    if (['reviewing', 'response'].includes(request.stage)) {
      return '<section class="furniture-card"><h2>' + (request.stage === 'response' ? 'Review response' : 'Review request') +
        '</h2>' + messageField('frc-question', 'Information needed from Kevin', 'For example, confirm the desk clearance and seat height needed.') +
        errorSlot() + '<div class="furniture-actions">' + button('Request information', 'ask', 'secondary') +
        button('Assign to Furniture Coordinator', 'assign') + '</div></section>';
    }
    if (['assigned', 'changes'].includes(request.stage)) return quoteEditor(request);
    return '';
  }

  function readQuantities() {
    return Object.fromEntries([...main.querySelectorAll('[data-quantity]')].map(input => [input.dataset.quantity, input.value]));
  }

  function updateEstimate() {
    const node = main.querySelector('#quote-estimate');
    if (!node) return;
    const quantities = readQuantities();
    const lines = demo.inventory.map(item => ({ ...item, quantity: Math.max(0, Number(quantities[item.id]) || 0) }));
    const total = demo.totals(lines);
    const count = total.quantity + (total.quantity === 1 ? ' item' : ' items');
    node.textContent = total.newQuantity ? count + ' · Estimated new-furniture total ' + money(total.furniture + total.delivery) + ' CAD' :
      count + (total.quantity ? ' · No charge' : ' selected');
  }

  const href = id => '#/request/' + encodeURIComponent(id) + '/activity';
  const updated = request => [request.createdAt, ...request.activity.map(event => event.at),
    ...request.thread.map(message => message.at)].sort().at(-1);
  const label = request => demo.stages[request.stage].label;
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
  main.addEventListener('input', event => {
    if (event.target.matches('[data-quantity]')) updateEstimate();
  });
  for (const eventName of ['_input', '_change']) {
    main.addEventListener(eventName, event => {
      const name = event.target.getAttribute('name');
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
        message: main.querySelector('#frc-question')?.value, quantities: readQuantities(),
        matchNotes: Object.fromEntries([...main.querySelectorAll('[data-match-note]')].map(control =>
          [control.dataset.matchNote, control.value]))
      });
      refresh();
      document.querySelector('#announcer').textContent = label(request);
      main.querySelector('#case-title')?.focus({ preventScroll: true });
    } catch (error) {
      view.showError(main, error);
    }
  });
  window.addEventListener('storage', event => { if (event.key === demo.key) refresh?.(); });
  window.WORTS_FRC = { render, searchRecords };
})();
