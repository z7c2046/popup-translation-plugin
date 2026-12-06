(function initPreRenderTheme() {
  try {
    const savedState = localStorage.getItem('ai_translator_state');
    let theme = 'auto';
    let skin = 'animal-island';
    if (savedState) {
      const parsed = JSON.parse(savedState);
      if (parsed) {
        if (parsed.theme) theme = parsed.theme;
        if (parsed.skin) skin = parsed.skin === 'amber' ? 'mono' : parsed.skin;
      }
    }
    const activeTheme = theme === 'auto'
      ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : theme;
    document.documentElement.setAttribute('data-theme', activeTheme);
    document.documentElement.setAttribute('data-skin', skin);
  } catch (e) {}
})();
