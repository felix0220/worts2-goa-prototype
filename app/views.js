(() => {
  'use strict';

  const demo = window.FurnitureDemo;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[character]));
  const currency = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' });
  const money = cents => currency.format(cents / 100);
  const timestamp = time => new Date(time).toLocaleString('en-CA', {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Toronto'
  });
  const button = (label, action, type = 'primary', value = '') =>
    '<goa-button type="' + type + '" data-demo-action="' + esc(action) +
      '" data-value="' + esc(value) + '">' + esc(label) + '</goa-button>';
  const badge = (label, type = 'information') =>
    '<goa-badge type="' + type + '" content="' + esc(label) + '"></goa-badge>';
  const icon = name => '<goa-icon type="' + name + '" size="medium" aria-hidden="true"></goa-icon>';

  function photo(item) {
    const href = esc(item.image?.src || ('assets/' + item.photo + '.jpg'));
    const illustration = item.image?.style === 'illustration';
    return '<figure class="furniture-photo"><a href="' + href + '" target="_blank" rel="noopener">' +
      '<img src="' + href + '" width="1600" height="800" loading="lazy" decoding="async" alt="' +
      esc(item.image?.alt || item.name + ', front view, side view and close-up') + '"></a>' +
      '<figcaption>' + (illustration ? 'Catalogue drawing <span>Illustrative sample</span>' : 'Front · Side · Detail <span>Illustrative photos</span>') + '</figcaption></figure>'; 
  }

  function specs(item) {
    const pairs = [
      ['Overall width', item.width + ' mm'], ['Overall depth', item.depth + ' mm'],
      ['Overall height', item.height ? item.height + ' mm' : 'Awaiting measurement'],
      ...(item.seat ? [['Seat height', item.seat + ' mm']] : []), ['Materials', item.upholstery], ['Adjustments', item.adjustment]
    ];
    return '<dl class="furniture-specs">' + pairs.map(([name, value]) =>
      '<div><dt>' + name + '</dt><dd>' + esc(value) + '</dd></div>').join('') +
      '</dl><p class="furniture-condition"><strong>Condition · ' + esc(item.condition) +
      '</strong><br>' + esc(item.note) + '</p>';
  }

  function catalogueCard(item, options = {}) {
    const chosen = options.selected === item.id;
    return '<article class="furniture-card furniture-inventory-card' + (chosen ? ' is-selected' : '') +
      '"><div class="furniture-card-heading"><div><p class="furniture-meta">' + esc(item.id) + '</p><h3>' +
      esc(item.name) + '</h3></div>' + badge(item.type, item.type === 'Recycled' ? 'success' : 'information') +
      '</div>' + photo(item) + '<p class="furniture-meta">' +
      esc(item.stock === null ? 'Supplier option' : item.stock + ' in sample inventory') + ' · ' +
      esc(item.condition) + ' condition</p><goa-details heading="Dimensions and specifications">' +
      specs(item) + '</goa-details>' + (options.pick ?
        '<div class="furniture-actions">' + button(chosen ? 'Remove preference' : 'Prefer this chair',
          chosen ? 'remove-preference' : 'pick', chosen ? 'secondary' : 'primary', item.id) + '</div>' : '') +
      '</article>';
  }

  function facts(request, deliveryTiming = window.WORTS_REQUEST_STATUS.forReference(request.id, {record:request}).deliveryTiming) {
    const info = request.facts;
    const fields = [
      ['Furniture', info.items?.length ? info.items.map(l=>l.quantity+' × '+l.name).join('; ') : info.quantity + ' × ' + info.item], ['Request type', info.subtype],
      ['Receiving location', [info.building, info.room].filter(Boolean).join(' · ')]
    ];
    const preferred = request.preferenceSnapshot || demo.asset(request.preference);
    if (preferred && !info.items?.length) fields.push(['Preferred item', preferred.name + ' · ' + preferred.id]);
    return '<dl class="furniture-specs furniture-facts">' + fields.map(([name, value]) =>
      '<div><dt>' + esc(name) + '</dt><dd>' + esc(value) + '</dd></div>').join('') + '</dl>' +
      (window.WORTS_TIMING ? WORTS_TIMING.summary(info,{proposal:request.proposals.at(-1),reference:request.id,deliveryTiming}) : '') +
      (info.description ? '<p class="furniture-copy">' + esc(info.description) + '</p>' : '') +
      (info.attachments.length ? '<p class="furniture-meta">Attachments · ' +
        info.attachments.map(file => esc(file.name)).join(', ') + '</p>' : '') +
      (info.items?.length ? requestedItems(info.items) : request.preferenceSnapshot ? preferredItem(request.preferenceSnapshot, info.quantity) : '');
  }

  function requestedItems(lines) {
    return '<div class="furniture-request-lines" role="list" aria-label="Requested furniture">'+lines.map(l=>`<article class="furniture-request-line" role="listitem" data-requested-item="${esc(l.id)}"><img src="${esc(l.image?.src || ('assets/'+l.photo+'.jpg'))}" width="104" height="64" alt="${esc(l.name)}"><div><h3>${esc(l.quantity)} × ${esc(l.name)}</h3><p class="furniture-meta">${esc(l.id)} · ${esc(l.kind)} · No charge</p><p class="furniture-meta">${l.width} × ${l.depth} mm · ${esc(l.condition)}</p><goa-details heading="Specifications for ${esc(l.name)}">${specs(l)}</goa-details></div></article>`).join('')+'</div>';
  }
  function preferredItem(item, quantity) {
    return `<section class="furniture-card furniture-preference-summary"><h3>Preferred recycled furniture</h3><div class="furniture-line-grid">${photo(item)}<div><h4>${esc(item.name)}</h4><p class="furniture-meta">${esc(item.id)} · Catalogue revision ${esc(item.revision || 'Not recorded')}</p><p><strong>${esc(quantity)} requested · No charge</strong></p><p>${item.width} × ${item.depth} mm · ${esc(item.condition)} condition</p><p class="furniture-meta">Preference only. The furniture team confirms availability and the proposed quantity.</p></div></div><goa-details heading="Preferred item specifications">${specs(item)}</goa-details></section>`;
  }

  function status(request) {
    const stage = demo.stageFor(request);
    const recycledSelection = request.stage === 'accepted' &&
      !request.proposals.at(-1)?.lines.some(item => item.type === 'New');
    const next = recycledSelection ? 'Coordinator to confirm availability and delivery arrangements.' : stage.next;
    return '<div class="furniture-status">' + badge(stage.label, request.stage === 'accepted' ? 'success' : 'information') +
      '<div><strong>' + esc(stage.owner) + '</strong><p>' + esc(next) + '</p></div></div>';
  }

  function thread(request) {
    return '<section class="furniture-card conversation"><h2>Conversation</h2>' +
      (request.thread.length ? '<ol class="furniture-thread">' + request.thread.map(message =>
        '<li><div class="furniture-thread-head"><strong>' + esc(message.actor) + '</strong><time datetime="' +
        esc(message.at) + '">' + timestamp(message.at) + '</time></div><p>' + esc(message.text) + '</p>' +
        (message.files?.length ? window.FurnitureCmacUI.evidence(message.files, request.id) : '') + '</li>').join('') +
        '</ol>' : '<p class="furniture-meta">Messages about this request will appear here.</p>') + '</section>';
  }

  function feedback(request) {
    const email = [...request.emails].reverse().find(item => item.decision);
    if (!email) return '';
    const decision = email.decision;
    return '<goa-callout type="' + (decision.choice === 'accepted' ? 'success' : 'information') +
      '" heading="' + (decision.choice === 'accepted' ? 'Selection confirmed' : 'Changes requested') +
      '"><p>' + esc(decision.person || email.to || 'Client') + ' · Proposal v' + email.proposal.version + ' · ' + timestamp(decision.at) + '</p>' +
      (decision.note ? '<p class="furniture-copy">' + esc(decision.note) + '</p>' : '') +
      '</goa-callout>';
  }

  function quote(rawProposal) {
    const proposal = window.WORTS_PRICING?.normalize(rawProposal) || rawProposal;
    const totals = proposal.totals || demo.totals(proposal.lines);
    const recycled = totals.quantity - totals.newQuantity;
    const chairs = proposal.lines.every(item => /chair/i.test(item.kind || item.name));
    const itemNoun = chairs ? 'chairs' : 'items';
    const summary = totals.newQuantity > 0 ?
      '<div class="furniture-quote-total"><div><span class="furniture-meta">' + (chairs ? 'Estimated new-chair total' : 'Estimated new-furniture total') + ' · CAD</span><strong>' +
      money(totals.furniture + totals.delivery) + '</strong></div>' +
      '<dl><div><dt>New ' + itemNoun + ' · ' + totals.newQuantity + '</dt><dd>' + money(totals.furniture) + '</dd></div>' +
      '<div><dt>New-item delivery</dt><dd>' + money(totals.delivery) + '</dd></div>' +
      (recycled ? '<div><dt>Recycled ' + itemNoun + ' · ' + recycled + '</dt><dd>No charge</dd></div>' : '') +
      '</dl></div><p class="furniture-meta">Tax treatment: ' + esc(proposal.taxBasis || 'Not recorded') + '. Availability and delivery dates are confirmed separately.</p>' :
      '<div class="furniture-card"><p><strong>' + totals.quantity + (chairs ? (totals.quantity === 1 ? ' recycled chair' : ' recycled chairs') : (totals.quantity === 1 ? ' recycled furniture item' : ' recycled furniture items')) +
      '</strong> · Provided by the warehouse at no charge</p>' +
      '<p class="furniture-meta">Availability and delivery dates are confirmed separately.</p></div>';
    return '<section class="furniture-quote">' + summary +
      proposal.lines.map(item =>
        '<article class="furniture-card furniture-line"><div class="furniture-card-heading"><div><p class="furniture-meta">' +
        esc(item.id) + '</p><h3>' + esc(item.name) + '</h3></div>' +
        badge(item.type, item.type === 'Recycled' ? 'success' : 'information') + '</div>' +
        '<div class="furniture-line-grid">' + photo(item) + '<div class="furniture-line-info">' +
        '<p><strong>' + item.quantity + ' ' + (/chair/i.test(item.kind || item.name) ? (item.quantity === 1 ? 'chair' : 'chairs') : (item.quantity === 1 ? 'item' : 'items')) + '</strong> · ' + esc(item.timing) + '</p>' +
        (item.type === 'New' ? '<dl><div><dt>Furniture</dt><dd>' + money(item.furnitureTotal ?? item.unit * item.quantity) + '</dd></div>' +
          '<div><dt>Delivery</dt><dd>' + money(item.deliveryTotal ?? item.delivery * item.quantity) + '</dd></div></dl>' : '') +
        '<p class="furniture-dimensions"><strong>' + item.width + ' × ' + item.depth +
        ' mm</strong> overall width × depth' + (item.seat ? '<br>Seat height ' + esc(item.seat) + ' mm' : '<br>Overall height ' + esc(item.height || 'Awaiting measurement') + (item.height ? ' mm' : '')) + '</p></div></div>' +
        '<goa-details heading="All dimensions, condition and specifications">' + specs(item) +
        '</goa-details></article>').join('') + '</section>';
  }

  function proposalDetails(rawProposal, facts, deliveryTiming) {
    const proposal = window.WORTS_PRICING.normalize(rawProposal);
    const timing = window.WORTS_TIMING;
    const requested = facts.items?.length ? facts.items : [{ quantity: facts.quantity, name: facts.item }];
    const requestedItems = requested.filter(item => item.name).map(item =>
      [item.quantity, item.name].filter(Boolean).join(' × ')).join(', ');
    const rows = (entries, classes = 'furniture-specs') => `<dl class="${classes}">${entries.map(([label, value]) =>
      `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
    const estimate = deliveryTiming?.estimated;
    const booking = timing.confirmedDelivery(deliveryTiming);
    const { totals } = proposal;

    return `<div class="f03-proposal furniture-stack">
      <p><strong>Requested furniture</strong> · ${esc(requestedItems || 'Not recorded')}</p>
      <section class="furniture-quote-total" aria-label="Proposal costs">
        <div><span class="furniture-meta">${totals.newQuantity ? 'Estimated total · CAD' : 'Recycled warehouse furniture'}</span>
        <strong>${totals.newQuantity ? money(proposal.total) : 'No charge'}</strong></div>
        ${totals.newQuantity ? rows([['New furniture', money(totals.furniture)], ['New-item delivery', money(totals.delivery)],
          ...(totals.quantity > totals.newQuantity ? [['Recycled furniture', 'No charge']] : [])]) : ''}
      </section>
      ${totals.newQuantity ? `<p class="furniture-meta">Tax treatment: ${esc(proposal.taxBasis)}. ${esc(proposal.costSource)}</p>` : ''}
      ${proposal.lines.map(item => {
        const recycled = item.type === 'Recycled';
        const required = timing.value(facts, timing.separate(facts) ? (recycled ? 'dateRecycled' : 'dateNew') : 'date');
        const expected = item.timing?.trim();
        const hasEstimate = expected && !/^(to be confirmed|not confirmed|not recorded)$/i.test(expected);
        const dimensions = item.width && item.depth ? item.width + ' × ' + item.depth + ' mm' : '';
        const specRows = [
          ['Overall width', item.width && item.width + ' mm'], ['Overall depth', item.depth && item.depth + ' mm'],
          ['Overall height', item.height && item.height + ' mm'], ['Seat height', item.seat && item.seat + ' mm'],
          ['Materials', item.upholstery], ['Adjustments', item.adjustment], ['Condition', item.condition]
        ].filter(([, value]) => value);
        return `<article class="furniture-card furniture-line">
          <div class="furniture-card-heading"><div>${!item.id.startsWith('proposal-line-') ? `<p class="furniture-meta">${esc(item.id)}</p>` : ''}
          <h3>${esc(item.quantity)} × ${esc(item.name)}</h3></div>
          ${badge(item.type, recycled ? 'success' : 'information')}</div>
          <div class="furniture-line-grid">
            ${item.image?.src || item.photo ? photo(item) : '<p class="f03-image-unavailable">No image supplied</p>'}
            <div class="furniture-line-info">
              ${dimensions ? `<p><strong>${esc(dimensions)}</strong> overall width × depth</p>` : ''}
              ${item.seat ? `<p>Seat height: ${esc(item.seat)} mm</p>` : ''}
              ${item.upholstery ? `<p>${esc(item.upholstery)}</p>` : ''}
              ${item.condition ? `<p>Condition: ${esc(item.condition)}</p>` : ''}
              <p class="furniture-copy"><strong>Match to request</strong><br>${esc(item.matchNote?.trim() || 'No matching or suitability note was supplied.')}</p>
              ${rows(recycled ? [['Furniture cost', 'No charge']] :
                [['Furniture estimate', money(item.furnitureTotal)], ['Delivery estimate', money(item.deliveryTotal)]])}
            </div>
          </div>
          ${specRows.length || item.note ? `<goa-details heading="All dimensions, condition and specifications">
            ${specRows.length ? rows(specRows) : ''}${item.note ? `<p class="furniture-copy">${esc(item.note)}</p>` : ''}
          </goa-details>` : '<p class="furniture-meta">No specifications supplied.</p>'}
          <div class="f03-item-timing">${rows([['Required on site', timing.validDate(required) ? required : 'Not provided'],
            ['Estimated delivery', hasEstimate ? expected : 'No estimate recorded'],
            ['Confirmed delivery for this item', 'Not recorded separately']])}</div>
        </article>`;
      }).join('')}
      <section class="f03-work-order-timing" aria-label="Work order delivery timing">
        <h3>Work order delivery timing</h3>
        ${rows([['Estimated date', timing.validDate(estimate?.date) ? [estimate.date, estimate.source].filter(Boolean).join(' · ') : 'No date recorded'],
          ['Confirmed date', booking ? timing.confirmedLabel(deliveryTiming) : 'Not confirmed']])}
      </section>
    </div>`;
  }

  function requestPanel(request, options) {
    const proposal = request.proposals.at(-1);
    return `<section id="furniture-coordination" class="furniture-bridge furniture-stack" data-ref="${esc(request.id)}">
      <nav class="breadcrumb" aria-label="Breadcrumb"><goa-link><a href="#/requests">${esc(options.queue)}</a></goa-link>
        <span aria-hidden="true">/</span><span aria-current="page">${esc(request.id)}</span></nav>
      <header class="request-header"><h1 id="case-title" tabindex="-1">${esc(request.facts.title)}</h1></header>
      ${status(request)}
      <section class="furniture-card record-summary"><h2>Request details</h2>${facts(request)}${options.attachments || ''}</section>
      ${thread(request)}${feedback(request)}${options.action || ''}
      ${proposal ? `<section class="furniture-card"><h2>Proposal v${proposal.version}</h2>${quote(proposal)}</section>` : ''}
      ${options.after || ''}</section>`;
  }

  function messageField(id, label, placeholder = '') {
    return '<label class="furniture-field" for="' + id + '"><span>' + esc(label) +
      '</span><textarea id="' + id + '" maxlength="2000" rows="3" placeholder="' +
      esc(placeholder) + '"></textarea></label>';
  }

  function errorSlot() {
    return '<div class="furniture-error" role="alert" tabindex="-1"></div>';
  }

  function showError(root, error) {
    const slot = root.querySelector('.furniture-error');
    if (slot) {
      slot.textContent = error.message;
      slot.focus({ preventScroll: true });
      slot.scrollIntoView({ block: 'nearest' });
    }
  }

  window.FurnitureView = {
    esc, money, timestamp, button, badge, icon, photo, specs, catalogueCard, facts, preferredItem, requestedItems, status,
    thread, feedback, quote, proposalDetails, requestPanel, messageField, errorSlot, showError
  };
})();
