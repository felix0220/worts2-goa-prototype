// A new, in-memory demo workspace for each task. Used before the product scripts load.
(() => {
  function memoryStore() {
    const values = new Map();
    return {
      get length() {return values.size;},
      key: i => [...values.keys()][i] ?? null,
      getItem: k => values.get(String(k)) ?? null,
      setItem: (k,v) => values.set(String(k),String(v)),
      removeItem: k => values.delete(String(k)),
      clear: () => values.clear()
    };
  }
  for (const key of ['localStorage','sessionStorage']) {
    Object.defineProperty(window, key, {value:memoryStore()});
  }
  sessionStorage.setItem('worts-furniture-demo-session','{"version":1,"account":"cmac-sample"}');
  const intro = 'prism.requests.intro.kevin.cmac@goa.com';
  sessionStorage.setItem(intro+'.session','open');
  localStorage.setItem(intro,'1');

  // No participant files are needed in this study. Keep them out of the native file store.
  for (const type of ['click','drop','change','paste']) {
    addEventListener(type, e => {
      if (e.dataTransfer?.files.length || e.clipboardData?.files.length ||
          e.composedPath().some(n => n.matches?.('input[type=file],goa-file-upload-input'))) {
        e.stopImmediatePropagation();
        e.preventDefault();
        window.frameElement?.dispatchEvent(new CustomEvent('observe',{detail:'uploadBlocked'}));
      }
    }, true);
  }
})();
