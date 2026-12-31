// Read-only overviews. Always use the recorded item, quantity, source and
// current proposal version. A missing measurement is not a fit assessment.
(() => {
  'use strict';
  const { esc, money, photoSource } = window.FurnitureView;
  const pair = ([label,value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
  const pairs = rows => `<dl class="focus-pairs">${rows.filter(([,v])=>v!=null&&v!=='').map(pair).join('')}</dl>`;
  function split(title, body, caption, facts, tone='') {
    return `<section class="milestone-brief ${tone}">
      <div><h3>${esc(title)}</h3>${body}</div>
      ${facts ? `<aside><h4>${esc(caption)}</h4>${facts}</aside>` : ''}
    </section>`;
  }
  function item(line, detail, amount='') {
    const image = photoSource(line);
    return `<li class="focus-line">
      ${image ? `<img src="${esc(image)}" width="80" height="64" alt="" loading="lazy">` :
        '<span class="focus-no-image">No image shown</span>'}
      <div><strong>${line.quantity ? esc(line.quantity) + ' × ' : ''}${esc(line.name || line.description || 'Furniture')}</strong>
        ${detail ? `<p>${esc(detail)}</p>` : ''}</div>
      ${amount ? `<span>${esc(amount)}</span>` : ''}
    </li>`;
  }
  const items = (lines, render) => `<ul class="focus-items">${lines.map(render).join('')}</ul>`;
  const sum = (lines,key) => lines.reduce((total,line)=>total+line[key],0);
  function review(ctx) {
    const facts = window.FurnitureDemo.submittedFacts(ctx.r);
    const dates = WORTS_TIMING.requiredRows(facts);
    const attachments = facts.attachments || [];
    const lines = facts.items?.length ? facts.items :
      [{...ctx.r.preferenceSnapshot, name:ctx.r.preferenceSnapshot?.name || facts.item, quantity:facts.quantity}];
    const detail = line => {
      const kind = line.type==='New' ? 'New' : line.type==='Recycled' ? 'Recycled · No charge' : facts.subtype;
      return [kind, line.width && line.depth && line.width + ' × ' + line.depth + ' mm'].filter(Boolean).join(' · ');
    };
    const evidenceList = attachments.length ? window.FurnitureCmacUI.evidence(attachments,ctx.reference,true) :
      '<p>No original attachments.</p>';
    return split('Requested furniture', items(lines,l=>item(l,detail(l))) +
      (facts.description?`<p class="furniture-copy">${esc(facts.description)}</p>`:'') + pairs(dates),
      'Submitted files',evidenceList,'review-request');
  }
  function estimate(ctx, inConversation = false) {
    const {price} = ctx;
    const reuseOnly = price.lines.every(l=>l.type==='Recycled');
    const amount = l => l.type==='Recycled' ? 'No charge' :
      l.furnitureTotal!=null && l.deliveryTotal!=null ? money(l.furnitureTotal + l.deliveryTotal) : 'No estimate';
    const body = items(price.lines,l=>item(l,[l.type,l.timing].filter(Boolean).join(' · '),amount(l)));
    const total = `<strong class="focus-amount"${inConversation?'':' data-process-total'}>${reuseOnly?'No charge':esc(money(price.total))}</strong>`;
    const title='Proposal' + (price.version!=null ? ' v'+price.version : '');
    const detail=split(inConversation ? 'Furniture' : title,body,
      reuseOnly?'Warehouse furniture':'Estimate · CAD', total + (reuseOnly?'':pairs([
        ['New furniture', money(price.totals.furniture)],['Delivery',money(price.totals.delivery)],
        ['Tax treatment',price.taxBasis]
      ])), 'estimate-brief');
    if (inConversation) return `<goa-details class="message-proposal" heading="${esc(title)} · Cost breakdown" maxwidth="100%">${detail}</goa-details>`;
    return detail + WORTS_WIDTHS.render(ctx.r || {proposal:price});
  }
  function delivery(ctx, status) {
    const ready = ctx.f.readiness, lines=ctx.price?.lines || [];
    const info = WORTS_TIMING.deliveryRows({proposal:ctx.price,deliveryTiming:status.deliveryTiming});
    const body = items(lines,l=>item(l,l.type==='Recycled'?'Warehouse · No charge':l.type));
    return split('Delivery details',body+pairs(info),'Receiving site',pairs([
      ['Location',ready?.address || [ctx.snapshot.building,ctx.snapshot.floor].filter(Boolean).join(' · ')],
      ['Site contact',ready?.contact || [ctx.snapshot.site,ctx.snapshot.sitePhone].filter(Boolean).join(' · ')],
      ['Delivery window',ready?.window],['Availability',ready?.availability]
    ]));
  }
  function verification(ctx) {
    const {f,r} = ctx;
    const batches = f.deliveries || [], waiting = batches.filter(b=>!b.receipt);
    const rows = window.FurnitureFulfilment.summary(r);
    const open = (f.issues||[]).filter(i=>!i.resolved);
    if (waiting.length) {
      return split('Check the delivery',waiting.map(b=>items(b.lines,line=>{
        const row = rows.find(x=>x.id===line.id);
        return item({...row,quantity:line.quantity},'Reported '+WORTS_PROCESS.when(b.at));
      })).join(''),'Delivery report',waiting.map(b=>pairs([['Reported by',b.by],['Source',b.source]])).join(''));
    }
    const overview = window.FurnitureFulfilment.receivingOverview(r);
    if (!overview?.affected?.length) return '';
    const body = items(overview.affected,line=>item(rows.find(x=>x.id===line.id) || line,
      `${line.accepted} accepted · ${line.damaged} damaged · ${line.missing} missing`));
    const issue = open[0];
    return split('Receiving report',body + `<p class="furniture-copy">${esc(issue.text)}</p>`,
      'Open issue',pairs([['Reported by',issue.by],['Reported',WORTS_PROCESS.when(issue.at)],['Source',issue.source]]));
  }
  function settlement(ctx) {
    const {invoice,payment} = ctx.f;
    const claim = ctx.f.milestones?.claimed || ctx.f.claim;
    if (!invoice || !ctx.price?.totals.newQuantity) return '';
    const comparable = [ctx.price.total, invoice.amount].every(Number.isSafeInteger);
    const heading = comparable && ctx.price.total === invoice.amount ? 'Invoice matches the estimate' :
      comparable ? 'Invoice differs from the estimate' : 'Invoice received';
    // No approval, claim or payment is inferred from an amount match.
    const body = `<div class="settlement-amounts">
        <div>Proposal estimate · CAD<strong>${esc(money(ctx.price.total))}</strong></div>
        <div>Supplier invoice · CAD<strong>${esc(money(invoice.amount))}</strong></div></div>`;
    return split(heading,body,'Settlement',pairs([
      ['Invoice',invoice.reference || 'Reference not recorded'],
      ['Claim',claim?.reference || claim?.status || 'Not recorded'],
      ['Payment',payment?.status === 'confirmed' ? 'Confirmed' : 'Unconfirmed']
    ]));
  }
  function closure(ctx) {
    const lines=window.FurnitureFulfilment.summary(ctx.r), done = ctx.f.closure;
    if (!done || !lines.length || !ctx.f.deliveries?.some(b=>b.receipt)) return '';
    const count=sum(lines,'accepted'),total=sum(lines,'quantity');
    if (!Number.isSafeInteger(total) || count>total || lines.some(l=>l.accepted>l.quantity)) return '';
    return split(`${count} of ${total} accepted`, items(lines,l=>item(l,
      l.accepted+' accepted'+(l.type==='Recycled'?' · No charge':''))),'Closure record',
      pairs([['Closed by',done.by],['Closed on',WORTS_PROCESS.when(done.at)],['Source',done.source]]));
  }
  function render(ctx,stage,status) {
    if (stage.id === 'costed' && ctx.price?.lines.length) return estimate(ctx);
    if (!ctx.r) return '';
    if (stage.id === 'costed' && ctx.staff) return review(ctx);
    if (stage.id === 'work' && ctx.f.readiness) return delivery(ctx,status);
    if (stage.id === 'verified') return verification(ctx);
    if (stage.id === 'claimed') return settlement(ctx);
    if (stage.id === 'closed') return closure(ctx);
    return '';
  }
  function conversation(ctx) {
    return ctx.price?.lines.length ? estimate(ctx,true) : '';
  }
  window.WORTS_MILESTONE_FOCUS = Object.freeze({render,conversation});
})();
