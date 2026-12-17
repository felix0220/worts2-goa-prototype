(() => {
  'use strict';
  const F = window.FurnitureFulfilment, U = window.FurnitureCmacUI, V = window.FurnitureView;
  const { esc } = V;
  const root = document.querySelector('#external-content');
  let token, saving = false;
  function render() {
    token = location.hash.slice(1);
    const h = F.external(token);
    root.setAttribute('aria-busy', 'false');
    if (!h) { root.innerHTML = '<h1>Response link unavailable</h1><p>This local link could not be found in this browser. Ask the sender for the current link. No response has been submitted.</p>'; return; }
    if (h.unavailable || h.closed) { root.innerHTML = '<h1>This response link is closed</h1><p>This form is no longer accepting responses. Contact the sender if you need to follow up.</p>'; return; }
    if (h.response) {
      const next = h.kind === 'delivery' ? 'The receiving site can now confirm what arrived.'
        : h.kind === 'proposal' ? 'The furniture team can review your decision in this demo.'
        : 'The internal team can review your response and any supporting files on the work order.';
      root.innerHTML = `<h1>Response received</h1><goa-callout type="success" heading="Saved to the work order"><p>${esc(h.snapshot.ref)} · ${esc(h.response.person)} · ${V.timestamp(h.response.at)}</p><p>${esc(h.response.choice || '')} ${esc(h.response.note)}</p></goa-callout><p>${next}</p>`;
      return;
    }
    const fields = U.input('external-person', 'Your name') + (h.kind === 'proposal' ? U.select('external-choice', 'Your decision', [['', 'Choose a decision'], ['accepted', 'Confirm selection'], ['changes', 'Request changes']]) : '') +
      (h.kind === 'delivery' ? U.input('external-date', 'Actual delivery date', '', 'date') + h.lines.map(l => U.input('external-quantity-' + l.id, l.name + ' · delivered quantity (up to ' + l.quantity + ')', '0', 'number')).join('') + U.input('external-source', 'Delivery reference') : '') +
      U.text('external-note', h.kind === 'proposal' ? 'Comments (required when requesting changes)' : 'Your update or requested information') + U.upload();
    root.innerHTML = `<div class="furniture-stack">${h.kind === 'proposal' ? V.clientProposal(h.snapshot, h.recipient, h.note, 'h1') : `<header><p class="furniture-meta">${esc(h.snapshot.ref)} · For ${esc(h.recipient)}</p><h1>${h.kind === 'delivery' ? 'Report a delivery' : 'Provide requested information'}</h1><p>${esc(h.snapshot.title)}</p></header><goa-callout type="information" heading="What is requested"><p>${esc(h.note || 'Provide the information requested by the sender.')}</p></goa-callout>`}<section class="furniture-card"><h2>Your response</h2><form class="cmac-form furniture-stack" onsubmit="return false">${fields}${U.feedback()}<goa-button type="primary" id="external-submit">Submit response</goa-button></form><p class="furniture-meta">Your response is for this task only. Selection confirmation is separate from purchasing authority, receiving-site confirmation and payment.</p></section>${h.kind === 'proposal' ? '<goa-button type="tertiary" id="external-print">Print / save proposal PDF</goa-button>' : ''}</div>`;
  }
  document.addEventListener('_click', async e => {
    if (e.target.id === 'external-print') {
      const handoff = F.external(token);
      if (!handoff || handoff.closed || handoff.unavailable || handoff.response) return;
      try { V.openProposalPDF(handoff.snapshot, handoff.recipient); }
      catch (err) { root.querySelector('.cmac-form-feedback').textContent = err.message; }
      return;
    }
    if (e.target.id !== 'external-submit' || saving) return;
    const form = e.target.closest('form'), h = F.external(token), target = e.target;
    saving = true; target.setAttribute('disabled', 'true');
    try {
      const input = { person: U.read(form, 'external-person'), choice: U.read(form, 'external-choice'), note: U.read(form, 'external-note'), source: U.read(form, 'external-source'), date: U.read(form, 'external-date'), quantities: Object.fromEntries(h.lines.map(l => [l.id, U.read(form, 'external-quantity-' + l.id)])) };
      input.files = await F.storeFiles(h.snapshot.ref, U.filesFor.get(form) || []);
      F.respond(token, input); render(); root.focus();
    } catch (err) { U.error(form, err); }
    finally { saving = false; if (target.isConnected) target.removeAttribute('disabled'); }
  });
  addEventListener('hashchange', render);
  addEventListener('storage', e => { if (e.key === window.FurnitureDemo.key && !saving) { const h = F.external(token); if (!h || h.unavailable || h.response || h.closed) render(); } });
  render();
})();
