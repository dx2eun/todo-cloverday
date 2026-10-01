(() => {
  const root = document.documentElement;
  let saved = 'dark';
  try { saved = localStorage.getItem('todomate-theme') || 'dark'; } catch {}
  root.dataset.theme = saved === 'light' ? 'light' : 'dark';
  const button = document.createElement('button');
  button.type = 'button'; button.id = 'themeToggle'; button.className = 'topbtn';
  button.setAttribute('aria-label', '화이트 모드로 전환');
  button.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>';
  const draw = () => {
    const light = root.dataset.theme === 'light';
    button.setAttribute('aria-label', light ? '다크 모드로 전환' : '화이트 모드로 전환');
    button.title = light ? '다크 모드' : '화이트 모드';
    button.innerHTML = light
      ? '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.9 13A8.5 8.5 0 0 1 11 3.1 8.5 8.5 0 1 0 20.9 13Z"/></svg>'
      : '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>';
  };
  draw();
  button.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('todomate-theme', root.dataset.theme); } catch {}
    draw();
  });
  document.querySelector('.topright')?.prepend(button);
})();
