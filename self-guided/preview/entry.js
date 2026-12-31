// Only the two PRISM entry screens link to the outline.
(() => {
  if (window.WORTS_FRC || window.top !== window) return;
  for (const main of document.querySelectorAll('.demo-login-main, #f17-home main')) {
    const entry = document.createElement('goa-button');
    entry.setAttribute('type','secondary');
    entry.setAttribute('mt','l');
    entry.textContent = 'Self-guided study';
    entry.addEventListener('_click', () => location.assign('/study/'));
    main.append(entry);
  }
})();
