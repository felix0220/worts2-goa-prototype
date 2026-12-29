(() => {
  'use strict';
  const clone = value => JSON.parse(JSON.stringify(value));
  // Intake proposals use dollars per line. Coordinator proposals store cents per unit.
  // Propagate absent amounts so an incomplete estimate cannot look like free delivery.
  const supplied = value => (typeof value === 'number' || (typeof value === 'string' && value.trim())) &&
    Number.isFinite(Number(value)) && Number(value) >= 0;
  const plus = (a, b) => Number.isFinite(a) && Number.isFinite(b) ? a + b : null;
  const dollars = value => value == null ? null : value / 100;
  function normalize(source) {
    if (!source) return null;
    const modern = Array.isArray(source.lines);
    const lines = (modern ? source.lines : source.items || []).map((item, index) => {
      const quantity = Number(item.quantity || 0), name = item.name || item.description || 'Furniture item';
      const recycled = item.type === 'Recycled' || (!item.type && /^recycl(?:ed|e)\b/i.test(name));
      const cost = (total, unit, legacy) => {
        if (recycled) return 0;
        if (!modern) return supplied(legacy) ? Math.round(Number(legacy) * 100) : null;
        if (supplied(total)) return Number(total);
        return supplied(unit) && quantity > 0 ? Math.round(Number(unit) * quantity) : null;
      };
      const furnitureTotal = cost(item.furnitureTotal, item.unit, item.furniture);
      const deliveryTotal = cost(item.deliveryTotal, item.delivery, item.delivery);
      const perItem = amount => recycled ? 0 : quantity && amount != null ? amount / quantity : null;
      return { ...clone(item), id: item.id || 'proposal-line-' + index, name, quantity,
        type: recycled ? 'Recycled' : item.type || 'New', furnitureTotal, deliveryTotal,
        unit: perItem(furnitureTotal), delivery: perItem(deliveryTotal) };
    });
    const totals = lines.reduce((sum, line) => ({ quantity: sum.quantity + line.quantity,
      newQuantity: sum.newQuantity + (line.type === 'Recycled' ? 0 : line.quantity),
      furniture: plus(sum.furniture, line.furnitureTotal), delivery: plus(sum.delivery, line.deliveryTotal) }),
    { quantity: 0, newQuantity: 0, furniture: 0, delivery: 0 });
    return { ...clone(source), lines, totals, total: lines.length ? plus(totals.furniture, totals.delivery) : null,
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
      furniture: dollars(line.furnitureTotal), delivery: dollars(line.deliveryTotal) })), total: dollars(proposal.total) };
  }
  function total(source) { return normalize(source)?.total ?? null; }
  window.WORTS_PRICING = Object.freeze({ normalize, forOrder, total });
})();
