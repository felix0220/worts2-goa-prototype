(() => {
  'use strict';
  const clone = value => JSON.parse(JSON.stringify(value));
  const cents = value => Math.round(Number(value || 0) * 100);
  function normalize(source) {
    if (!source) return null;
    const modern = Array.isArray(source.lines);
    const lines = (modern ? source.lines : source.items || []).map((item, index) => {
      const quantity = Number(item.quantity || 0), name = item.name || item.description || 'Furniture item';
      const recycled = item.type === 'Recycled' || /^recycl(?:ed|e)\b/i.test(name);
      const furnitureTotal = recycled ? 0 : modern ? (Number.isFinite(item.furnitureTotal) ? item.furnitureTotal : Number(item.unit || 0) * quantity) : cents(item.furniture);
      const deliveryTotal = recycled ? 0 : modern ? (Number.isFinite(item.deliveryTotal) ? item.deliveryTotal : Number(item.delivery || 0) * quantity) : cents(item.delivery);
      return { ...clone(item), id: item.id || 'proposal-line-' + index, name, quantity,
        type: recycled ? 'Recycled' : item.type || 'New', furnitureTotal, deliveryTotal,
        unit: recycled ? 0 : quantity ? furnitureTotal / quantity : 0,
        delivery: recycled ? 0 : quantity ? deliveryTotal / quantity : 0 };
    });
    const totals = lines.reduce((sum, line) => ({ quantity: sum.quantity + line.quantity,
      newQuantity: sum.newQuantity + (line.type === 'Recycled' ? 0 : line.quantity),
      furniture: sum.furniture + line.furnitureTotal, delivery: sum.delivery + line.deliveryTotal }),
    { quantity: 0, newQuantity: 0, furniture: 0, delivery: 0 });
    return { ...clone(source), lines, totals, total: totals.furniture + totals.delivery,
      taxBasis: source.taxBasis || 'Not recorded', costSource: source.costSource || 'Source not recorded',
      preparedBy: source.preparedBy || 'Not recorded' };
  }
  function forOrder(order) {
    if (!order) return null;
    const coordinated = window.FurnitureDemo?.get().requests.find(r => r.id === order.reference);
    const source = coordinated?.proposals.at(-1) || order.proposal;
    if (!source) return null;
    const proposal = normalize(source);
    const preparation = [...(coordinated?.activity || [])].reverse().find(e => e.text.includes('Prepared proposal v' + source.version));
    proposal.preparedBy = source.preparedBy || preparation?.actor || order.proposal?.preparedBy || 'Not recorded';
    proposal.title = source.title || coordinated?.facts.title || order.snapshot?.title || 'Furniture proposal';
    // Native cards, modal previews and exports use total-dollar lines. Never write this projection back to storage.
    return { ...proposal, items: proposal.lines.map(line => ({ ...clone(line), description: line.name,
      furniture: line.furnitureTotal / 100, delivery: line.deliveryTotal / 100 })), total: proposal.total / 100 };
  }
  function total(source) { return normalize(source)?.total || 0; }
  window.WORTS_PRICING = Object.freeze({ normalize, forOrder, total });
})();
