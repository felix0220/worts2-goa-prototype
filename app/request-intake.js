/* Request-type guidance shared by the picker, Details and the Checklist. */
window.WORTS_INTAKE = (() => {
  'use strict';
  const work={
    'Recycle': ['Warehouse furniture','Use warehouse furniture at no charge, even when you need several kinds of items.'],
    'Purchase New': ['New furniture','Buy new items when suitable furniture is unavailable through reuse.'],
    'Reconfiguration': ['Layout changes','Change an existing furniture or workstation layout.'],
    'Moves': ['Furniture move','Move systems furniture or related workplace furniture.'],
    'Ergonomics': ['Ergonomic support','Request furniture for an ergonomic need or program.'],
    'Combination': ['', 'Combine two or more types of work, such as recycled chairs and new tables.']
  };
  const needOptions = [
    {label:'I need chairs we can reuse', chip:'Reuse chairs', keywords:'warehouse stock seating recycle recycled visitor task', types:['Recycle']},
    {label:'I need desks or tables we can reuse', chip:'Reuse desks or tables', keywords:'warehouse stock recycle recycled workstation', types:['Recycle']},
    {label:'I need a cabinet we can reuse', chip:'Reuse a cabinet', keywords:'warehouse stock storage filing recycle recycled', types:['Recycle']},
    {label:'We need to buy new furniture', chip:'Buy new furniture', keywords:'purchase new chairs desks tables', types:['Purchase New']},
    {label:'We can use what’s in storage and buy the rest', chip:'Reuse some and buy the rest', keywords:'warehouse stock mixed recycled new combination shortfall', types:['Recycle','Purchase New']},
    {label:'We want to rearrange the desks in this room', chip:'Rearrange our desks', keywords:'change office desk layout reconfigure reconfiguration', types:['Reconfiguration']},
    {label:'Our connected desks need to move to another room', chip:'Move our connected desks', keywords:'relocate systems furniture moves', types:['Moves']},
    {label:'We’re moving our desks and changing the layout', chip:'Move and rearrange', keywords:'relocate reconfigure combination', types:['Moves','Reconfiguration']},
    {label:'My chair or desk doesn’t fit me comfortably', chip:'Find a better fit', keywords:'comfortable uncomfortable fit chair desk height ergonomic ergonomics support', types:['Ergonomics']},
    {label:'I need to borrow a desk I can sit or stand at', chip:'Borrow a sit-stand desk', keywords:'ergonomic program ergonomics sit stand loaner', types:['Ergonomics']}
  ];
  const serviceCopy={
    'Furniture':['Furniture','Request furniture, change a layout or move systems furniture.'],
    'Furniture — Non-Systems Furniture Moves [PM]':['Non-systems furniture moves','Property Management · Small boxed moves involving up to 3 workstations and 12 furniture pieces.'],
    'Furniture — Repair [PM]':['Furniture repair','Property Management · Repair damaged parts or refurbish existing furniture.'],
    'Non-Furniture [PM]':['Non-furniture service','Property Management · Request tenant services unrelated to furniture.']
  };
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const filePurposes=Object.freeze({
    photos:'Room photo', floorplan:'Floor plan', sketch:'Layout sketch',
    existing:'Existing furniture photo', labels:'Product label or serial tag',
    sitstand:'Sit-stand height details', ergo:'Ergonomic assessment',
    ti:'Tenant improvement authorization', other:'Other supporting document'
  });
  const fileNameHints={floorplan:/(floor[\s_-]*plan|floor[\s_-]*\d+.*plan|sample[\s_-]*plan)/i,photos:/(work[\s_-]*area|overall[\s_-]*view).*\.(jpe?g|png|webp)$/i,sketch:/sketch/i,ergo:/ergonomic.*assessment/i,sitstand:/sit[\s_-]*stand.*height/i,existing:/existing[\s_-]*furniture/i,labels:/(product[\s_-]*label|serial[\s_-]*tag)/i,ti:/tenant.*improvement.*authori[sz]/i};
  function matchesFileName(name,key){return fileNameHints[key]?.test(name||'')===true;}
  const documents=[
    [filePurposes.floorplan,'If placement matters, bring a floor plan PDF marked with the furniture locations.'],
    [filePurposes.photos,'If access or fit is hard to describe, bring a photo of the space.'],
    [filePurposes.sketch,'If the layout will change, bring a sketch of the new arrangement.']
  ];
  const chosen=d=>needOptions.filter(n=>d.intakeNeeds?.includes(n.chip));
  const sources=d=>[...new Set(chosen(d).flatMap(n=>n.types))];
  const recommendation=d=>{const types=sources(d);return types.length>1?'Combination':types[0]||'';};
  function inventoryRoute(d){
    if(d.subtype==='Recycle')return true;
    if(d.subtype!=='Combination')return false;
    const selected=sources(d);
    return !selected.length || selected.includes('Recycle');
  }
  function hasBoth(d) {
    if (d.subtype !== 'Combination') return false;
    const selected = sources(d);
    return selected.length ? selected.includes('Recycle') && selected.includes('Purchase New')
      : Boolean(d.newItem?.trim() || d.newQuantity);
  }
  const canAddPurchase = d => d.subtype === 'Combination' && (!sources(d).length || hasBoth(d));
  const inScope=d=>d.category==='Furniture' && inventoryRoute(d) && d.guidedIntake===true;
  const buys=d=>d.subtype==='Combination' && sources(d).includes('Purchase New');
  const warehouse='Choose furniture from the warehouse and enter how many you need. Recycled items are free.';
  const purchase='Enter the name and quantity of the new furniture you need.';
  const dates=split=>split?'Enter the dates you need the recycled and new items. You can use one date for both.':'Enter the date you need the furniture on site.';
  function furnitureState(d){
    const lines=WORTS_INVENTORY.selections(d);
    const held=lines.length?lines.every(l=>/^[1-9]\d*$/.test(l.quantity)):!Array.isArray(d.inventorySelections)&&!!d.item && /^[1-9]\d*$/.test(String(d.quantity));
    const buying=hasBoth(d);
    const validNew=!!d.newItem?.trim()&&/^[1-9]\d*$/.test(String(d.newQuantity));
    const facts=lines.map(l=>l.quantity+' × '+l.snapshot.name);
    if(!held)facts.push(warehouse);
    if(buying)facts.push(validNew?d.newQuantity+' × '+d.newItem+' (new)':purchase);
    return {done:held&&(!buying||validNew),text:facts.join(' · ')};
  }
  function group(name,rows,value){
    const label=name==='category'?'Service category':'Furniture request type';
    return '<goa-radio-group class="intake-options" name="'+name+'" value="'+esc(value)+'" arialabel="'+label+'"><div class="intake-grid">'+rows.map(([key,title,detail])=>'<div class="intake-card" data-intake-card="'+esc(key)+'" '+(value===key?'data-selected':'')+'><goa-radio-item name="'+name+'" value="'+esc(key)+'" label="'+esc(title)+'" arialabel="'+esc(title+'. '+detail)+'" maxwidth="100%"></goa-radio-item><span class="intake-description">'+esc(detail)+'</span>'+(name==='subtype'?'<span class="intake-time" hidden></span>':'')+'</div>').join('')+'</div></goa-radio-group>';
  }
  function services(d,rows){return group('category',rows.map(([key,desc])=>[key,...(serviceCopy[key]||[key,desc])]),d.category);}
  function picker(d){
    const selected=chosen(d);
    return '<div class="intake-filter"><label>What are you trying to do?</label><goa-dropdown name="furnitureNeed" width="100%" filterable="true" placeholder="Search or choose a situation" arialabel="Choose a situation" noresults="No matching situations">'+needOptions.filter(n=>!selected.includes(n)).map(n=>'<goa-dropdown-item value="'+esc(n.chip)+'" label="'+esc(n.label)+'" filter="'+esc(n.label+' '+n.keywords)+'"></goa-dropdown-item>').join('')+'</goa-dropdown><div class="intake-chips">'+selected.map(n=>'<goa-filter-chip data-intake-remove="'+esc(n.chip)+'" content="'+esc(n.chip)+'" arialabel="Remove '+esc(n.chip)+'"></goa-filter-chip>').join('')+'</div></div>';
  }
  function types(d,rows){
    return '<section class="choice-section intake-types"><h2>Furniture request type</h2><div id="intake-picker">'+picker(d)+'</div><goa-form-item id="field-subtype" data-field="subtype" type="radio-group">'+group('subtype',rows.map(([key,,desc])=>[key,key,work[key]?.[1]||desc]),d.subtype)+'</goa-form-item><div id="intake-recommendation" aria-live="polite"></div><div id="intake-prep" aria-live="polite"></div></section>';
  }
  function leadTimeLabels(d, key, rules) {
    if (!rules) return [];
    const mixed = key === 'Combination' && hasBoth(d);
    const types = mixed ? ['Recycle', 'Purchase New'] : [key];
    return types.flatMap(type => {
      const rule = rules.leadTimes[type];
      if (!rule) return [];
      const prefix = mixed ? (type === 'Recycle' ? 'Recycled' : 'New') + ' · ' :
        type === 'Combination' ? 'General estimate · ' : 'About ';
      return [prefix + rule.weeks + (rule.weeks === 1 ? ' week' : ' weeks')];
    });
  }

  function nextStep(d) {
    if (!d.subtype) return '';
    const split = WORTS_TIMING.separate(d);
    const suggested = recommendation(d);
    const heading = suggested && suggested !== d.subtype ? 'If you continue with ' + d.subtype : 'Next in Request Details';
    let task = 'List the furniture, quantity and date.';
    if (hasBoth(d)) task = 'List recycled and new items separately, with quantities and ' + (split ? 'dates.' : 'one date.');
    else if (canAddPurchase(d)) task = 'Pick warehouse items, quantities and a date. Add new purchases separately if needed.';
    else if (inventoryRoute(d)) task = 'Pick warehouse items, quantities and a date.';
    return `<h3>${esc(heading)}</h3>
      <p>Check the room and on-site contact. ${task}</p>
      <goa-details heading="Which files would help?" maxwidth="100%">
        <dl class="intake-materials">
          <div><dt>Floor plan</dt><dd>Mark where the furniture goes on a PDF.</dd></div>
          <div><dt>Room photo</dt><dd>Show tight entrances or spaces where fit matters.</dd></div>
          <div><dt>Layout sketch</dt><dd>Show the new arrangement if the layout will change.</dd></div>
        </dl>
      </goa-details>`;
  }

  function sync(d){
    const suggested=recommendation(d),ruleSet=WORTS_TIMING.policy();
    for(const card of document.querySelectorAll('[data-intake-card]')){
      const key=card.dataset.intakeCard, badge=card.querySelector('.intake-time');
      card.toggleAttribute('data-selected',key===(badge?d.subtype:d.category));
      if(!badge)continue;
      const labels = key === (d.subtype || suggested) ? leadTimeLabels(d, key, ruleSet) : [];
      badge.hidden = !labels.length;
      badge.innerHTML = labels.map(label => `<goa-badge type="default" emphasis="subtle" content="${esc(label)}"></goa-badge>`).join('');
    }
    const rec=document.querySelector('#intake-recommendation'),prep=document.querySelector('#intake-prep');
    if(!rec||!prep)return;
    rec.innerHTML = suggested && suggested !== d.subtype
      ? `<strong>Recommended type · ${esc(suggested)}</strong><goa-button id="intake-apply" type="secondary" size="compact">Use recommendation</goa-button>`
      : '';
    const content = nextStep(d);
    if (prep.innerHTML !== content) prep.innerHTML = content;
  }
  return {filePurposes,matchesFileName,services,types,picker,sync,chosen,needOptions,recommendation,inScope,buys,sources,inventoryRoute,hasBoth,canAddPurchase,warehouse,purchase,dates,documents,furnitureState};
})();
