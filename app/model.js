(() => {
  'use strict';

  const key = 'worts-furniture-handoffs-v1';
  const people = {
    requester: { name: 'Kevin', label: 'CMAC' },
    frc: { name: 'Jordan Bennett', label: 'FRC' },
    fc: { name: 'Joy', label: 'Furniture Coordinator' },
    client: { name: 'Morgan Lee', label: 'Client', email: 'morgan.lee@example.test' }
  };
  const proposalRecipients = Object.freeze([
    { id: 'morgan', name: 'Morgan Lee', email: 'morganlee@goauat.ca' },
    { id: 'alex', name: 'Alex Rivera', email: 'alex.rivera@example.test' },
    { id: 'cameron', name: 'Cameron Brooks', email: 'cameron.brooks@example.test' }
  ].map(Object.freeze));
  const catalogue = window.WORTS_INVENTORY;
  if (!catalogue) throw new Error('The furniture inventory has not loaded.');
  const inventory = catalogue.items;
  const stages = {
    received: { label: 'Received', owner: 'FRC queue', next: 'FRC to review the request.' },
    reviewing: { label: 'In review', owner: 'Jordan Bennett · FRC', next: 'Check request details and assign a coordinator.' },
    information: { label: 'Waiting for information', owner: 'Kevin · CMAC', next: 'Kevin to respond in the work order.' },
    response: { label: 'Reply submitted · Awaiting FRC review', owner: 'Jordan Bennett · FRC', next: 'FRC will review your reply. No further action is needed from you right now.' },
    assigned: { label: 'Preparing proposal', owner: 'Joy · Furniture Coordinator', next: 'Prepare furniture options for review.' },
    ready: { label: 'Proposal ready', owner: 'Kevin · CMAC', next: 'Kevin to review and share the proposal.' },
    shared: { label: 'Awaiting client decision', owner: 'Client', next: 'Review the furniture proposal and confirm the selection or request changes.' },
    accepted: { label: 'Selection confirmed', owner: 'Joy · Furniture Coordinator', next: 'Coordinator to confirm purchasing and delivery details.' },
    changes: { label: 'Changes requested', owner: 'Joy · Furniture Coordinator', next: 'Coordinator to review the client’s feedback and revise the proposal.' }
  };

  const now = () => new Date().toISOString();
  const clean = (value, max = 2000) => String(value ?? '').trim().slice(0, max);
  const clone = value => JSON.parse(JSON.stringify(value));
  const asset = id => inventory.find(item => item.id === id);
  const requireValue = (ok, message) => { if (!ok) throw new Error(message); };
  const event = (actor, text, kind = 'status') => ({ actor, text, kind, at: now() });

  function stageFor(request) {
    const stage = stages[request.stage] || stages.received;
    if (request.stage === 'information') {
      const question = request.thread?.findLast(entry => entry.kind === 'question');
      if (question?.text) return { ...stage, next: question.text };
    }
    if (request.stage !== 'shared') return stage;
    const version = request.proposals?.at(-1)?.version;
    if (version == null) return stage;
    const handoffs = (request.handoffs || []).filter(h => h.kind === 'proposal' && h.version === version);
    const active = handoffs.filter(h => !h.revoked && !h.response && Date.parse(h.expires) > Date.now());
    if (handoffs.length && !active.length) {
      return { ...stage, owner: stages.ready.owner, needsProposalLink: true,
        next: 'Create a new proposal link for the client, or record their decision if it arrived by email.' };
    }
    const recipients = active.map(h => h.recipient).join(', ') || request.emails?.findLast(e => e.proposal?.version === version)?.to;
    return { ...stage, owner: recipients ? recipients + (active.length > 1 ? ' · Clients' : ' · Client') : stage.owner,
      next: active.length ? 'Open the shared proposal link and confirm the selection or request changes.' : stage.next };
  }

  function itemSnapshot(item, quantity) {
    return catalogue.snapshot(item.id, quantity);
  }

  function proposalRecord(version, lines) {
    return { version, lines, preparedAt: now(), preparedBy: people.fc.name + ' · Furniture Coordinator' };
  }

  function newRequest(id, facts, preference) {
    const createdAt = now();
    return {
      id, facts, preference, stage: 'received', createdAt,
      statusTracking: { stage: 'Submitted', enteredAt: createdAt },
      thread: [], activity: [event('Kevin · CMAC', 'Request submitted to the demo FRC queue.')],
      proposals: [], emails: []
    };
  }

  function seed() {
    const received = newRequest('PR-2026-1060', {
      title: 'Eight visitor chairs – Camrose reception', subtype: 'Recycle', item: 'Visitor chair',
      quantity: 8, building: 'Camrose Provincial Building', room: 'Floor 1, reception',
      needed: '', description: 'Additional seating for the reception area. Stackable chairs are preferred.',
      attachments: []
    }, 'ST-CHR-207');
    const existing = newRequest('PR-2026-1027', {
      title: 'Fourteen task chairs – McDougall Centre', subtype: 'Combination', item: 'Task chair',
      quantity: 14, building: 'McDougall Centre', room: 'Floor 2, west office',
      needed: '', description: 'Replace task chairs on the second floor.', attachments: []
    }, 'ST-CHR-122');
    const proposal = proposalRecord(1, [itemSnapshot(inventory[0], 4), itemSnapshot(inventory[3], 10)]);
    existing.proposals.push(proposal);
    existing.emails.push(emailRecord(existing, proposal, 'Please review the chair dimensions and condition for the second floor.'));
    existing.stage = 'shared';
    existing.activity.push(event('Kevin · CMAC', 'Proposal v1 shared with Morgan Lee in the demo inbox.'));
    return { version: 1, requests: [received, existing], preferences: {} };
  }

  function emailRecord(request, proposal, message) {
    return {
      id: request.id + '-v' + proposal.version,
      ref: request.id, title: request.facts.title, to: people.client.name, address: people.client.email,
      note: message, sentAt: now(), proposal: clone(proposal), decision: null
    };
  }

  function get() {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
    const initial = seed();
    localStorage.setItem(key, JSON.stringify(initial));
    return initial;
  }

  function save(state) {
    localStorage.setItem(key, JSON.stringify(state));
    window.dispatchEvent(new Event('furniture-demo-change'));
  }

  function preference(draftId, id) {
    const state = get();
    if (id) {
      requireValue(asset(id)?.type === 'Recycled', 'Choose a recycled furniture item.');
      state.preferences[draftId] = id;
    } else {
      delete state.preferences[draftId];
    }
    save(state);
  }

  function importSubmission(id, order) {
    const state = get();
    if (state.requests.some(request => request.id === id)) return;
    const draft = order.snapshot;
    const facts = {
      title: clean(draft.title, 180), subtype: clean(draft.subtype), item: clean(draft.item),
      quantity: Number(draft.quantity), building: clean(draft.building), room: clean(draft.floor),
      needed: clean(draft.date), description: clean(draft.description),
      attachments: draft.files.map(file => ({ id: file.id, owner: id, name: clean(file.name, 180), size: file.size, type: file.type, ...(file.assetText !== undefined ? { assetText: file.assetText } : {}) }))
    };
    Object.assign(facts,window.WORTS_TIMING?.toFacts(draft)||{});
    if (catalogue.held(draft)) facts.items = catalogue.selections(draft).map(l=>({...clone(l.snapshot),quantity:Number(l.quantity)}));
    const selected = Object.hasOwn(draft, 'inventoryPreferenceId') ? draft.inventoryPreferenceId : state.preferences[id];
    const item = asset(selected);
    const preferenceId = ['Recycle', 'Combination'].includes(facts.subtype) &&
      catalogue.matches(item || {}, facts.item) && item ? item.id : '';
    const imported = newRequest(id, facts, preferenceId);
    if (preferenceId) imported.preferenceSnapshot = draft.inventoryPreferenceSnapshot?.id === preferenceId ? clone(draft.inventoryPreferenceSnapshot) : catalogue.snapshot(preferenceId);
    state.requests.unshift(imported);
    save(state);
  }

  function act(id, command, input = {}) {
    const state = get();
    const request = state.requests.find(item => item.id === id);
    requireValue(request, 'This request is unavailable.');
    const phase = r => window.FurnitureFulfilment?.state(r).stage || (r.stage === 'received' ? 'Submitted' : 'Reviewing');
    const previousPhase = phase(request);
    const message = clean(input.message);
    switch (command) {
      case 'claim':
        requireValue(request.stage === 'received', 'This request is already being reviewed.');
        request.stage = 'reviewing';
        request.assignment = { person: people.frc.name + ' · FRC', at: now(), source: 'Demo FRC pickup action' };
        request.activity.push(event('Jordan Bennett · FRC', 'Started initial review.'));
        break;
      case 'ask':
        requireValue(['reviewing', 'response'].includes(request.stage), 'Review the request before asking for information.');
        requireValue(message, 'Enter the information Kevin needs to provide.');
        request.stage = 'information';
        request.thread.push(event('Jordan Bennett · FRC', message, 'question'));
        break;
      case 'reply':
        requireValue(request.stage === 'information', 'This request is not waiting for a reply.');
        requireValue(message, 'Enter a reply.');
        request.stage = 'response';
        request.thread.push(event('Kevin · CMAC', message, 'reply'));
        break;
      case 'assign':
        requireValue(['reviewing', 'response'].includes(request.stage), 'Resolve the open information request before assigning.');
        request.stage = 'assigned';
        request.assignment = { person: people.fc.name + ' · Furniture Coordinator', at: now(), source: 'Demo coordinator assignment action' };
        request.activity.push(event('Jordan Bennett · FRC', 'Assigned the request to Joy, Furniture Coordinator.'));
        break;
      case 'prepare': {
        requireValue(['assigned', 'changes'].includes(request.stage), 'This request is not ready for proposal preparation.');
        const lines = inventory.flatMap(item => {
          const quantity = Number(input.quantities?.[item.id] || 0);
          requireValue(Number.isInteger(quantity) && quantity >= 0, 'Enter whole quantities of zero or more.');
          requireValue(!quantity || request.facts.subtype !== 'Recycle' || item.type === 'Recycled', 'A Recycle proposal can only include no-charge recycled furniture.');
          requireValue(item.stock === null || quantity <= item.stock, item.name + ' has ' + item.stock + ' sample units available.');
          if (!quantity) return [];
          const line = itemSnapshot(item, quantity);
          const matchNote = String(input.matchNotes?.[item.id] || '').trim();
          return [matchNote ? { ...line, matchNote } : line];
        });
        requireValue(lines.length && lines.reduce((total, line) => total + line.quantity, 0) === request.facts.quantity,
          'The proposal quantity must match the ' + request.facts.quantity + ' requested items.');
        if (request.facts.items?.length) {
          const required = new Map();
          for (const line of request.facts.items) required.set(line.kind,(required.get(line.kind)||0)+line.quantity);
          const proposed = new Map();
          for (const line of lines) proposed.set(line.kind,(proposed.get(line.kind)||0)+line.quantity);
          requireValue([...required].every(([kind,quantity])=>proposed.get(kind)===quantity) && [...proposed.keys()].every(kind=>required.has(kind)),
            'Match each requested furniture type: '+[...required].map(([kind,n])=>n+' × '+kind).join(', ')+'.');
        }
        const version = (request.proposals.at(-1)?.version || 0) + 1;
        const proposal = proposalRecord(version, lines);
        request.proposals.push(proposal);
        request.stage = 'ready';
        request.activity.push({ ...event(proposal.preparedBy, 'Prepared proposal v' + version + ' for Kevin.', 'proposal'), proposalVersion: version });
        break;
      }
      case 'share': {
        requireValue(request.stage === 'ready', 'The current proposal has already been shared or is unavailable.');
        requireValue(input.recipient === people.client.email, 'Choose Morgan Lee as the recipient.');
        const proposal = request.proposals.at(-1);
        request.emails.push(emailRecord(request, proposal, message));
        request.stage = 'shared';
        request.activity.push(event('Kevin · CMAC', 'Proposal v' + proposal.version + ' shared with Morgan Lee in the demo inbox.'));
        break;
      }
      case 'decision': {
        const email = request.emails.at(-1);
        requireValue(request.stage === 'shared' && email?.id === input.emailId && !email.decision,
          'This version is no longer open for a decision.');
        requireValue(['accepted', 'changes'].includes(input.choice), 'Choose a decision.');
        requireValue(input.choice !== 'changes' || message, 'Describe the change you need.');
        email.decision = { choice: input.choice, note: message, at: now(), person: email.to };
        request.stage = input.choice;
        const action = input.choice === 'accepted' ? 'confirmed the selection' : 'requested changes';
        request.activity.push(event(email.to ? email.to + ' · Client' : 'Client', 'Client ' + action + ' on proposal v' + email.proposal.version + '.'));
        break;
      }
      default:
        throw new Error('This action is unavailable.');
    }
    const nextPhase = phase(request);
    if (nextPhase !== previousPhase) request.statusTracking = { stage: nextPhase, enteredAt: now() };
    request.revision = (request.revision || 0) + 1;
    save(state);
    return request;
  }

  function totals(lines) {
    return lines.reduce((sum, line) => {
      sum.quantity += line.quantity;
      // A saved demo proposal may contain prices from before the warehouse policy was corrected.
      if (line.type === 'New') {
        sum.newQuantity += line.quantity;
        sum.furniture += line.unit * line.quantity;
        sum.delivery += line.delivery * line.quantity;
      }
      return sum;
    }, { furniture: 0, delivery: 0, quantity: 0, newQuantity: 0 });
  }

  window.FurnitureDemo = { key, people, proposalRecipients, inventory, stages, stageFor, get, asset, act, preference, importSubmission, totals };
})();
