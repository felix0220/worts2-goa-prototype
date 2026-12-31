(() => {
  'use strict';
  const F = window.FurnitureFulfilment, U = window.FurnitureCmacUI, V = window.FurnitureView;
  const { esc } = V;
  const root = document.querySelector('#external-content');
  let token, saving = false;
  function selection(link) {
    // Only the frozen, recipient-visible proposal is allowed on this page.
    const proposal = WORTS_PRICING.normalize(link.snapshot.proposal);
    return `<aside class="decision-selection"><h3>Your selection</h3>
      <ul>${proposal.lines.map(line=>{
        const src = V.photoSource(line);
        const figure = src ? `<img src="${esc(src)}" alt="" width="96" height="80">` : '<span>No image shown</span>';
        return `<li>${figure}<div><strong>${esc(line.quantity)} × ${esc(line.name)}</strong>
          <p class="furniture-meta">${esc(line.type)}${line.timing?' · '+esc(line.timing):''}</p>
          <p>${line.width ? 'Width ' + esc(line.width) + ' mm' : 'Width not provided'}${line.depth ? ' · Depth ' + esc(line.depth) + ' mm' : ''}</p></div></li>`;
      }).join('')}</ul>
      <p>${proposal.lines.length && !proposal.totals.newQuantity ? 'No charge' : 'Estimated total · CAD ' + esc(V.money(proposal.total))}</p>
      <goa-button type="text" id="back-to-proposal">Back to proposal</goa-button>
    </aside>`;
  }
  function decisionForm(link) {
    return `<section id="client-decision" class="furniture-card">
      <div class="decision-main"><h2 tabindex="-1">Your response</h2>
      <p class="furniture-meta">${esc(link.snapshot.ref)} · Proposal v${esc(link.version)}</p>
      ${link.note ? `<p class="furniture-copy">${esc(link.note)}</p>` : ''}</div>
      ${selection(link)}
      <form class="cmac-form furniture-stack" onsubmit="return false">
        <div class="decision-fields">
          ${U.select('external-choice', 'Your decision', [['', 'Choose a decision'], ['accepted', 'Confirm selection'], ['changes', 'Request changes']])}
          ${U.input('external-person', 'Your name')}
        </div>
        <goa-form-item id="change-request" label="Comments" requirement="optional">
          <goa-textarea name="external-note" rows="3" width="100%" maxwidth="100%" arialabel="Comments (optional)"></goa-textarea>
        </goa-form-item>
        ${U.upload()}
        <div class="furniture-meta approval-scope">
          <p>Confirming a selection does not authorize a purchase, confirm delivery or release payment.</p>
          <p data-links-warning ${link.multipleLinks ? '' : 'hidden'}>The first decision closes the other response links for this proposal.</p>
        </div>
        ${U.feedback()}<goa-button type="primary" id="external-submit">Submit response</goa-button>
      </form>
    </section>`;
  }

  root.addEventListener('_change', e => {
    if (e.target.getAttribute('name') !== 'external-choice') return;
    const changes = e.detail.value === 'changes';
    const field = root.querySelector('#change-request');
    const label = changes ? 'What needs to change?' : 'Comments';
    const requirement = changes ? 'required' : 'optional';
    field.setAttribute('label', label);
    field.setAttribute('requirement', requirement);
    field.querySelector('goa-textarea').setAttribute('arialabel', label + ' (' + requirement + ')');
    const error = field.closest('form').querySelector('.cmac-form-feedback');
    if (error.textContent === 'Describe the changes you need.' || error.textContent === 'Choose a decision.') error.textContent = '';
  });

  function render() {
    token = location.hash.slice(1);
    const h = F.external(token);
    root.setAttribute('aria-busy', 'false');
    if (!h) { root.innerHTML = '<h1>Response link unavailable</h1><p>This local link could not be found in this browser. Ask the sender for the current link. No response has been submitted.</p>'; return; }
    if (h.unavailable || h.closed) { root.innerHTML = '<h1>This response link is closed</h1><p>This form is no longer accepting responses. Contact the sender if you need to follow up.</p>'; return; }
    if (h.response) {
      const changes = h.response.choice === 'changes';
      const label = h.kind === 'proposal' ? (changes ? 'Changes requested' : 'Selection confirmed') : 'Saved to the work order';
      const next = h.kind === 'delivery' ? 'The receiving site can now confirm what arrived.'
        : h.kind === 'proposal' ? (changes ? 'The furniture coordinator will review your comments.' : 'The furniture coordinator can now check availability and delivery.')
        : 'The team can review your response and any supporting files on the work order.';
      root.innerHTML = `<h1>Response received</h1>
        <goa-callout type="success" heading="${label}">
          <p>${esc(h.snapshot.ref)}${h.kind === 'proposal' ? ' · Version ' + esc(h.version) : ''} · ${esc(h.response.person)} · ${V.timestamp(h.response.at)}</p>
          ${h.response.note ? `<p class="furniture-copy">${esc(h.response.note)}</p>` : ''}
          ${h.response.files?.length ? `<ul class="response-files">${h.response.files.map(file=>`<li>${esc(file.name)}</li>`).join('')}</ul>` : ''}
        </goa-callout><p>${next}</p>`;
      return;
    }
    if (h.kind === 'proposal') {
      root.innerHTML = `<div class="furniture-stack">${V.clientProposal(h.snapshot, h.recipient, h.note, 'h1')}
        ${decisionForm(h)}
        <goa-button type="tertiary" id="external-print">Print / save proposal PDF</goa-button>
      </div>`;
      return;
    }
    const fields = U.input('external-person', 'Your name') +
      (h.kind === 'delivery' ? U.input('external-date', 'Actual delivery date', '', 'date') + h.lines.map(l => U.input('external-quantity-' + l.id, l.name + ' · delivered quantity (up to ' + l.quantity + ')', '0', 'number')).join('') + U.input('external-source', 'Delivery reference') : '') +
      U.text('external-note', 'Your update or requested information') + U.upload();
    root.innerHTML = `<div class="furniture-stack">
      <header><p class="furniture-meta">${esc(h.snapshot.ref)} · For ${esc(h.recipient)}</p>
        <h1>${h.kind === 'delivery' ? 'Report a delivery' : 'Provide requested information'}</h1><p>${esc(h.snapshot.title)}</p></header>
      <goa-callout type="information" heading="What is requested"><p>${esc(h.note || 'Provide the information requested by the sender.')}</p></goa-callout>
      <section class="furniture-card"><h2>Your response</h2>
        <form class="cmac-form furniture-stack" onsubmit="return false">${fields}${U.feedback()}<goa-button type="primary" id="external-submit">Submit response</goa-button></form>
      </section>
    </div>`;
  }
  document.addEventListener('_click', async e => {
    if (e.target.id === 'go-to-response') {
      const target = root.querySelector('#client-decision h2');
      target.focus({ preventScroll: true });
      target.scrollIntoView({block:'start'});
      return;
    }
    if (e.target.id === 'back-to-proposal') {
      const heading=root.querySelector('.f04-client-proposal h1');
      heading.tabIndex=-1;
      heading.focus({preventScroll:true});
      heading.scrollIntoView({block:'start'});
      return;
    }
    if (e.target.id === 'external-print') {
      const handoff = F.external(token);
      if (!handoff || handoff.closed || handoff.unavailable || handoff.response) return;
      try { V.openProposalPDF(handoff.snapshot, handoff.recipient); }
      catch (err) { root.querySelector('.cmac-form-feedback').textContent = err.message; }
      return;
    }
    if (e.target.id !== 'external-submit' || saving) return;
    const submittedToken = token, form = e.target.closest('form'), h = F.external(submittedToken), target = e.target;
    saving = true; target.setAttribute('disabled', 'true');
    try {
      if (!h || h.unavailable || h.closed || h.response) { render(); return; }
      const input = { person: U.read(form, 'external-person'), choice: U.read(form, 'external-choice'), note: U.read(form, 'external-note'), source: U.read(form, 'external-source'), date: U.read(form, 'external-date'), quantities: Object.fromEntries(h.lines.map(l => [l.id, U.read(form, 'external-quantity-' + l.id)])) };
      if (h.kind === 'proposal' && input.choice === 'changes' && !input.note.trim()) {
        throw new Error('Describe the changes you need.');
      }
      F.checkText(input);
      input.files = await F.storeFiles(h.snapshot.ref, U.filesFor.get(form) || []);
      // File storage can finish after navigation to a different invitation.
      if (!form.isConnected || location.hash.slice(1) !== submittedToken) return;
      F.respond(submittedToken, input); render(); root.focus();
    } catch (err) { U.error(form, err); }
    finally { saving = false; if (target.isConnected) target.removeAttribute('disabled'); }
  });
  addEventListener('hashchange', render);
  addEventListener('storage', e => {
    if (e.key !== window.FurnitureDemo.key || saving) return;
    const h = F.external(token);
    if (!h || h.unavailable || h.response || h.closed) { render(); return; }
    const rule = root.querySelector('[data-links-warning]');
    if (rule) rule.hidden = !h.multipleLinks;
  });
  render();
})();
