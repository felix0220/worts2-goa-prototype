const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const records = new Map();
const runtime = {
  localStorage: {getItem: key => records.get(key) ?? null, setItem: (key, value) => records.set(key, value)},
  document: {addEventListener() {}}, addEventListener() {}, dispatchEvent() {},
  Event, crypto, structuredClone, URL, Intl
};
runtime.window = runtime;
vm.createContext(runtime);
for (const file of ['inventory-data', 'model', 'fulfilment', 'proposal-pricing', 'work-order-process']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../app', file + '.js'), 'utf8'), runtime);
}
const {FurnitureDemo: demo, FurnitureFulfilment: fulfilment, WORTS_PROCESS: processView} = runtime;
runtime.WORTS_PRODUCT = {key: 'test-native', fresh: () => ({}), facilities: []};
runtime.localStorage.setItem('test-native', JSON.stringify({records: {'PR-2026-1060': {order: {snapshot: {}}}}}));
// UTC has rolled into Dec 17, but the Alberta civil date is still Dec 16.
runtime.Date = class extends Date {
  constructor(...args) { super(...(args.length ? args : ['2026-12-17T02:15:00Z'])); }
};
fulfilment.installSamples();
delete runtime.Date;
assert.equal(fulfilment.record('CMAC-2026-2102').fulfilment.deliveries[0].at, '2026-12-16');
assert.equal(fulfilment.record('CMAC-2026-2104').fulfilment.deliveries[0].receipt.at, '2026-12-16');
console.log('PASS Fictional delivery and receipt dates use Alberta civil time across UTC midnight');

const id = 'CMAC-2026-2102';
const batch = fulfilment.record(id).fulfilment.deliveries[0];
const line = batch.lines[0];
fulfilment.act(id, 'receipt', {batch: batch.id, date: new Date().toLocaleDateString('en-CA', {timeZone:'America/Toronto'}), person: 'Recipient', source: 'Test receipt',
  quantities: {[line.id]: {accepted: line.quantity}}});
assert.equal(processView.read(id).current, 6);
assert.equal(processView.read(id).closed, false);
assert.match(fulfilment.state(fulfilment.record(id)).label, /Closure pending/);
assert.equal(processView.read('CMAC-2026-2104').current, 8);
assert.equal(processView.read('CMAC-2026-2106').current, 7);
console.log('PASS Recycled receipt, mixed settlement and recorded closure remain distinct');

const requestId = 'TEST-CLARIFICATION';
demo.importSubmission(requestId, {snapshot: {title:'Desk request', files:[]}});
demo.act(requestId, 'claim');
demo.act(requestId, 'ask', {message:'Please attach a floor plan.'});
const request = fulfilment.record(requestId);
assert.equal(fulfilment.state(request).next, 'Please attach a floor plan.');
assert.throws(() => fulfilment.act(requestId, 'message', {note:'', files:[]}));
const file = {id:'sample-plan', owner:requestId, name:'plan.pdf'};
fulfilment.act(requestId, 'message', {revision:request.revision, files:[file]});
const answered = fulfilment.record(requestId);
assert.equal(answered.stage, 'response');
assert.equal(answered.thread.at(-1).files[0].id, file.id);
assert.match(fulfilment.state(answered).owner, /FRC/);
assert.equal(fulfilment.state(answered).attention, false);
assert.throws(() => fulfilment.act(requestId, 'message', {revision:request.revision, files:[file]}));
demo.act(requestId, 'ask', {message:'Please confirm the width.'});
assert.equal(fulfilment.state(fulfilment.record(requestId)).next, 'Please confirm the width.');
console.log('PASS File-only clarification reaches FRC, rejects a stale retry and supports a second question');
