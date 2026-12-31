// Attach only to PRISM's two entry screens. No changes inside the operational workspace.
(() => {
  if (window.WORTS_FRC || window.top !== window) return;
  for (const main of document.querySelectorAll('.demo-login-main, #f17-home main')) {
    const section = document.createElement('section');
    section.style.marginTop = 'var(--goa-space-l)';
    section.setAttribute('aria-label','Self-guided study');
    section.innerHTML = `<goa-container type="non-interactive" accent="thin" padding="relaxed">
      <goa-text as="h2" size="heading-s" mt="none" mb="xs">Self-guided study</goa-text>
      <goa-text as="p" size="body-s" mt="none" mb="m">Try two sample tasks in a separate workspace. Your actions and answers won’t be saved.</goa-text>
      <goa-button type="secondary">Preview study</goa-button>
    </goa-container>`;
    section.querySelector('goa-button').addEventListener('_click', () => location.assign('/study/'));
    main.append(section);
  }
})();
