// Runs before the first paint so the page never flashes in the wrong colors.
try {
  var p = JSON.parse(localStorage.getItem('prefs') || '{}'), d = document.documentElement;
  d.dataset.theme = p.theme || 'light'; d.dataset.size = p.size || 1;
  if (p.spacing) d.dataset.spacing = '1';
} catch (e) { /* defaults are fine */ }
