// A task's success condition and its confirmation must describe the same UI state.
export function targetFor(task) {
  return task.target ?? targets[task.key];
}
export const targets = {
  find: {event:'order:1060', message:'You opened the Camrose work order for eight visitor chairs.'},
  messages: {event:'messages:1038', message:'You opened Jordan’s conversation about the east office workstations.'},
  draft: {event:'draft:002', message:'You opened the saved request for six meeting-room chairs.'},
  preview: {event:'preview:1038', message:'You opened the preview of Jordan’s layout notes.'},
  reply: {event:'reply:1038', message:'You saved a reply to Jordan in the outbox.'}
};
