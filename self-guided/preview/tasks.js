// Preview only. Each task owns its starting screen and the UI state that ends it.
// The shared pilot can still use its existing event-based targets.
export const tasks = [
  {
    key: 't1', prompt: 'Submit a furniture request',
    start: 'draft/LOCAL-CHAIR14/4',
    target: {
      message: 'Request submitted',
      matches: ({main,view}) => view === 'receipt' && main.dataset.requestRef === 'LOCAL-CHAIR14'
        && !!main.querySelector('.receipt-banner[type="success"] .verification-demo')
    }
  },
  {
    key: 't2', prompt: 'Check the progress of a request',
    start: 'dashboard',
    target: {
      message: 'Request status opened',
      matches: ({view,shown}) => view.startsWith('order:') && shown('.work-order-process .process-status')
    }
  },
  {
    key: 't3', prompt: 'Respond to a request that needs attention',
    start: 'request/PR-2026-1038/activity',
    target: {event: 'reply:1038', message: 'Reply saved to outbox'}
  },
  {
    key: 't4', prompt: 'Review and share a furniture proposal',
    start: 'request/PR-2026-1027/proposal',
    target: {
      message: 'Proposal link created',
      // Exclude older links if the starting record is changed later.
      baseline: doc => new Set([...doc.querySelectorAll('[data-f04-handoff]')].map(card=>card.dataset.f04Handoff)),
      matches: ({main,view}, existing) => view === 'order:1027' &&
        [...main.querySelectorAll('.proposal-links [data-f04-handoff]')].some(card =>
          !existing.has(card.dataset.f04Handoff) &&
          card.querySelector('goa-badge[content="Active link"]') && card.querySelector('a[href*="external.html#"]'))
    }
  }
];
