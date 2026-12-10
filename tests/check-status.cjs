const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'../app');
const out=process.env.TEST_OUT||path.resolve(__dirname,'../test-results');fs.mkdirSync(out,{recursive:true});
const checks=[],ok=(n,v)=>{assert.ok(v,n);checks.push(n);console.log('PASS',n)},policy=JSON.parse(fs.readFileSync(path.join(root,'status-policy.json')));
const w={dispatchEvent(){},addEventListener(){},FurnitureFulfilment:{state:r=>r.state,record:()=>null}},ctx={window:w,document:{currentScript:{src:'http://test/request-status.js'},querySelectorAll:()=>[]},structuredClone,Intl,Date,Event,URL,fetch:async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,String(url).split('/').at(-1)),'utf8'))}),localStorage:{getItem:()=>null}};
vm.createContext(ctx);
for(const file of ['timing.js','request-status.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
(async()=>{const S=w.WORTS_REQUEST_STATUS;await Promise.all([S.ready,w.WORTS_TIMING.ready]);const now=new Date('2026-12-03T19:00:00Z'),base={reference:'TEST',stage:'Fulfilling',owner:'Assigned coordinator',snapshot:{name:'Kevin',date:'2026-01-01'},events:[{kind:'fulfilling',time:'2026-11-01T19:00:00Z',text:'Delivery arranged'},{kind:'reply',time:'2026-12-03T18:00:00Z',text:'New message'}]};
const read=(changes={},r=null)=>S.read({...structuredClone(base),...changes},{record:r,now});
ok('No fixed inactivity threshold is shipped',policy.stageInactivityDays===null&&!read().stagnant);
ok('Requested dates and estimates passing do not create a confirmed-delivery alert',!read({deliveryTiming:{estimated:{date:'2026-10-01'}}}).overdueDays);
ok('An arrangement flag is not a confirmed delivery date',!read({}, {state:{stage:'Fulfilling',label:'Arranged',owner:'Coordinator',next:'Wait',attention:false},fulfilment:{readiness:{confirmed:true}}}).overdueDays);
const confirm={confirmed:{status:'confirmed',date:'2026-11-26',by:'Coordinator',source:'Booking record'}};
ok('An attributed past confirmed date produces a seven-day overdue alert',read({deliveryTiming:confirm}).overdueDays===7);
const objectConfirmation={confirmed:{...confirm.confirmed,by:{name:'Sample coordinator'}}};
ok('Summary and overdue monitoring accept the same attributed confirmation',read({deliveryTiming:objectConfirmation}).overdueDays===7&&w.WORTS_TIMING.deliveryRows({deliveryTiming:objectConfirmation})[1][1].includes('Sample coordinator'));

// Keep estimate precedence independent from the latest explicitly recorded confirmation.
const originalTiming={...confirm,estimated:{date:'2026-11-24',source:'Original estimate'}};
const coordinatedTiming={confirmed:{...confirm.confirmed,date:'2026-12-04'}};
const fulfilmentTiming={confirmed:{...confirm.confirmed,date:'2026-11-20'}};
const partialEstimate={estimated:{date:'2026-11-28',source:'Coordination estimate'}};
const partialConfirmation={confirmed:{...confirm.confirmed,source:''}};
const timingCases=[
  ['Coordinated timing wins without inheriting the original estimate',originalTiming,coordinatedTiming,'2026-12-04',0,'No estimate recorded'],
  ['Original timing wins when top-level coordination timing is absent',originalTiming,undefined,'2026-11-26',7,'2026-11-24 · Original estimate'],
  ['Legacy fulfilment timing applies when both higher-priority sources are absent',undefined,undefined,'2026-11-20',13,'No estimate recorded'],
  ['A coordination estimate preserves the existing confirmed booking',originalTiming,partialEstimate,'2026-11-26',7,'2026-11-28 · Coordination estimate'],
  ['A partial coordination confirmation does not revive a lower-priority confirmation',originalTiming,partialConfirmation,'',0,'No estimate recorded'],
  ['Empty timing does not withdraw a booking',originalTiming,{},'2026-11-26',7,'No estimate recorded'],
  ['A native estimate and a legacy confirmed booking coexist',partialEstimate,undefined,'2026-11-20',13,'2026-11-28 · Coordination estimate'],
  ['An explicit cancellation supersedes the earlier booking',originalTiming,{confirmed:{status:'cancelled'}},'',0,'No estimate recorded'],
  ['A cleared native booking does not revive the legacy confirmation',{confirmed:null},undefined,'',0,'No estimate recorded']
];
for(const [label,native,coordinated,date,days,estimate] of timingCases){
  const order={...base,deliveryTiming:native};
  const record={deliveryTiming:coordinated,fulfilment:{deliveryTiming:fulfilmentTiming}};
  const status=S.read(order,{record,now});
  const [estimated,confirmed]=w.WORTS_TIMING.deliveryRows({deliveryTiming:S.deliveryTiming(order,record)});
  assert.equal(status.confirmedDate,date,label);
  assert.equal(status.overdueDays,days,label);
  assert.equal(estimated[1],estimate,label);
  ok(label,date ? confirmed[1].startsWith(date+' · ') : confirmed[1]==='Not confirmed');
}

ok('The confirmed date is not overdue on its own day',!read({deliveryTiming:{confirmed:{...confirm.confirmed,date:'2026-12-03'}}}).overdueDays);
ok('A future confirmed date is not overdue',!read({deliveryTiming:{confirmed:{...confirm.confirmed,date:'2026-12-04'}}}).overdueDays);
ok('Missing attribution leaves a date unconfirmed',!read({deliveryTiming:{confirmed:{...confirm.confirmed,source:''}}}).overdueDays);
ok('Invalid calendar dates are not treated as confirmed dates',!read({deliveryTiming:{confirmed:{...confirm.confirmed,date:'2026-02-30'}}}).confirmedDate);
ok('Closed orders never generate delivery or inactivity alerts',!read({stage:'Closed',deliveryTiming:confirm}).overdueDays&&!read({stage:'Closed',deliveryTiming:confirm}).stagnant);
S.configure({...policy,stageInactivityDays:30});ok('A configured threshold flags a dated stage entry',read().stagnant&&read().inactiveDays===32);
ok('A recent reply does not reset stage-entry time',read().stageEnteredAt==='2026-11-01T19:00:00Z');
S.configure({...policy,stageInactivityDays:40});ok('Changing configuration changes monitoring without a source edit',!read().stagnant);
ok('Missing entry history stays unknown instead of inventing a start date',read({events:[]}).monitoring==='missing-entry'&&read({events:[]}).inactiveDays===null);
let rejected=false;try{S.configure({...policy,stageInactivityDays:0})}catch{rejected=true}ok('Invalid policy cannot replace the working policy',rejected&&S.policy().stageInactivityDays===40);
const r={state:{stage:'Reviewing',label:'Awaiting client decision',owner:'Client',waiting:'Client response',next:'Wait for the client',attention:false},activity:[{at:'2026-12-03T14:00:00-07:00',text:'Client update'}],thread:[]};
const s=read({},r);ok('Case handler remains separate from next action by the client',s.handler==='Assigned coordinator'&&s.actionBy==='Client');
ok('Coordination status and next action override stale native proposal instructions',s.status==='Awaiting client decision'&&s.next==='Wait for the client');
ok('Last update uses chronological timestamps including UTC offsets',s.updatedAt==='2026-12-03T14:00:00-07:00');
ok('Unknown case assignment remains Not assigned',read({owner:''},r).handler==='Not assigned');
ok('The requester owns a required reply while the coordinator remains the handler',read({information:{status:'required',text:'Provide layout'}}).actionBy==='Kevin · CMAC');
const queued={information:{status:'required',text:'Provide layout',queuedReplyId:'reply-1'},messages:[{id:'reply-1'}]};
ok('A matching outbox reply awaits delivery without claiming FRC receipt',read(queued).status==='Reply saved · Awaiting delivery' && !read(queued).attention);
ok('A missing or unrelated outbox reply leaves the clarification open',read({...queued,messages:[{id:'older'}]}).attention);
const frozen=JSON.stringify({base,r});S.read(base,{record:r,now});ok('Projection never mutates the saved native or coordination object',JSON.stringify({base,r})===frozen);
const late=S.read({...base,deliveryTiming:{confirmed:{...confirm.confirmed,date:'2026-12-03'}}},{record:null,now:new Date('2026-12-04T01:00:00Z')});ok('Overdue uses the configured Alberta day, not UTC midnight',late.overdueDays===0);
fs.writeFileSync(path.join(out,'status-policy.json'),JSON.stringify({checks,scope:'Synthetic policy fixtures, not GOA thresholds'},null,2));})();
