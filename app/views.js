(() => {
  'use strict';

  const demo = window.FurnitureDemo;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[character]));
  const currency = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' });
  const money = cents => Number.isFinite(cents) ? currency.format(cents / 100) : 'Not recorded';
  function timestamp(time) {
    // Staff and requester pages share the work-order formatter. The external page has no status store.
    if (window.WORTS_REQUEST_STATUS?.format) return window.WORTS_REQUEST_STATUS.format(time);
    if (!time || !Number.isFinite(Date.parse(time))) return 'Not recorded';
    return new Intl.DateTimeFormat('en-CA', {
      year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
      timeZone: window.WORTS_TIMING?.policy()?.timeZone || 'America/Edmonton', timeZoneName: 'short'
    }).format(new Date(time));
  }
  const button = (label, action, type = 'primary', value = '') =>
    '<goa-button type="' + type + '" data-demo-action="' + esc(action) +
      '" data-value="' + esc(value) + '"><span class="furniture-action-label">' + esc(label) + '</span></goa-button>';
  const badge = (label, type = 'information') =>
    '<goa-badge type="' + type + '" content="' + esc(label) + '"></goa-badge>';
  const icon = name => '<goa-icon type="' + name + '" size="medium" aria-hidden="true"></goa-icon>';

  const photoSource = item => item.image?.src || (item.photo ? 'assets/' + item.photo + '.jpg' : '');

  function photo(item) {
    const href = esc(photoSource(item));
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
    const types = info.typeDifference;
    const fields = [
      ['Request type', info.subtype],
      ['Receiving location', [info.building, info.room].filter(Boolean).join(' · ')]
    ];
    if (!info.items?.length) fields.unshift(['Furniture', [info.quantity, info.item].filter(Boolean).join(' × ') || 'See request details']);
    const preferred = request.preferenceSnapshot || demo.asset(request.preference);
    if (preferred && !info.items?.length) fields.push(['Preferred item', preferred.name + ' · ' + preferred.id]);
    return '<dl class="furniture-specs furniture-facts">' + fields.map(([name, value]) =>
      '<div><dt>' + esc(name) + '</dt><dd>' + esc(value) + '</dd></div>').join('') + '</dl>' +
      (window.WORTS_TIMING ? WORTS_TIMING.summary(info,{proposal:request.proposals.at(-1),reference:request.id,deliveryTiming}) : '') +
      (types ? `<goa-callout class="type-check" type="important" heading="Request types differ" maxwidth="100%">
        Submitted as ${esc(types.submitted)}. The FRC record says ${esc(types.received)}.
        The coordinator needs to confirm the source before quoting.</goa-callout>` : '') +
      (info.description ? '<p class="furniture-copy">' + esc(info.description) + '</p>' : '') +
      (info.items?.length ? requestedItems(info.items) : request.preferenceSnapshot ? preferredItem(request.preferenceSnapshot, info.quantity) : '') +
      (info.attachments?.length ? `<section class="request-files"><h3>Attachments</h3>${window.FurnitureCmacUI.evidence(info.attachments, request.id, true)}</section>` : '');
  }

  function requestedItems(lines, draft, editDates = false) {
    return `<div class="furniture-request-lines" role="list" aria-label="Requested furniture">${lines.map(item => {
      const bought = item.type === 'New';
      const src = photoSource(item);
      const required = draft && WORTS_TIMING.separate(draft)
        ? WORTS_TIMING.value(draft, bought ? 'dateNew' : 'dateRecycled') : '';
      const facts = [item.id && !bought ? item.id : '', item.width && item.depth ? item.width + ' × ' + item.depth + ' mm' : '', item.condition].filter(Boolean);
      return `<article class="furniture-request-line" role="listitem" data-requested-item="${esc(item.id || '')}">
        ${src ? `<img src="${esc(src)}" width="104" height="64" alt="">` : '<div class="f03-image-unavailable"><span>No image shown</span></div>'}
        <div><div class="requirement-title"><h3>${esc(item.quantity)} × <span>${esc(item.name)}</span></h3>
          <goa-badge type="${bought ? 'information':'success'}" emphasis="subtle" content="${bought ? 'New' : 'Recycled · No charge'}"></goa-badge></div>
          ${required ? `<p class="requested-by">Required on site · <time datetime="${esc(required)}">${esc(required)}</time>
            ${editDates ? `<goa-button type="text" size="compact" data-action="edit-date:${bought?'dateNew':'dateRecycled'}" arialabel="Edit required date for ${esc(item.name)}">Edit date</goa-button>` : ''}</p>` : ''}
          ${facts.length ? `<p class="furniture-meta">${esc(facts.join(' · '))}</p>` : ''}
          ${src ? `<goa-details heading="Specifications for ${esc(item.name)}">${specs(item)}</goa-details>` : ''}
        </div></article>`;
    }).join('')}</div>`;
  }
  function preferredItem(item, quantity) {
    return `<section class="furniture-card furniture-preference-summary"><h3>Preferred recycled furniture</h3><div class="furniture-line-grid">${photo(item)}<div><h4>${esc(item.name)}</h4><p class="furniture-meta">${esc(item.id)} · Catalogue revision ${esc(item.revision || 'Not recorded')}</p><p><strong>${esc(quantity)} requested · No charge</strong></p><p>${item.width} × ${item.depth} mm · ${esc(item.condition)} condition</p><p class="furniture-meta">Preference only. The furniture team confirms availability and the proposed quantity.</p></div></div><goa-details heading="Preferred item specifications">${specs(item)}</goa-details></section>`;
  }

  function status(request, state, active, control) {
    const stage = window.FurnitureFulfilment.state(request);
    const staffCopy = {
      received: 'Received', response: 'Reply received', information: 'Waiting for the requester'
    };
    const heading = state.needsProposalLink ? 'No active proposal link' : staffCopy[request.stage] || state.status;
    const name = state.stage === 'Closed' ? '' : stage.owner;
    const next = state.needsProposalLink ? 'CMAC can create a new link or record an email decision.' :
      request.stage === 'information' ? 'The question is in Messages.' :
      state.stage === 'Closed' ? '' : stage.next;
    return `<section class="furniture-status staff-status" data-signal="${active ? 'action' : state.stage === 'Closed' ? 'complete' : 'info'}">
      <h2>${esc(heading)}</h2>${control || ''}
      ${!active && next ? `<p>${esc(next)}</p>` : ''}
      <div class="staff-owner">${name ? `<span>Next action by <strong>${esc(name)}</strong></span>` : ''}
        ${window.WORTS_REQUEST_STATUS.updated(state, true)}</div>
    </section>`;
  }

  function thread(request) {
    if (!request.thread.length) return '<p class="frc-no-messages">No messages yet.</p>';
    return '<section class="process-thread" aria-label="Conversation">' +
      '<ol class="furniture-thread">' + request.thread.map(message =>
        '<li>' + WORTS_PROCESS.messageHeader(message.actor,message.at) + '<p>' + esc(message.text) + '</p>' +
        (message.files?.length ? window.FurnitureCmacUI.evidence(message.files, request.id) : '') + '</li>').join('') +
        '</ol></section>';
  }

  function feedback(request) {
    const email = [...request.emails].reverse().find(item => item.decision);
    if (!email) return '';
    const decision = email.decision;
    return '<goa-callout type="' + (decision.choice === 'accepted' ? 'success' : 'information') +
      '" heading="' + (decision.choice === 'accepted' ? 'Selection confirmed' : 'Changes requested') +
      '"><p>' + esc(decision.person || email.to || 'Client') + ' · Proposal v' + email.proposal.version + ' · ' + timestamp(decision.at) + '</p>' +
      (decision.note ? '<p class="furniture-copy">' + esc(decision.note) + '</p>' : '') +
      window.FurnitureCmacUI.evidence(decision.files || [], request.id, true) + '</goa-callout>';
  }

  function proposalCosts(proposal, external = false) {
    const { totals, lines } = proposal;
    const recycled = totals.quantity - totals.newQuantity;
    if (!lines.length) return '<p class="furniture-meta">Estimate not recorded.</p>';
    if (lines.every(line => line.type === 'Recycled')) {
      return `<section class="warehouse-price" aria-label="Proposal costs">
        <goa-badge type="success" emphasis="subtle" content="No charge"></goa-badge>
        <span>Warehouse reuse · Availability and delivery are confirmed separately.</span>
      </section>`;
    }
    const chairs = lines.every(item => /chair/i.test(item.kind || item.name));
    const noun = chairs ? 'chairs' : 'items';
    return `<section class="furniture-quote-total" aria-label="Proposal costs">
      <div><span class="furniture-meta">Estimated total · CAD</span>
        <strong>${money(proposal.total)}</strong></div>
      ${rows([[`New ${noun} · ${totals.newQuantity}`, money(totals.furniture)], ['New-item delivery', money(totals.delivery)],
        ...(recycled ? [[`Recycled ${noun} · ${recycled}`, 'No charge']] : [])])}
    </section>
    <p class="furniture-meta">Tax treatment: ${esc(proposal.taxBasis)}. ${external
      ? 'Availability and delivery are confirmed separately.' : esc(proposal.costSource)}</p>`;
  }

  function quote(rawProposal) {
    const proposal = window.WORTS_PRICING.normalize(rawProposal);
    return `<section class="furniture-quote f03-proposal">${proposalCosts(proposal, true)}
      ${proposal.lines.map(item => proposalLine(item)).join('')}</section>`;
  }

  function clientProposal({ ref, title, proposal }, recipient, note, heading = 'h2') {
    return `<section class="furniture-stack f04-client-proposal" aria-label="Client-facing proposal">
      <header>
        <p class="furniture-meta">${esc(ref)} · Version ${esc(proposal.version)}<span data-f04-recipient>${recipient ? ' · For ' + esc(recipient) : ''}</span></p>
        <${heading}>Review furniture proposal</${heading}><p>${esc(title)}</p>
      </header>
      <goa-callout type="information" heading="${note ? 'Message for you' : 'What to check'}">
        <div class="decision-lead">
          <p data-f04-note>${esc(note || 'Check the size, condition and quantity of each item. Confirm the selection or tell us what to change.')}</p>
          ${heading === 'h1' ? '<goa-button id="go-to-response" type="secondary">Go to response</goa-button>' : ''}
        </div>
      </goa-callout>
      ${quote(proposal)}
    </section>`;
  }

  const documentColumns = ['Item and specifications', 'Qty', 'Furniture', 'Delivery', 'Estimated delivery'];
  function documentRow(item, pureRecycle) {
    const recycled = item.type === 'Recycled';
    return {
      image: photoSource(item),
      type: item.type + (item.id.startsWith('proposal-line-') || item.id === 'requested-purchase' ? '' : ' · ' + item.id),
      specs: itemSpecifications(item),
      facts: [String(item.quantity), recycled ? (pureRecycle ? '—' : 'No charge') : money(item.furnitureTotal),
        recycled ? '—' : money(item.deliveryTotal), deliveryEstimate(item)]
    };
  }

  function proposalDocument({ ref, title, proposal: source }, recipient) {
    const proposal = window.WORTS_PRICING.normalize(source);
    const { totals } = proposal;
    return `<article class="f04-document">
      <h1>Furniture proposal</h1>
      <p class="f04-document-title">${esc(title)}</p>
      <dl class="furniture-specs">
        <div><dt>Work order</dt><dd>${esc(ref)}</dd></div>
        <div><dt>Version</dt><dd>${esc(proposal.version)}</dd></div>
        <div data-f04-prepared-for ${recipient ? '' : 'hidden'}><dt>Prepared for</dt><dd>${esc(recipient)}</dd></div>
      </dl>
      <table class="f04-line-items">
        <thead><tr>${documentColumns.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
        ${proposal.lines.map(item => {
          const { image, type, specs, facts } = documentRow(item, !proposal.totals.newQuantity);
          return `<tbody>
            <tr><th scope="rowgroup" rowspan="2">
              <div><strong>${esc(item.name)}</strong><p>${esc(type)}</p></div>
              <div class="f04-item-specs">${specs.length ? rows(specs) : '<p>No specifications supplied.</p>'}
                ${item.note ? `<p>${esc(item.note)}</p>` : ''}</div>
            </th>
            ${facts.map((value, index) => `<td data-label="${documentColumns[index + 1]}">${esc(value)}</td>`).join('')}</tr>
            <tr><td colspan="4">
              ${image ? `<img class="f04-item-photo" src="${esc(image)}" alt="${esc(item.image?.alt || item.name)}">` : ''}
              <p class="f04-no-image"${image ? ' hidden' : ''}>No image shown</p>
            </td></tr>
          </tbody>`;
        }).join('')}
      </table>
      <div class="f04-document-total">
        ${rows(totals.newQuantity ? [['Furniture', money(totals.furniture)], ['Delivery', money(totals.delivery)],
          ['Estimated total (CAD)', money(proposal.total)]] : [['Estimated total (CAD)', 'No charge']])}
        <p>Availability and delivery dates are confirmed separately.${totals.newQuantity ? ' Tax treatment: ' + esc(proposal.taxBasis) + '.' : ''}</p>
      </div>
    </article>`;
  }

  function proposalPaper(snapshot, recipient) {
    return `<div class="f04-paper" data-theme="light">
      <header class="f04-pdf-header">
        <img src="assets/goa-proposal-wordmark.svg" width="118" height="32" alt="Alberta">
        <div><strong>PRISM</strong><span>Government of Alberta</span></div>
      </header>
      <div class="f04-paper-content">${proposalDocument(snapshot, recipient)}</div>
      <footer class="f04-pdf-footer">
        <goa-app-footer><div slot="meta" class="f04-pdf-footer-meta"><strong>Government of Alberta</strong>
        <span>PRISM · Work order ${esc(snapshot.ref)}</span></div></goa-app-footer>
      </footer>
    </div>`;
  }

  function proposalHTML(snapshot, recipient) {
    return `<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Furniture proposal ${esc(snapshot.ref)}</title>
      <base href="${esc(new URL('.', location.href).href)}">
      <link rel="stylesheet" href="goa.css"><link rel="stylesheet" href="furniture.css"></head>
      <body class="furniture-page f04-pdf">
      <main class="furniture-wrap furniture-proposal">
      <p class="f04-print-action"><goa-button type="secondary" leadingicon="print">Print / save as PDF</goa-button></p>
      ${proposalPaper(snapshot, recipient)}</main><script src="product-goa.js"><\/script></body></html>`;
  }

  function proposalScope() {
    return '<p class="furniture-meta f04-scope">Clients see the proposal and your message. Request files and notes stay internal.</p>';
  }

  function proposalAttachment(ref, actionAttribute) {
    return `<div class="f04-share-document">
      <div class="f04-attachment-label"><goa-icon type="document-text" size="medium" aria-hidden="true"></goa-icon>
        <div><strong>Furniture proposal</strong><span class="furniture-meta">${esc(ref)} · PDF</span></div></div>
      <div class="f04-document-actions" role="group" aria-label="Proposal PDF actions">
        ${[['eye', 'Preview', 'preview'], ['download', 'Download', 'download'], ['print', 'Print', 'print']].map(([icon, label, action]) =>
          `<goa-icon-button icon="${icon}" size="medium" title="${label} proposal PDF"
            arialabel="${label} proposal PDF" ${actionAttribute}="proposal-pdf-${action}"></goa-icon-button>`).join('')}
      </div></div>`;
  }

  function shareHint(mode) {
    const text = mode === 'links'
      ? 'Create response links for this browser. No email is sent.'
      : 'Save a copy on this device. You will need to send it yourself.';
    return `<p class="f04-share-hint">${text}</p>`;
  }
  function shareSummary(reference, source) {
    const proposal = WORTS_PRICING.normalize(source);
    const total = proposal.lines.length && proposal.lines.every(line=>line.type==='Recycled')
      ? 'No charge' : 'Estimate · CAD ' + money(proposal.total);
    return `<div class="share-version"><strong>${esc(reference)} · Proposal v${esc(proposal.version)}</strong>
      <span>${esc(total)}</span></div>`;
  }

  function recipientCount(root, mode) {
    const output = root?.querySelector('[data-recipient-count]');
    if (!output) return;
    const count = selectedRecipients(root).length;
    const unit = mode === 'links' ? 'response link' : 'recipient';
    output.textContent = count ? count + ' ' + unit + (count === 1 ? '' : 's') : 'No recipients selected';
  }

  function proposalRecipients(contacts) {
    return `<goa-form-item label="Client recipients" requirement="required" class="f04-recipients">
      <goa-checkbox-list name="proposal-recipient" arialabel="Client recipients" size="compact">
        ${contacts.map(({ id, name, email }) => `<goa-checkbox name="${esc(id)}" arialabel="${esc(name + ', ' + email)}">
          <span class="f04-contact-name">${esc(name)}</span>
          <span class="f04-contact-email">${esc(email)}</span>
        </goa-checkbox>`).join('')}
      </goa-checkbox-list>
      <span class="furniture-meta" role="status" data-recipient-count>No recipients selected</span>
    </goa-form-item>`;
  }

  function proposalMessage(name, message = '') {
    return `<goa-form-item label="Message to the client" requirement="optional"
          helptext="What should the client check? Your message is separate from the PDF.">
      <goa-textarea name="${esc(name)}" value="${esc(message)}" rows="2" width="100%" maxwidth="100%"
        arialabel="Message to the client (optional)"></goa-textarea>
    </goa-form-item>`;
  }

  function selectedRecipients(root) {
    return root.querySelector('goa-checkbox-list[name="proposal-recipient"]')?.value || [];
  }

  // Keep the catalogue aspect ratio and cap the size of each embedded photo.
  async function proposalThumbnail(src) {
    if (!src) return null;
    const image = new Image();
    image.src = src;
    try {
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 576;
      canvas.height = 288;
      const context = canvas.getContext('2d');
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
      const scale = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
      const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
      context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
      return canvas.toDataURL('image/jpeg', 0.9);
    } catch {
      return null;
    }
  }

  async function downloadProposalPDF(snapshot, recipient) {
    const proposal = window.WORTS_PRICING.normalize(snapshot.proposal);
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'pt', format: 'letter', compress: true });
    const logo = new Image();
    logo.src = new URL('assets/goa-proposal-wordmark.svg', location.href);
    await logo.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 472;
    canvas.height = 128;
    canvas.getContext('2d').drawImage(logo, 0, 0, canvas.width, canvas.height);
    const left = 40, right = 572, bodyEnd = 728;
    const widths = [266, 34, 65, 65, 102];
    let y;

    function header() {
      pdf.setFillColor('#0081a2').rect(left, 33, right - left, 4, 'F');
      pdf.addImage(canvas, 'PNG', left + 4, 47, 100, 27);
      pdf.setTextColor('#005072').setFont('helvetica', 'bold').setFontSize(16);
      pdf.text('PRISM', right, 57, { align: 'right' });
      pdf.setFont('helvetica', 'normal').setFontSize(9);
      pdf.text('Government of Alberta', right, 72, { align: 'right' });
      y = 105;
    }

    function write(value, bold = false, size = 9) {
      pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor('#182b34');
      const lines = pdf.splitTextToSize(String(value), right - left);
      pdf.text(lines, left, y);
      y += lines.length * (size + 3);
    }

    function tableCell(value, column, x) {
      const width = widths[column];
      const align = ['left', 'center', 'right', 'right', 'left'][column];
      const offset = align === 'center' ? width / 2 : align === 'right' ? width - 6 : 6;
      pdf.text(pdf.splitTextToSize(value, width - 12), x + offset, y + 14, { align });
    }

    function tableHeader() {
      pdf.setFillColor('#005072').rect(left, y, right - left, 22, 'F');
      pdf.setTextColor('#ffffff').setFont('helvetica', 'bold').setFontSize(9);
      let x = left;
      documentColumns.forEach((label, index) => {
        tableCell(label, index, x);
        x += widths[index];
      });
      y += 22;
    }

    header();
    write('Furniture proposal', true, 17);
    write(snapshot.title);
    write('Work order: ' + snapshot.ref + '    Version: ' + proposal.version);
    if (recipient) write('Prepared for: ' + recipient);
    y += 12;
    tableHeader();
    for (const item of proposal.lines) {
      pdf.setFont('helvetica', 'bold').setFontSize(10);
      const title = pdf.splitTextToSize(item.name, widths[0] - 12);
      pdf.setFont('helvetica', 'normal').setFontSize(9);
      const { image, type, specs, facts } = documentRow(item, !proposal.totals.newQuantity);
      const thumbnail = await proposalThumbnail(image);
      const details = [type,
        ...(specs.length ? specs.map(([label, value]) => label + ': ' + value) : ['No specifications supplied.']),
        ...(item.note ? [item.note] : [])].flatMap(detail => pdf.splitTextToSize(detail, widths[0] - 12));
      const factLines = Math.max(...facts.map((value, index) => pdf.splitTextToSize(value, widths[index + 1] - 12).length));
      const imageTop = 14 + factLines * 11;
      const rowHeight = Math.max(18 + title.length * 12 + details.length * 11, imageTop + (thumbnail ? 120 : 26));
      if (y + rowHeight > bodyEnd) {
        pdf.addPage();
        header();
        tableHeader();
      }
      const rowStart = y;
      const rowPage = pdf.getNumberOfPages();
      pdf.setTextColor('#182b34').setFont('helvetica', 'bold').setFontSize(10);
      pdf.text(title, left + 6, y + 14, { lineHeightFactor: 1.2 });
      pdf.setFont('helvetica', 'normal').setFontSize(9);
      let x = left + widths[0];
      facts.forEach((fact, index) => {
        tableCell(fact, index + 1, x);
        x += widths[index + 1];
      });
      const center = left + widths[0] + (right - left - widths[0]) / 2;
      if (thumbnail) pdf.addImage(thumbnail, 'JPEG', center - 112, y + imageTop, 224, 112);
      else pdf.text('No image shown', center, y + imageTop + 12, { align: 'center' });
      y += 14 + title.length * 12;
      for (const line of details) {
        if (y > bodyEnd - 12) {
          pdf.addPage(); header(); tableHeader(); y += 12;
          pdf.setTextColor('#182b34').setFont('helvetica', 'normal').setFontSize(9);
        }
        pdf.text(line, left + 6, y);
        y += 11;
      }
      if (rowPage === pdf.getNumberOfPages()) y = rowStart + rowHeight;
      pdf.setDrawColor('#bbc9cd').line(left, y, right, y);
    }
    if (y + 74 > bodyEnd) { pdf.addPage(); header(); }
    y += 19;
    const { totals } = proposal;
    if (totals.newQuantity) write('Furniture: ' + money(totals.furniture) + '     Delivery: ' + money(totals.delivery));
    y += 4;
    write('Estimated total (CAD): ' + (totals.newQuantity ? money(proposal.total) : 'No charge'), true, 12);
    write('Availability and delivery dates are confirmed separately.' +
      (totals.newQuantity ? ' Tax treatment: ' + proposal.taxBasis + '.' : ''));
    const pages = pdf.getNumberOfPages();
    for (let index = 1; index <= pages; index++) {
      pdf.setPage(index).setTextColor('#005072').setFont('helvetica', 'normal').setFontSize(8);
      pdf.setDrawColor('#0081a2').line(left, 741, right, 741);
      pdf.text('Government of Alberta  ·  ' + snapshot.ref, left, 759);
      pdf.text('Page ' + index + ' of ' + pages, right, 759, { align: 'right' });
    }
    pdf.save('Furniture proposal ' + snapshot.ref + '.pdf');
  }

  function proposalPDFAction(action, snapshot, recipient) {
    if (action === 'download') return downloadProposalPDF(snapshot, recipient);
    else openProposalPDF(snapshot, recipient, action === 'print');
  }

  function openProposalPDF(snapshot, recipient, printNow = false) {
    const page = window.open('', '_blank');
    if (!page) throw new Error('Allow pop-ups to open the proposal PDF view.');
    page.opener = null;
    const doc = page.document;
    doc.open();
    doc.write(proposalHTML(snapshot, recipient));
    doc.close();
    doc.querySelector('goa-button').addEventListener('_click', () => page.print());
    for (const photo of doc.querySelectorAll('.f04-item-photo')) {
      const unavailable = () => {
        photo.hidden = true;
        photo.nextElementSibling.hidden = false;
      };
      if (photo.complete && !photo.naturalWidth) unavailable();
      else photo.addEventListener('error', unavailable, { once: true });
    }
    if (printNow) {
      const print = () => doc.fonts.ready.then(() => { if (!page.closed) page.print(); });
      if (doc.readyState === 'complete') print();
      else page.addEventListener('load', print, { once: true });
    }
  }

  const albertaTime = time => new Intl.DateTimeFormat('en-CA', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Edmonton'
  }).format(new Date(time));

  function shareConfirmation({ ref, version, recipients, time, expires, next, decision = 'Pending' }) {
    return `<div class="f04-share-confirmation">
      ${rows([['Proposal', ref + ' · ' + (Number.isFinite(version) ? 'Version ' + version : version)],
        ...recipients.map(({ name, email }) => ['Recipient', name + ' · ' + email]),
        ['Recorded (Alberta time)', albertaTime(time)],
        ...(expires ? [['Expires (Alberta time)', albertaTime(expires)]] : []),
        ['Client decision', decision], ['Next step', next]])}
      <p class="furniture-meta">Sharing does not record client approval or authorize purchasing.</p>
    </div>`;
  }

  function rows(entries) {
    return `<dl class="furniture-specs">${entries.map(([label, value]) =>
      `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
  }

  function deliveryEstimate(item) {
    const estimate = item.timing?.trim();
    return estimate && !/^(to be confirmed|not confirmed|not recorded)$/i.test(estimate) ? estimate : 'No estimate recorded';
  }

  function itemSpecifications(item) {
    return [
      ['Overall width', item.width && item.width + ' mm'], ['Overall depth', item.depth && item.depth + ' mm'],
      ['Overall height', item.height && item.height + ' mm'], ['Seat height', item.seat && item.seat + ' mm'],
      ['Materials', item.upholstery], ['Adjustments', item.adjustment], ['Condition', item.condition]
    ].filter(([, value]) => value);
  }

  function proposalLine(item, { matchText, requiredDate } = {}) {
    const recycled = item.type === 'Recycled';
    const estimate = deliveryEstimate(item);
    const dimensions = item.width && item.depth ? item.width + ' × ' + item.depth + ' mm' : '';
    const specRows = itemSpecifications(item);
    return `<article class="furniture-card furniture-line">
      <div class="furniture-card-heading"><div>${item.id !== 'requested-purchase' && !item.id.startsWith('proposal-line-') ? `<p class="furniture-meta">${esc(item.id)}</p>` : ''}
      <h3>${esc(item.quantity)} × ${esc(item.name)}</h3></div>
      ${badge(item.type, recycled ? 'success' : 'information')}</div>
      <div class="furniture-line-grid">
        ${item.image?.src || item.photo ? photo(item) : '<div class="f03-image-unavailable"><span>No image shown</span></div>'}
        <div class="furniture-line-info">
          ${dimensions ? `<p><strong>${esc(dimensions)}</strong> overall width × depth</p>` : ''}
          ${item.seat ? `<p>Seat height: ${esc(item.seat)} mm</p>` : ''}
          ${item.upholstery ? `<p>${esc(item.upholstery)}</p>` : ''}
          ${item.condition ? `<p>Condition: ${esc(item.condition)}</p>` : ''}
          ${matchText !== undefined ? `<p class="furniture-copy"><strong>Match to request</strong> <span class="furniture-meta">· Internal only</span><br>${esc(matchText)}</p>` : ''}
          ${recycled ? '' : rows([['Furniture estimate', money(item.furnitureTotal)], ['Delivery estimate', money(item.deliveryTotal)]])}
        </div>
      </div>
      ${specRows.length || item.note ? `<goa-details heading="All dimensions, condition and specifications">
        ${specRows.length ? rows(specRows) : ''}${item.note ? `<p class="furniture-copy">${esc(item.note)}</p>` : ''}
      </goa-details>` : '<p class="furniture-meta">No specifications supplied.</p>'}
      <div class="f03-item-timing">${rows(requiredDate === undefined
        ? [['Estimated delivery', estimate]]
        : [['Required on site', requiredDate], ['Estimated delivery', estimate],
          ['Confirmed delivery for this item', 'Not recorded separately']])}</div>
    </article>`;
  }

  function proposalDetails(rawProposal, facts, deliveryTiming) {
    const proposal = window.WORTS_PRICING.normalize(rawProposal);
    const timing = window.WORTS_TIMING;
    const requested = facts.items?.length ? facts.items : [{ quantity: facts.quantity, name: facts.item }];
    const requestedItems = requested.filter(item => item.name).map(item =>
      [item.quantity, item.name].filter(Boolean).join(' × ')).join(', ');
    const estimate = deliveryTiming?.estimated;
    const booking = timing.confirmedDelivery(deliveryTiming);
    return `<div class="f03-proposal furniture-stack">
      <p><strong>Requested furniture</strong> · ${esc(requestedItems || 'Not recorded')}</p>
      ${proposalCosts(proposal)}
      ${proposal.lines.map(item => {
        const required = timing.value(facts, timing.separate(facts) ? (item.type === 'Recycled' ? 'dateRecycled' : 'dateNew') : 'date');
        return proposalLine(item, {
          matchText: item.matchNote?.trim() || 'No matching or suitability note was supplied.',
          requiredDate: timing.validDate(required) ? required : 'Not provided'
        });
      }).join('')}
      <section class="f03-work-order-timing" aria-label="Work order delivery timing">
        <h3>Work order delivery timing</h3>
        ${rows([['Estimated date', timing.validDate(estimate?.date) ? [estimate.date, estimate.source].filter(Boolean).join(' · ') : 'No date recorded'],
          ['Confirmed date', booking ? timing.confirmedLabel(deliveryTiming) : 'Not confirmed']])}
      </section>
    </div>`;
  }

  function submittedFacts(r, snapshot) {
    const facts = demo.submittedFacts(r, snapshot);
    return {
      ...facts,
      ...window.WORTS_TIMING?.toFacts(snapshot),
      subtype: snapshot.subtype || r.facts.subtype,
      item: snapshot.item || r.facts.item,
      quantity: facts.items?.length ? facts.quantity : snapshot.quantity || facts.quantity,
      building: snapshot.building || r.facts.building,
      room: snapshot.floor || r.facts.room,
      needed: snapshot.date || r.facts.needed
    };
  }

  function coordinatedProposal(request, originalFacts, deliveryTiming) {
    const proposal = request.proposals.at(-1);
    if (!proposal) return '';
    return `<section class="furniture-card" data-request-proposal><h2>Furniture proposal for ${esc(request.id)}</h2><p class="furniture-meta">Version ${esc(proposal.version)}</p>${proposalDetails(proposal, originalFacts, deliveryTiming)}</section>`;
  }

  // Only internal workspaces may display contacts, funding and site instructions.
  function submittedContext(info) {
    const join = (...values) => values.filter(Boolean).join(' · ');
    const origin = info.origin || {};
    const rows = [
      ['Requester', join(info.name, info.ministry, info.email, info.phone)],
      ['Site contact', join(info.site, info.siteEmail, info.sitePhone)],
      ['Alternate contact', join(info.alternate, info.alternatePhone)],
      ['Facility', join(info.facility, info.address, info.city, info.postal)],
      ['Pickup location', typeof origin === 'string' ? origin : join(origin.building, origin.address, origin.city, origin.floor, origin.room, origin.postal)],
      ['Priority', join(info.priority, info.reason)],
      ['Timing', info.timingNote], ['Preferences', info.preferenceNote],
      ['Existing furniture', info.existing], ['Space', info.space],
      ['Funding', join(info.funding, info.budgetAmount, info.budgetStatus)]
    ].filter(([, value]) => value && typeof value !== 'object');
    return rows.length ? `<dl class="furniture-specs cmac-original-context">${rows.map(([title, value]) =>
      `<div><dt>${esc(title)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>` : '';
  }

  function requestPanel(request, options) {
    const {id, facts: info} = request;
    const order = window.WORTS_PRODUCT.initial(id)?.order;
    const snapshot = order?.snapshot || info;
    const state = WORTS_REQUEST_STATUS.forReference(id, {record:request});
    const messages = WORTS_PROCESS.messageHistory(order, request.thread);
    const proposal = coordinatedProposal(request, submittedFacts(request, snapshot), state.deliveryTiming);
    const files = [...(info.attachments || []), ...window.FurnitureFulfilment.evidence(request)];
    const reply = request.stage === 'response' && messages.findLast(m => m.kind === 'reply');
    const decision = feedback(request);
    const revising = request.stage === 'changes';
    const content = {
      staffStatus: status(request, state, !!options.action, request.stage === 'received' ? options.action : ''),
      currentTask: (reply ? WORTS_PROCESS.question(reply.actor, reply.at, reply.text,
        window.FurnitureCmacUI.evidence(reply.files || [], id)) : '') + (revising ? decision : '') + (request.stage === 'received' ? '' : options.action || ''),
      milestoneContent: {costed: (revising ? '' : decision) + proposal},
      summary: `<section class="furniture-card record-summary"><h2>Request details</h2>
        ${facts(request, state.deliveryTiming)}${submittedContext(info)}</section>`,
      thread: thread({...request,thread:messages}),
      messageTitle: info.title,
      activity: options.after,
      files: `<section class="furniture-card"><h2>Documents and evidence</h2>
        ${window.FurnitureCmacUI.evidence(files, id, true) || '<p>No files attached.</p>'}</section>`
    };
    const heading = WORTS_PROCESS.requestHeader(id, info.title, WORTS_PROCESS.messageButton(id,messages,{staff:true}),
      {staff:true,location:[info.building, info.room].filter(Boolean).join(' · '),building:info.building,floor:info.room,city:info.city});
    return `<section id="furniture-coordination" class="furniture-bridge staff-order" data-ref="${esc(id)}" data-revision="${request.revision || 0}">
      ${heading}${request.stage==='received'?errorSlot():''}${WORTS_PROCESS.render(id,state.stage,content,{snapshot,staff:true})}</section>`;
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
    esc, money, timestamp, button, badge, icon, photoSource, photo, specs, catalogueCard, facts, preferredItem, requestedItems, status,
    thread, feedback, quote, clientProposal, openProposalPDF, proposalPDFAction, proposalScope, proposalAttachment, shareHint, proposalRecipients, proposalMessage, selectedRecipients, recipientCount, shareSummary, shareConfirmation, proposalDetails, submittedFacts, coordinatedProposal, requestPanel, messageField, errorSlot, showError
  };
})();
