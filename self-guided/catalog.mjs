import {targets} from './public/targets.js';
// A study stores a copy of its task rules and the exact product revision.
export const revision = '7e8e1838d921d5ee2bfa3e9fc8bdcaaede396048';
const dashboard = 'dashboard';
const question = 'request/PR-2026-1038/activity';
export const starts = {
  dashboard: 'Dashboard',
  requests: 'My Requests',
  [question]: 'Work order 1038'
};
export const templates = [
  {
    key: 'find', name: 'Find a work order', start: dashboard,
    prompt: 'A colleague in Camrose wants an update on the eight visitor chairs for reception. Open the work order for that request.'
  },
  {
    key: 'messages', name: 'Read a conversation', start: question,
    prompt: 'Jordan has a question about the east office workstations. Open the conversation so you can read what Jordan needs.'
  },
  {
    key: 'draft', name: 'Resume a draft', start: dashboard,
    prompt: 'You started a request for six meeting-room chairs for room 301. Open the saved draft to pick up where you left off.'
  },
  {
    key: 'preview', name: 'Preview an attachment', start: question,
    prompt: 'Jordan attached layout notes to a question about the east office. Open a preview of those notes without downloading them.'
  },
  {
    key: 'reply', name: 'Save an outbox reply', start: question,
    prompt: 'Reply to Jordan about the east office. Let Jordan know that four workstations are affected and the floor plan is not ready. Save the reply to your outbox.'
  },
  {
    key: 'explore', name: 'Open exploration', start: dashboard,
    prompt: 'Explore how you would keep track of furniture requests in your role. Stop when you have seen enough to share your thoughts.'
  }
].map(task=>({...task,goal:targets[task.key]?.event ?? null}));
export const pilot = {
  title: 'Furniture requests',
  question: 'What would you change to make this work better in your day-to-day work?',
  tasks: templates.slice(0, 2),
  revision
};

// Only these codes can cross from the prototype into the results database.
export const events = {
  dashboard: 'Dashboard', requests: 'My Requests', admin: 'Settings', help: 'Help',
  search: 'Opened search', result: 'Selected a search result', filter: 'Used a list filter',
  attention: 'Needs your attention', drafts: 'Drafts', active: 'Active requests', closed: 'Closed requests',
  files: 'Opened files', milestone: 'Inspected a milestone', close: 'Closed messages',
  'preview:1038': 'Previewed layout notes · 1038', 'reply:1038': 'Saved reply to outbox · 1038',
  'draft:001': 'Opened storage cabinet draft · 001', 'draft:002': 'Opened meeting-room chair draft · 002',
  create: 'Request form', receipt: 'Submission receipt', other: 'Other prototype screen',
  reload: 'Restarted the prototype', error: 'Prototype unavailable', hidden: 'Left the tab', visible: 'Returned to the tab'
};
for (const ref of ['1060','1038','1027','1016','1011','0984']) {
  events['order:'+ref] = 'Opened PR-2026-'+ref;
  events['messages:'+ref] = 'Opened messages · '+ref;
}
export const outcomes = {automatic:'Completed automatically', done:'Self-reported finish', stuck:'Couldn’t finish', skipped:'Skipped'};
