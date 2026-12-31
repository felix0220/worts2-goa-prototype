// Synthetic sessions only. Validate them with the same rules as incoming submissions.
// Times here are seconds from the start of the task. No database inserts.
export function examples(study, validate) {
  const first = 'dashboard', order = 'order:1060', second = 'order:1038', messages = 'messages:1038';
  const path = steps=>steps.map(([seconds,code])=>({ms:Math.round(seconds*1000),code}));
  function attempt(steps,rating,confidence,note,outcome='automatic',seconds=steps.at(-1)[0]) {
    return {path:path(steps),rating,confidence,note,outcome,ms:seconds*1000};
  }
  const conversation = (seconds,rating,confidence,note)=>attempt([[0,second],[seconds,messages]],rating,confidence,note);
  const people = [
    ['Jamie Tran','I coordinate furniture orders for regional offices.'],
    ['Morgan Bell','I submit requests for our administrative team.'],
    ['Sam Rivera','I follow up on building requests for several sites.'],
    ['Alex Martin','I help new staff get set up in the office.'],
    ['Chris Patel','I review floor plans and coordinate office moves.'],
    ['Taylor Kim','I track furniture deliveries and installation dates.'],
    ['Cameron Lee','I manage workspace requests for two program teams.'],
    ['Jordan Park','I coordinate meeting rooms and reception areas.']
  ];
  const rows = [
    [
      attempt([[0,first],[7,'order:1011'],[15,'requests'],[24,'search'],[36.8,'result'],[37,order]],3,4,
        'I opened the wrong order first. The location and the eight chairs in the title helped me check the second one.'),
      conversation(12,4,5,'I looked for a message next to the order number. The unread label helped.'),
      'It would help to see the location beside every order number in the list.'
    ],[
      attempt([[0,first],[9,order]],5,5,'The title on the dashboard matched the request.'),
      conversation(8,5,5,'I went straight to View messages.'),''
    ],[
      attempt([[0,first],[10,'requests'],[23,'filter'],[39,'order:1027'],[51,'requests'],[58,'filter']],1,2,
        'I kept looking through the filters for a location. I couldn’t tell which order was from Camrose.','stuck',65),
      conversation(21,3,4,'I expected the question to be in the activity list.'),
      'I usually only know the building name when a colleague calls.'
    ],[
      attempt([[0,first],[9,'active']],2,2,'I didn’t have an order number, so I moved on.','skipped',16),
      conversation(17,4,4,'I thought the conversation would be near the details at the top.'),
      'Could I save a request I need to come back to?'
    ],[
      attempt([[0,first],[5,'search'],[16.8,'result'],[17,order]],4,5,'The search result mentioned Camrose and visitor chairs.'),
      attempt([[0,second],[12,'milestone'],[26,'files']],2,1,
        'I found the file, but I couldn’t see where Jordan asked the question.','stuck',42),
      'I expected the attachment to link back to the message.'
    ],[
      attempt([[0,first],[8,'requests'],[18,'filter'],[29,order]],4,4,'I narrowed down the list and checked the furniture type.'),
      conversation(9,5,4,'I expected a messages button on the work order itself.'),''
    ],[
      attempt([[0,first],[6,'active'],[18,'order:1038'],[28,'dashboard'],[34,'search'],[42.8,'result'],[43,order]],2,3,
        'I checked another order before I saw the search icon. The city was the clue.'),
      conversation(26,3,3,'I read the activity first. I noticed View messages when I went back up.'),
      'On busy days I would want a shortcut to unread messages.'
    ],[
      attempt([[0,first],[8,'requests'],[23,order]],4,4,'The location matched what I was looking for.'),
      {path:path([[0,second],[14,messages]])},null
    ]
  ];
  return rows.map(([a,b,feedback],i)=>{
    const code='P'+String(i+1).padStart(2,'0');
    const start=Date.UTC(2026,11,15,19,30-i*15);
    const [name,responsibility]=people[i];
    const {id,...session}=validate({profile:{name,responsibility},id:String(i+1).padStart(32,'0'),seq:1,attempts:[a,b],
      complete:feedback!==null,feedback},study);
    const elapsed = a.ms+32000+(b.ms ?? b.path.at(-1).ms)+(session.complete?44000:0);
    return {...session,code,started:new Date(start).toISOString(),updated:new Date(start+elapsed).toISOString()};
  });
}
