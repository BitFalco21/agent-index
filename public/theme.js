// Runs before the first paint so a saved theme never flashes.
try {
  const theme = localStorage.getItem('theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {}
document.documentElement.classList.add('js');
// Only /tools styles this: it hides the unfiltered rows until the filtered ones are ready.
if (location.search) document.documentElement.classList.add('filtering');
