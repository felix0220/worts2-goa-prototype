// Shared by the participant form, the researcher view and exports.
const questions = {
  find:['How confident were you about which work order to open?', 'What helped you decide which work order to open?'],
  messages:['How confident were you about where to find the conversation?', 'Where did you expect to find Jordan’s question?'],
  draft:['How confident were you about which draft to resume?', 'What helped you recognize the right draft?'],
  preview:['How confident were you about how to preview the file?', 'What made the preview action clear or unclear?'],
  reply:['How confident were you about what would happen to your reply?', 'What do you think happens to the reply after you save it?'],
  explore:['How confident did you feel using this workspace?', 'What helped you find your way around, or got in the way?']
};
export function feedbackFor(task, outcome) {
  if (task.target) return {
    confidence:'How confident did you feel?',
    note:outcome==='stuck' ? 'Where did you get stuck?' : outcome==='skipped' ? 'Why did you skip it?' : task.followUp || 'Your feedback'
  };
  const [confidence,note] = questions[task.key] || questions.explore;
  if (outcome==='stuck' || outcome==='skipped') return {
    confidence:'How confident were you about what to do next?',
    note:outcome==='stuck'?'Where did you get stuck, and what did you expect instead?':'What made you decide to skip this task?'
  };
  return {confidence,note:task.followUp || note};
}
