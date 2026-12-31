const tasks = [
  ['t1', 'Submit a furniture request'],
  ['t2', 'Check the progress of a request'],
  ['t3', 'Respond to a request that needs attention'],
  ['t4', 'Review and share a furniture proposal']
];

const byId = id => document.getElementById(id);
const heading = document.querySelector('h1');
const title = heading.textContent;
const list = byId('tasks');
function number(i) {
  const label = document.createElement('span');
  label.textContent = String(i + 1).padStart(2, '0');
  return label;
}

tasks.forEach(([id, name], i) => {
  const item = document.createElement('li');
  const link = document.createElement('a');
  link.href = '#' + id;
  link.append(number(i), name);
  item.append(link);
  list.append(item);
});

function render() {
  const index = tasks.findIndex(([id]) => id === location.hash.slice(1));
  const overview = index < 0;
  list.hidden = !overview;
  byId('steps').hidden = overview;
  byId('task').hidden = overview;
  byId('back').href = overview ? '/' : '#tasks';
  byId('back').setAttribute('aria-label', overview ? 'Back to PRISM' : 'All tasks');
  if (overview) {
    heading.textContent = title;
  } else {
    heading.replaceChildren(number(index), tasks[index][1]);
    for (const [control, i] of [['prev',index-1],['next',index+1]]) {
      const a = byId(control);
      a.hidden = !tasks[i];
      if (tasks[i]) a.href = '#' + tasks[i][0];
    }
  }
  document.title = heading.textContent + ' · PRISM';
  heading.focus({preventScroll:true});
  window.scrollTo(0,0);
}
window.addEventListener('hashchange',render);
render();
