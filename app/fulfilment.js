(() => {
  'use strict';
  const D = window.FurnitureDemo;
  const copy = x => JSON.parse(JSON.stringify(x));
  const now = () => new Date().toISOString();
  const clean = (x, max = 2000) => String(x ?? '').trim().slice(0, max);
  const need = (ok, message) => { if (!ok) throw new Error(message); };
  const uid = () => crypto.randomUUID();
  const record = id => D.get().requests.find(r => r.id === id);
  const latest = r => r.proposals.at(-1);
  const paid = r => !!latest(r)?.lines.some(l => l.type === 'New');
  const evidence = r => r.fulfilment?.evidence || [];
  function update(id, revision, action, fn) {
    const state = D.get(), r = state.requests.find(x => x.id === id);
    need(r, 'This work order is unavailable.');
    need((r.revision || 0) === revision, 'This work order changed. Reopen it before saving; your input is still here.');
    need(!r.fulfilment?.closure, 'This work order is closed and read-only.');
    const previousStage = stateOf(r);
    fn(r);
    const nextStage = stateOf(r);
    if (nextStage !== previousStage) r.statusTracking = { stage: nextStage, enteredAt: now() };
    r.revision = (r.revision || 0) + 1;
    r.activity.push({ actor: action.actor, text: action.text, kind: action.kind || 'fulfilment', at: now() });
    localStorage.setItem(D.key, JSON.stringify(state));
    window.dispatchEvent(new Event('furniture-demo-change'));
    return r;
  }
  // Keep the clock with the successful business action; reading a page or adding a message
  // must not invent or reset a stage-entry date for an existing record.
  const stateOf = r => state(r).stage;
  function data(r) {
    return r.fulfilment || { deliveries: [], issues: [], evidence: [], decisions: [] };
  }
  function edit(r) {
    r.fulfilment ||= { deliveries: [], issues: [], evidence: [], decisions: [] };
    return r.fulfilment;
  }
  function summary(r) {
    const f = data(r), lines = latest(r)?.lines || [];
    return lines.map(l => {
      const entries = (f.deliveries || []).map(b => ({ batch: b, q: b.lines.find(x => x.id === l.id)?.quantity || 0 }));
      const accepted = entries.reduce((n, x) => n + (x.batch.receipt?.lines.find(y => y.id === l.id)?.accepted || 0), 0);
      const damaged = entries.reduce((n, x) => n + (x.batch.receipt?.lines.find(y => y.id === l.id)?.damaged || 0), 0);
      const unconfirmed = entries.reduce((n, x) => n + (!x.batch.receipt ? x.q : 0), 0);
      return { ...l, accepted, damaged, unconfirmed, outstanding: Math.max(0, l.quantity - accepted) };
    });
  }
  // The live form and the committed receipt use the same reported vs accepted counts.
  function receiptLine(line, counts, outstanding) {
    const accepted = Number(counts?.accepted || 0), damaged = Number(counts?.damaged || 0);
    need(Number.isInteger(accepted) && Number.isInteger(damaged) && accepted >= 0 && damaged >= 0 && accepted + damaged <= line.quantity,
      'Accepted and damaged quantities must be whole numbers within the reported delivery.');
    need(accepted <= outstanding, 'Accepted quantity exceeds the outstanding request quantity.');
    return { id: line.id, accepted, damaged, missing: line.quantity - accepted - damaged };
  }
  // Give a count only when the active issue has an unambiguous receiving record.
  // Never add historical damage to a replacement, or infer missing units from stock.
  function receivingOverview(r) {
    if (!r?.fulfilment) return null;
    const f = r.fulfilment, issues = (f.issues || []).filter(i => !i.resolved);
    const rows = summary(r);
    if (!issues.length || !rows.length || f.closure) return null;
    const batches = f.deliveries || [];
    // A clamped outstanding count cannot prove completion. Check every receipt
    // against its own batch, including any later replacement.
    if (rows.some(row => row.accepted > row.quantity || row.unconfirmed)) return null;
    for (const batch of batches) {
      const seen = new Set();
      if (!batch.receipt?.lines?.length || batch.receipt.lines.length !== batch.lines.length) return null;
      for (const item of batch.receipt.lines) {
        const delivered = batch.lines.find(l => l.id === item.id);
        if (!delivered || seen.has(item.id) || !rows.some(row => row.id === item.id) ||
            ![item.damaged, item.missing, item.accepted].every(n => Number.isSafeInteger(n) && n >= 0) ||
            item.damaged + item.missing + item.accepted !== delivered.quantity) return null;
        seen.add(item.id);
      }
    }
    if (batches.length && rows.every(row => row.quantity > 0 && row.accepted === row.quantity)) return { canConfirm: true };
    if (issues.length !== 1) return null;
    const batch = issues[0].batch ? batches.find(b => b.id === issues[0].batch)
      : batches.length === 1 && (f.issues || []).length === 1 ? batches[0] : null;
    if (!batch) return null;
    const affected = [];
    for (const item of batch.receipt.lines) {
      const row = rows.find(l => l.id === item.id);
      if (item.damaged + item.missing > row.outstanding) return null;
      if (item.damaged || item.missing) affected.push({ ...item, name:row.name, kind:row.kind });
    }
    return affected.length ? { affected } : null;
  }

  function state(r) {
    const f = data(r), rows = summary(r), outstanding = rows.reduce((n, x) => n + x.outstanding, 0);
    const waitingReceipt = (f.deliveries || []).some(b => !b.receipt);
    const issues = (f.issues || []).filter(i => !i.resolved);
    if (f.closure) return { stage: 'Closed', label: 'Work order closed', owner: f.closure.by, waiting: 'No action required', next: 'Review the closure record and retained evidence.', attention: false };
    if (!r.fulfilment || (!f.readiness && !f.deliveries?.length && !f.closure)) {
      const s = D.stageFor(r);
      return { stage: r.stage === 'received' ? 'Submitted' : 'Reviewing', label: s.label, owner: s.owner,
        waiting: s.owner, next: s.next, needsProposalLink: !!s.needsProposalLink,
        attention: !s.incomplete && (!!s.needsProposalLink || ['information', 'ready'].includes(r.stage)) };
    }
    if (f.readiness?.confirmed === false && !f.deliveries?.length) return { stage: 'Reviewing', label: 'Authorisation / arrangements pending', owner: 'Joy · Furniture Coordinator', waiting: paid(r) ? 'Purchasing authorisation and availability' : 'Warehouse availability', next: 'The coordinator must record the required authorisation and arrangements before fulfilment starts.', attention: false };
    if (waitingReceipt) return { stage: 'Fulfilling', label: 'Confirm receipt', owner: 'Kevin · CMAC', waiting: 'Receiving-site confirmation', next: 'Check each reported delivery. Confirm accepted quantities or report damage and missing items.', attention: true };
    if (issues.length) return { stage: 'Fulfilling', label: 'Delivery issue open', owner: 'Joy · Furniture Coordinator', waiting: 'Coordinator follow-up', next: 'Review the issue and any replacement delivery. Confirm resolution after the missing or damaged items are addressed.', attention: false };
    if (outstanding) return { stage: 'Fulfilling', label: f.readiness?.confirmed ? 'Delivery being arranged' : 'Arrangements pending', owner: 'Joy · Furniture Coordinator', waiting: f.readiness?.confirmed ? 'Warehouse / supplier delivery update' : paid(r) ? 'Availability and purchasing authorisation' : 'Warehouse availability and delivery arrangements', next: 'Review the recorded arrangement and next delivery window. An estimated window is not a delivery confirmation.', attention: false };
    return { stage: 'Fulfilling', label: 'Receipt confirmed · Closure pending', owner: 'Joy · Furniture Coordinator', waiting: paid(r) && f.payment?.status !== 'confirmed' ? 'External settlement confirmation' : 'Coordinator closure record', next: 'All items have been accepted. No further action is needed from you. The furniture team checks the applicable records before closure.', attention: false };
  }
  function proof(input, files = []) {
    const source = clean(input.source), person = clean(input.person, 150);
    need(person, 'Enter who provided or confirmed this information.');
    need(source || files.length, 'Add a source reference or a supporting file.');
    return { source, person, files };
  }
  function dated(value) {
    need(/^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value, 'Enter a valid date.');
    need(value <= new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' }), 'An actual event cannot be dated in the future.');
    return value;
  }
  // Reject overlong text before saving. Silent clipping changes the record.
  function checkText(input) {
    for (const [field, name, max] of [['note','Message or note',2000],['source','Source reference',2000],
      ['person','Name',150],['recipient','Recipient',160],['email','Email',200]]) {
      need(String(input[field] ?? '').trim().length <= max, name + ' must be ' + max.toLocaleString('en-CA') + ' characters or fewer.');
    }
  }
  function act(id, command, input = {}) {
    checkText(input);
    const r = record(id);
    need(r, 'This work order is unavailable.');
    return update(id, input.revision ?? (r.revision || 0), { actor: 'Kevin · CMAC', kind: command === 'message' ? 'message' : 'fulfilment', text: {
      receipt: 'Recorded receiving-site confirmation.', issue: 'Reported a delivery issue.', resolve: 'Confirmed a delivery issue resolved.',
      decision: 'Recorded a decision received outside WORTS 2.', revoke: 'Revoked an external response link.', message: 'Sent a message to the furniture team.'
    }[command] || command }, current => {
      const f = edit(current), files = input.files || [];
      if (command === 'receipt') {
        const batch = f.deliveries.find(b => b.id === input.batch);
        need(batch && !batch.receipt, 'This delivery has already been confirmed or is unavailable.');
        const p = proof(input, files), at = dated(input.date);
        const acceptedBefore = summary(current);
        const lines = batch.lines.map(l => receiptLine(l, input.quantities?.[l.id], acceptedBefore.find(x=>x.id===l.id).outstanding));
        const hasIssue = lines.some(l => l.damaged || l.missing);
        need(!hasIssue || clean(input.note), 'Describe the damage or missing items so the coordinator can follow up.');
        batch.receipt = { ...p, at, recordedAt: now(), by: 'Kevin · CMAC', lines, note: clean(input.note) };
        if (hasIssue) f.issues.push({ id: uid(), batch: batch.id, text: clean(input.note), at: now(), by: 'Kevin · CMAC', files, source: p.source });
      } else if (command === 'issue') {
        need(current.fulfilment && !f.closure, 'Delivery details are not available yet.');
        need(clean(input.note), 'Describe the issue.');
        f.issues.push({ id: uid(), text: clean(input.note), at: now(), by: 'Kevin · CMAC', files, source: clean(input.source) });
      } else if (command === 'resolve') {
        const issue = f.issues.find(i => i.id === input.issue);
        need(issue && !issue.resolved, 'This issue has already been resolved.');
        need(summary(current).every(l => !l.outstanding), 'Confirm the remaining items before resolving this delivery issue.');
        issue.resolved = { ...proof(input, files), at: now(), by: 'Kevin · CMAC', note: clean(input.note) };
      } else if (command === 'decision') {
        const p = proof(input, files);
        need(['sourcing', 'client'].includes(input.type), 'Choose a decision type.');
        need(clean(input.note), 'Describe the decision and its rationale.');
        need(input.type !== 'client' || ['accepted', 'changes'].includes(input.choice), 'Choose the client’s decision.');
        need(input.type !== 'client' || current.stage === 'shared', 'This proposal is not awaiting a client decision.');
        f.decisions.push({ id: uid(), type: input.type, ...p, text: clean(input.note), at: now(), by: 'Kevin · CMAC', version: latest(current)?.version });
        if (input.type === 'client') {
          current.stage = input.choice;
          current.emails.at(-1).decision = { choice: input.choice, note: clean(input.note), at: now(), source: p.source, recordedBy: 'Kevin · CMAC', person: p.person };
        }
      } else if (command === 'revoke') {
        const h = (current.handoffs || []).find(x => x.token === input.token);
        need(h && !h.response && !h.revoked, 'This link is no longer open.');
        h.revoked = now();
      } else if (command === 'message') {
        need(clean(input.note) || (current.stage === 'information' && files.length), 'Enter a reply or attach the requested file.');
        current.thread.push({ actor: 'Kevin · CMAC', text: clean(input.note), at: now(), kind: 'reply', files });
        if (current.stage === 'information') current.stage = 'response';
      } else throw new Error('This action is unavailable.');
      f.evidence.push(...files);
    });
  }
  // Keep internal suitability notes off recipient snapshots. Older handoffs
  // are filtered on read as well, without mutating the original record.
  function clientCopy(proposal) {
    if (!proposal) return null;
    const result = copy(proposal);
    for (const item of result.lines || []) delete item.matchNote;
    return result;
  }

  function share(id, input) {
    checkText(input);
    const { kind } = input;
    need(['proposal', 'information', 'delivery'].includes(kind), 'Choose a response form.');
    const recipientIds = input.recipientIds ?? [input.recipientId];
    const contacts = kind === 'proposal'
      ? [...new Set(recipientIds)].map(id => D.proposalRecipients.find(person => person.id === id))
      : [{ name: clean(input.recipient, 160), email: clean(input.email, 200) }];
    if (kind === 'proposal') need(contacts.length && contacts.every(Boolean), 'Select a client from the permitted demo contacts.');
    else need(contacts[0].name && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contacts[0].email), 'Enter a recipient name and a valid email address.');
    const tokens = contacts.map(uid), at = now(), note = clean(input.note);
    const names = contacts.map(person => person.name).join(', ');
    update(id, input.revision, { actor: 'Kevin · CMAC', text: 'Prepared external ' + kind + ' ' +
      (contacts.length === 1 ? 'link' : 'links') + ' for ' + names + '. No live email was sent.' }, current => {
      need(kind !== 'proposal' || ['ready', 'shared'].includes(current.stage), 'This proposal is not open for sharing.');
      need(kind !== 'delivery' || data(current).readiness?.confirmed, 'Delivery arrangements must be confirmed before requesting a delivery report.');
      const proposal = latest(current);
      need(kind !== 'proposal' || proposal, 'No proposal is available.');
      if (kind === 'proposal') {
        need(!D.incompleteProposal(current), 'The coordinator must cover all requested items before sharing.');
        const duplicates = contacts.filter(contact => (current.handoffs || []).some(h => h.kind === kind &&
          h.version === proposal.version && h.email.toLowerCase() === contact.email.toLowerCase() &&
          !h.response && !h.revoked && Date.parse(h.expires) > Date.parse(at)));
        need(!duplicates.length, 'An open link already exists for ' + duplicates.map(contact => contact.name).join(', ') + '. Copy or revoke that link first.');
        if (current.stage === 'ready') {
          current.emails.push({ id: current.id + '-v' + proposal.version, ref: current.id, title: current.facts.title,
            to: names, address: contacts.map(person => person.email).join(', '), note, sentAt: at, proposal: clientCopy(proposal), decision: null });
          current.stage = 'shared';
        }
      }
      const expires = new Date(Date.parse(at) + 7 * 86400000).toISOString();
      const handoffs = current.handoffs ||= [];
      contacts.forEach((contact, index) => handoffs.push({ token: tokens[index], kind, recipient: contact.name, email: contact.email, note, at,
        expires, version: proposal?.version,
        snapshot: { ref: current.id, title: current.facts.title, proposal: kind === 'proposal' ? clientCopy(proposal) : null }, response: null }));
    });
    return input.recipientIds ? tokens : tokens[0];
  }
  const { decidedElsewhere, linkUnavailableReason } = D;
  function external(token) {
    for (const r of D.get().requests) {
      const h = (r.handoffs || []).find(h => h.token === token);
      if (h) return { ...copy(h), unavailable: !!linkUnavailableReason(r, h),
        snapshot: { ...copy(h.snapshot), proposal: h.kind === 'proposal' ? clientCopy(h.snapshot.proposal) : null },
        multipleLinks: h.kind === 'proposal' && D.proposalLinks(r).active.length > 1,
        closed: !!r.fulfilment?.closure, lines: summary(r).map(l => ({ id: l.id, quantity: Math.max(0, l.outstanding - l.unconfirmed), name: l.name })) };
    }
    return null;
  }
  function respond(token, input) {
    checkText(input);
    const found = external(token);
    need(found && !found.unavailable && !found.closed && !found.response, 'This link is unavailable, expired, revoked or already completed.');
    return update(found.snapshot.ref, record(found.snapshot.ref).revision || 0, { actor: clean(input.person) + ' · External response', text: 'Received a response to the external ' + found.kind + ' form. Identity is supplied by the respondent.', kind: 'external' }, r => {
      const h = r.handoffs.find(x => x.token === token), f = edit(r);
      const files = input.files || [];
      need(clean(input.person), 'Enter your name.');
      need(h.kind === 'proposal' || clean(input.note), 'Enter your update or response.');
      if (h.kind === 'proposal') {
        need(r.stage === 'shared' && !r.emails.at(-1)?.decision, 'This proposal already has a decision or has changed.');
        need(['accepted', 'changes'].includes(input.choice), 'Choose a decision.');
        need(input.choice !== 'changes' || clean(input.note), 'Describe the changes you need.');
        r.emails.at(-1).decision = { choice: input.choice, note: clean(input.note), at: now(), person: clean(input.person), recipient: h.recipient, source: 'External response form', files };
        r.stage = input.choice;
      }
      if (h.kind === 'delivery') {
        need(f.readiness?.confirmed, 'Delivery arrangements are no longer confirmed.');
        const lines = found.lines.map(l => ({ id: l.id, quantity: Number(input.quantities?.[l.id] || 0) }));
        need(lines.some(l => l.quantity > 0), 'Enter at least one delivered item.');
        for (const l of lines) need(Number.isInteger(l.quantity) && l.quantity >= 0 && l.quantity <= found.lines.find(x => x.id === l.id).quantity, 'Reported quantities exceed the outstanding delivery or contain invalid numbers.');
        need(clean(input.source) || files.length, 'Add a delivery reference or supporting file.');
        f.deliveries.push({ id: uid(), at: dated(input.date), reportedAt: now(), by: clean(input.person), source: clean(input.source), note: clean(input.note), files, lines: lines.filter(l => l.quantity) });
      }
      h.response = { at: now(), person: clean(input.person), note: clean(input.note), choice: input.choice || '', files };
      f.evidence.push(...files);
    });
  }
  let connection;
  function db() {
    return connection ||= new Promise((resolve, reject) => {
      const req = indexedDB.open('worts-furniture-demo-files', 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('files')) req.result.createObjectStore('files'); };
      req.onsuccess = () => { const d = req.result; d.onversionchange = () => { d.close(); connection = null; }; resolve(d); };
      req.onerror = () => { connection = null; reject(req.error); };
      req.onblocked = () => { connection = null; reject(new Error('File storage is busy. Close older prototype tabs and retry.')); };
    });
  }
  async function storeFiles(owner, files) {
    const entries = [];
    for (const file of files) {
      need(file.size <= 10 * 1024 * 1024 && file.size > 0, 'Use a non-empty file up to 10 MB.');
      need(/\.(pdf|png|jpe?g|txt)$/i.test(file.name), 'Use PDF, PNG, JPG or TXT evidence.');
      const id = uid(), d = await db();
      await new Promise((resolve, reject) => { const tx = d.transaction('files', 'readwrite'); tx.objectStore('files').put({ blob: file, verified: true }, owner + ':' + id); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error('File save was interrupted.')); });
      entries.push({ id, owner, name: file.name, type: file.type, size: file.size, at: now() });
    }
    return entries;
  }
  async function loadFile(owner, file) {
    if (file.assetText !== undefined) return new Blob([file.assetText], { type: file.type || 'text/plain' });
    const d = await db();
    return new Promise((resolve, reject) => { const tx = d.transaction('files', 'readonly'), req = tx.objectStore('files').get(owner + ':' + file.id); req.onsuccess = () => resolve(req.result?.blob || null); req.onerror = () => reject(req.error); });
  }
  function productMeta(data, fallback) {
    const r = record(data.order?.reference);
    if (!r) return fallback;
    const s = state(r);
    return { ...fallback, stage: s.stage, owner: s.owner, pending: s.next, attention: s.attention };
  }
  // Read projection only: keep saved requester records intact while list/dashboard reflect coordination activity.
  function updated(id, fallback) {
    const r = record(id);
    return r ? [fallback, ...r.activity.map(e => e.at), ...r.thread.map(e => e.at), r.fulfilment?.closure?.at].filter(Boolean).sort().at(-1) : fallback;
  }
  // Older demo sends used a generic activity type. Keep their stored history intact.
  const isMessageLog = entry => entry.kind === 'message' ||
    (entry.kind === 'fulfilment' && entry.text === 'Sent a message to the furniture team.');
  function projectRecords(records) {
    return Object.fromEntries(Object.entries(records).map(([id, source]) => {
      const r = record(id);
      if (!source.order || !r) return [id, source];
      const row = copy(source), s = state(r);
      row.order.stage = s.stage;
      // A coordinated reply has both a thread entry and a log entry. Show it once.
      // The requester's separate outbox still uses 'reply' for undelivered messages.
      const activity = r.thread.some(e => e.kind === 'reply') ? r.activity.filter(e => !isMessageLog(e)) : r.activity;
      const additional = [...activity, ...r.thread].map(e => ({
        kind: e.kind === 'reply' || isMessageLog(e) ? 'message' : e.kind === 'fulfilment' ? 'fulfilling' : e.kind,
        author: e.actor, time: e.at, text: e.text
      }));
      if (r.fulfilment?.closure) additional.push({ kind: 'completed', author: r.fulfilment.closure.by, time: r.fulfilment.closure.at, text: r.fulfilment.closure.note });
      row.order.events = [...new Map([...row.order.events, ...additional].map(e => [e.time + e.author + e.text, e])).values()].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
      return [id, row];
    }));
  }
  function installSamples() {
    const P = window.WORTS_PRODUCT;
    need(P, 'Open the CMAC product before loading these examples.');
    const native = JSON.parse(localStorage.getItem(P.key)), state = D.get(), refs = [];
    const base = native.records['PR-2026-1060'];
    const when = now();
    const zone = window.WORTS_TIMING?.policy()?.timeZone || 'America/Edmonton';
    const date = new Date(when).toLocaleDateString('en-CA', {timeZone:zone});
    const modes = ['planned', 'receipt', 'mixed', 'closed', 'issues', 'settlement'];
    for (let index = 0; index < modes.length; index++) {
      const mode = modes[index], id = 'CMAC-2026-' + (2101 + index);
      refs.push(id);
      if (native.records[id] || state.requests.some(r => r.id === id)) continue;
      const newItem = ['mixed', 'settlement'].includes(mode), lines = [{ ...D.inventory[0], quantity: 4 }, ...(newItem ? [{ ...D.inventory[3], quantity: 2 }] : [])];
      const facts = { title: ['Recycled chairs – delivery arrangements', 'Recycled chairs – confirm receipt', 'Mixed chairs – purchasing authorisation pending', 'Recycled chairs – completed delivery', 'Recycled chairs – damage follow-up', 'Mixed chairs – invoice received, settlement pending'][index], subtype: newItem ? 'Combination' : 'Recycle', item: 'Task chair', quantity: newItem ? 6 : 4, building: 'McDougall Centre', room: 'Floor 2, west office', needed: '', description: 'Additional independent work-order example. All external arrangements and documents are sample records.', attachments: [] };
      const proposal = { version: 1, lines, preparedAt: when, preparedBy: 'Joy · Furniture Coordinator' };
      const f = { version: 1, evidence: [], issues: [], decisions: [{ id: uid(), type: 'sourcing', person: 'Joy · Furniture Coordinator', text: newItem ? 'Four recycled chairs are suitable. Two additional new chairs are proposed; purchasing authorisation has not been confirmed.' : 'Four suitable recycled chairs identified. No purchase or payment is required.', source: 'Sample warehouse assessment', at: when, by: 'Joy · Furniture Coordinator' }], deliveries: [], readiness: { confirmed: !newItem, by: 'Joy · Furniture Coordinator', source: 'Sample warehouse arrangement', at: when, availability: newItem ? 'Four recycled chairs confirmed; two new chairs awaiting authorisation' : 'Four chairs confirmed available', contact: 'Taylor Singh · 780-555-0142', address: 'McDougall Centre · Floor 2, west office', window: 'To be confirmed with the receiving site' }, verification: { status: 'pending', note: 'Furniture-specific formal verification requirements are not confirmed.' }, payment: newItem ? { status: 'pending', source: 'No payment confirmation recorded' } : { status: 'not_applicable', source: 'Warehouse recycled chairs provided at no charge' } };
      if (['receipt', 'closed', 'issues'].includes(mode)) f.deliveries.push({ id: id + '-batch1', at: date, reportedAt: when, by: 'Warehouse delivery team', source: 'SAMPLE-DELIVERY-' + id, note: 'Sample delivery report. Awaiting receiving-site confirmation.', files: [], lines: [{ id: lines[0].id, quantity: 4 }] });
      if (mode === 'closed') {
        f.deliveries[0].receipt = { by: 'Kevin · CMAC', person: 'Taylor Singh', at: date, recordedAt: when, source: 'Sample receiving-site confirmation', note: 'All four chairs received in acceptable condition.', lines: [{ id: lines[0].id, accepted: 4, damaged: 0, missing: 0 }], files: [] };
        f.verification = { status: 'recorded', by: 'Kevin · CMAC', source: 'Sample receipt confirmation; formal verification applicability is a demonstration assumption' };
        f.closure = { by: 'Joy · Furniture Coordinator', at: when, source: 'Sample coordinator closure record', note: 'All four recycled chairs received. No payment required. Example closure; formal authority remains to be confirmed.' };
      }
      if (mode === 'issues') {
        f.deliveries[0].receipt = { by: 'Kevin · CMAC', person: 'Taylor Singh', at: date, recordedAt: when, source: 'Sample receiving-site confirmation', lines: [{ id: lines[0].id, accepted: 3, damaged: 1, missing: 0 }], files: [] };
        f.issues.push({ id: id + '-issue1', by: 'Kevin · CMAC', at: when, text: 'One chair has a broken caster. A replacement is needed.', source: 'Sample receiving-site report', files: [] });
      }
      if (mode === 'settlement') {
        f.readiness.confirmed = true;
        f.readiness.source = 'Sample warehouse and external purchasing-authorisation records';
        f.readiness.availability = 'Four recycled chairs and two new chairs supplied';
        f.deliveries.push({id:id+'-batch1',at:date,reportedAt:when,by:'Sample supplier / warehouse',source:'SAMPLE-DELIVERY-'+id,files:[],lines:lines.map(l=>({id:l.id,quantity:l.quantity})),receipt:{by:'Kevin · CMAC',person:'Taylor Singh',at:date,recordedAt:when,source:'Sample site confirmation',files:[],lines:lines.map(l=>({id:l.id,accepted:l.quantity,damaged:0,missing:0}))}});
        f.invoice={reference:'SAMPLE-INV-2106',receivedAt:when,amount:145600,source:'Sample supplier invoice for two new chairs and their delivery only'};
        f.payment={status:'pending',source:'No external payment confirmation received'};
      }
      const request = { id, facts, preference: lines[0].id, stage: 'accepted', revision: 0, createdAt: when, proposals: [proposal], emails: [], thread: [], activity: [{ actor: 'Joy · Furniture Coordinator', at: when, text: 'Sample work order provided for local acceptance.', kind: 'sample' }], fulfilment: f };
      state.requests.push(request);
      const n = P.fresh(); n.draft = { ...copy(base.order.snapshot), ...copy(P.facilities.find(x => x.building === facts.building) || {}), title: facts.title, subtype: facts.subtype, floor: facts.room, item: facts.item, description: facts.description, date: facts.needed, quantity: String(facts.quantity), budgetAmount: '', budgetStatus: 'Not yet confirmed', files: [] };
      n.order = { ...copy(base.order), id, reference: id, stage: mode === 'closed' ? 'Closed' : 'Fulfilling', submitted: when, snapshot: copy(n.draft), events: [{ kind: 'sample', author: 'Furniture team', time: when, text: 'Independent local acceptance example.' }], messages: [], shares: [], inbound: [], proposal: null, information: null, clientDecision: null };
      native.records[id] = n;
    }
    localStorage.setItem(P.key, JSON.stringify(native));
    localStorage.setItem(D.key, JSON.stringify(state));
    return refs;
  }
  window.FurnitureFulfilment = { record, data, summary, receiptLine, receivingOverview, state, paid, evidence, checkText, act, share, decidedElsewhere, linkUnavailableReason, external, respond, storeFiles, loadFile, productMeta, updated, projectRecords, installSamples, isMessageLog };
})();
