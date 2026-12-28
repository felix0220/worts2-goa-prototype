/* Canonical illustrative catalogue for requesting and proposal snapshots. No live inventory integration. */
(() => {
  'use strict';
  const items = [
    {
      id: 'ST-CHR-122', name: 'Black mesh task chair', type: 'Recycled', kind: 'Task chair',
      photo: 'mesh', width: 650, depth: 650, height: '980–1,100', seat: '440–560',
      upholstery: 'Black mesh back, black fabric seat', adjustment: 'Seat height, tilt tension and arm height',
      condition: 'Good', note: 'Light wear on an arm cap. Mesh and casters are intact.',
      stock: 4, unit: 0, delivery: 0, timing: '3–5 weeks'
    },
    {
      id: 'ST-CHR-123', name: 'Upholstered task chair', type: 'Recycled', kind: 'Task chair',
      photo: 'fabric', width: 640, depth: 630, height: '960–1,070', seat: '430–540',
      upholstery: 'Charcoal blue fabric, padded back and seat', adjustment: 'Seat height, tilt lock and arm height',
      condition: 'Fair', note: 'Minor pilling on the seat edge. Mechanisms are functional.',
      stock: 8, unit: 0, delivery: 0, timing: '3–5 weeks'
    },
    {
      id: 'ST-CHR-207', name: 'Stackable visitor chair', type: 'Recycled', kind: 'Visitor chair',
      photo: 'visitor', width: 520, depth: 550, height: null, seat: '460',
      upholstery: 'Navy fabric with a tubular steel frame', adjustment: 'Fixed seat and back, armless',
      condition: 'Good', note: 'Small scuff on a rear foot. Overall height is awaiting measurement.',
      stock: 12, unit: 0, delivery: 0, timing: '3–5 weeks'
    },
    {
      id: 'NEW-CHR-401', name: 'Adjustable ergonomic task chair', type: 'New', kind: 'Task chair',
      photo: 'new', width: 670, depth: 665, height: '1,000–1,130', seat: '435–565',
      upholstery: 'Grey frame, black mesh back and fabric seat', adjustment: 'Seat depth, lumbar support and arm height',
      condition: 'New', note: 'Manufacturer dimensions are represented by sample specifications.',
      stock: null, unit: 65000, delivery: 7800, timing: '10–14 weeks'
    },

    {
      id: 'ST-DSK-301', name: 'Maple straight desk', type: 'Recycled', kind: 'Desk',
      image: { src: 'assets/recycled-desk.svg', style: 'illustration', alt: 'Illustration of a maple desk, front and side views' },
      width: 1500, depth: 750, height: '740', seat: null,
      upholstery: 'Maple laminate top with grey steel legs', adjustment: 'Fixed height; adjustable levelling feet',
      condition: 'Good', note: 'Light surface scratches at the back edge. Frame is stable.',
      stock: 6, unit: 0, delivery: 0, timing: 'To be confirmed'
    },
    {
      id: 'ST-DSK-302', name: 'Height-adjustable work desk', type: 'Recycled', kind: 'Height-adjustable desk',
      image: { src: 'assets/recycled-adjustable-desk.svg', style: 'illustration', alt: 'Illustration of a height-adjustable desk, front and side views' },
      width: 1600, depth: 800, height: '650–1,250', seat: null,
      upholstery: 'White laminate top with black height-adjustable steel frame', adjustment: 'Electric height adjustment; handset included',
      condition: 'Good', note: 'Sample function check recorded. Site power and fit must be confirmed.',
      stock: 3, unit: 0, delivery: 0, timing: 'To be confirmed'
    },
    {
      id: 'ST-CAB-501', name: 'Two-door storage cabinet', type: 'Recycled', kind: 'Storage cabinet',
      image: { src: 'assets/recycled-cabinet.svg', style: 'illustration', alt: 'Illustration of a two-door storage cabinet, front and side views' },
      width: 900, depth: 450, height: '1,200', seat: null,
      upholstery: 'Light grey powder-coated steel', adjustment: 'Two adjustable shelves; levelling feet',
      condition: 'Fair', note: 'Scuff on the lower right door. Doors and hinges operate; key is not supplied.',
      stock: 5, unit: 0, delivery: 0, timing: 'To be confirmed'
    },
    {
      id: 'ST-WST-601', name: 'Corner workstation', type: 'Recycled', kind: 'Workstation',
      image: { src: 'assets/recycled-workstation.svg', style: 'illustration', alt: 'Illustration of a corner workstation, front and top views' },
      width: 1800, depth: 1600, height: '740', seat: null,
      upholstery: 'Maple laminate worktop with grey steel supports', adjustment: 'Fixed height; return section included',
      condition: 'Good', note: 'Matching layout and site access need confirmation. No electrical components included.',
      stock: 2, unit: 0, delivery: 0, timing: 'To be confirmed'
    },
    {
      id: 'ST-TBL-701', name: 'Rectangular meeting table', type: 'Recycled', kind: 'Table',
      image: { src: 'assets/recycled-table.svg', style: 'illustration', alt: 'Illustration of a rectangular meeting table, perspective and side views' },
      width: 1800, depth: 900, height: '740', seat: null,
      upholstery: 'Oak-effect laminate top with grey steel legs', adjustment: 'Fixed height; levelling feet',
      condition: 'Good', note: 'Light surface marks. Confirm room clearance and access before arranging delivery.',
      stock: 4, unit: 0, delivery: 0, timing: 'To be confirmed'
    }
  ];
  function freeze(value) { if(value && typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value; }
  for(const item of items) {
    item.catalogueSource='Fictional local prototype inventory';
    item.stockUpdatedAt='2026-11-29';
    item.warehouse='Sample warehouse';
    item.revision=1;
    if(item.type==='Recycled'&&(item.unit!==0||item.delivery!==0))throw new Error('Recycled furniture must have no charge.');
  }
  freeze(items);
  const get=id=>items.find(item=>item.id===id);
  function snapshot(id,quantity) {
    const item=get(id);if(!item)throw new Error('Inventory item not found.');
    const {stock,stockUpdatedAt,warehouse,...visible}=item;
    return JSON.parse(JSON.stringify({...visible,...(quantity===undefined?{}:{quantity})}));
  }
  // Read old single preferences without rewriting existing records.
  function selections(draft, fallbackId = '') {
    const rows = Array.isArray(draft.inventorySelections) ? draft.inventorySelections : (() => {
      const id = Object.hasOwn(draft, 'inventoryPreferenceId') ? draft.inventoryPreferenceId : fallbackId;
      return id ? [{ id, quantity: draft.quantity || '1', snapshot: draft.inventoryPreferenceSnapshot }] : [];
    })();
    return rows.filter(row => get(row.id)?.type === 'Recycled').map(row => ({ id: row.id, quantity: String(row.quantity ?? ''), snapshot: JSON.parse(JSON.stringify(row.snapshot?.id === row.id ? row.snapshot : snapshot(row.id))) }));
  }
  // A held list applies only to the inventory routes. It stays in the draft if the route changes,
  // so switching back restores it, but it must not describe a purchase or other service.
  const held=draft=>draft.category==='Furniture'&&(window.WORTS_INTAKE?.inventoryRoute(draft) ?? ['Recycle','Combination'].includes(draft.subtype))&&Array.isArray(draft.inventorySelections)?draft.inventorySelections:null;
  const matches=(item,kind)=>item.kind===kind||(/chair/i.test(kind||'')&&/chair/i.test(item.kind));
  window.WORTS_INVENTORY=Object.freeze({schemaVersion:1,sample:true,items,get,snapshot,selections,held,matches});
})();
