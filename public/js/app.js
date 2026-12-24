import { h, fill, link, button, say } from './lib/dom.js';
import { icon } from './lib/art.js';
import { state, prefs, on, sync } from './lib/store.js';
import { stopReading, readAloud, pageParts } from './lib/reader.js';
import { sayAloud } from './lib/speech.js';
import { openSettings } from './views/settings.js';

const $ = (id) => document.getElementById(id);
const main = $('main');

// [path pattern, module, who may see it]
const ROUTES = [
  [/^\/$/, './views/home.js'],
  [/^\/learn$/, './views/learn.js'],
  [/^\/lesson\/([\w-]+)$/, './views/lesson.js'],
  [/^\/tools$/, './views/tools.js'],
  [/^\/tools\/([a-z-]+)$/, './views/tools.js'],
  [/^\/me$/, './views/me.js'],
  [/^\/signin$/, './views/signin.js'],
  [/^\/password$/, './views/signin.js'],
  [/^\/teach$/, './views/teach.js', 'teacher'],
  [/^\/teach\/(class|learner)\/(\d+)$/, './views/teach.js', 'teacher'],
  [/^\/teach\/(lessons|signs)$/, './views/teach.js', 'teacher'],
  [/^\/teach\/edit\/([\w-]+)$/, './views/maker.js', 'teacher'],
  [/^\/admin$/, './views/admin.js', 'admin'],
];

let leave = null, visit = 0;
export function go(path, { replace = false } = {}) {
  history[replace ? 'replaceState' : 'pushState'](null, '', path);
  return render();
}
async function render({ focus = true } = {}) {
  const mine = ++visit, path = location.pathname.replace(/(.)\/$/, '$1');
  stopReading();
  try { leave?.(); } catch (e) { console.error(e); }
  leave = null;
  if (state.user?.mustChange && path !== '/password') return go('/password', { replace: true });

  const found = ROUTES.find(([re]) => re.test(path));
  if (found?.[2] && state.user?.role !== found[2]) return go('/signin?next=' + encodeURIComponent(path), { replace: true });
  drawChrome(path);
  const page = h('div');
  let title = 'Page not found';
  try {
    if (!found) fill(page, h('div', { class: 'stack' }, h('h1', null, 'This page was not found'), h('p', null, 'The link may be old. Your lessons and tools are still here.'), link('Go to the start', '/', { kind: 'primary' })));
    else {
      const slow = setTimeout(() => { if (mine === visit) fill(main, h('p', { class: 'loading' }, 'Loading…')); }, 250);
      const mod = await import(found[1]);
      const out = await mod.default({ page, params: found[0].exec(path).slice(1), path, query: new URLSearchParams(location.search), go, redraw: () => render({ focus: false }) });
      clearTimeout(slow);
      if (mine !== visit) return out?.leave?.();
      title = out.title; leave = out.leave;
    }
  } catch (e) {
    if (mine !== visit) return;
    console.error(e);
    fill(page, h('div', { class: 'stack' }, h('h1', null, 'This page could not open'), h('p', null, e.status !== undefined ? e.message : 'The internet may be too slow. Try again.'),
      h('div', { class: 'row' }, button('Try again', () => location.reload(), { kind: 'primary' }), link('Go to the start', '/', { kind: ' ' }))));
    title = 'Could not open';
  }
  fill(main, page);
  document.title = path === '/' ? 'Learn Together Liberia' : `${title} – Learn Together`;
  if (focus) {
    window.scrollTo(0, 0);
    const h1 = main.querySelector('h1');
    if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
  }
}

function drawChrome(path) {
  const u = state.user;
  fill($('top'), h('div', { class: 'bar' }, h('a', { class: 'brand', href: '/' }, h('img', { src: '/icons/icon.svg', alt: '' }), h('span', null, 'Learn Together', h('span', { class: 'sr' }, ' Liberia, start page'))),
    h('div', { class: 'row' }, button('Read page', () => readAloud(pageParts(main)), { ic: 'ear', kind: 'quiet' }), button('Settings', openSettings, { ic: 'text', kind: 'quiet' }))));
  const tabs = [['Start', '/', 'home', /^\/$/], ['Learn', '/learn', 'learn', /^\/(learn|lesson)/], ['Tools', '/tools', 'tools', /^\/tools/],
    u?.role === 'teacher' ? ['Teach', '/teach', 'teach', /^\/teach/] : u?.role === 'admin' ? ['Manage', '/admin', 'admin', /^\/admin/] : null,
    u ? ['Me', '/me', 'me', /^\/(me|password)/] : ['Sign in', '/signin', 'me', /^\/signin/]].filter(Boolean);
  fill($('tabs'), tabs.map(([label, href, ic, re]) => h('a', { href, 'aria-current': re.test(path) && 'page' }, icon(ic), h('span', null, label))));
  fill($('foot'), h('p', null, 'Free for every learner in Liberia. Works without internet after your first visit.'));
}

function applyPrefs() {
  const d = document.documentElement;
  d.dataset.theme = prefs.theme; d.dataset.size = prefs.size;
  for (const k of ['spacing', 'calm']) if (prefs[k]) d.dataset[k] = '1'; else delete d.dataset[k];
  let ruler = $('ruler');
  if (prefs.ruler && !ruler) { ruler = h('div', { id: 'ruler', 'aria-hidden': 'true' }); ruler.style.top = '45vh'; document.body.append(ruler); }
  if (!prefs.ruler) ruler?.remove();
}
const moveRuler = (y) => { const r = $('ruler'); if (r) r.style.top = `${y}px`; };
document.addEventListener('pointermove', (e) => moveRuler(e.clientY), { passive: true });
document.addEventListener('touchmove', (e) => moveRuler(e.touches[0].clientY - 40), { passive: true });

// "Speak buttons": says the name of whatever the learner touches or moves to.
document.addEventListener('focusin', (e) => {
  if (!prefs.speakButtons || !$('player').hidden || !e.target.matches?.('a,button,input,select,textarea,summary')) return;
  const t = e.target, label = t.labels?.[0] || t;
  sayAloud((t.getAttribute('aria-label') || label.textContent || '').trim());
});

document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href]');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target || a.hasAttribute('download')) return;
  const url = new URL(a.href);
  if (url.origin !== location.origin || url.pathname.startsWith('/api/') || /\.\w+$/.test(url.pathname)) return;
  if (url.hash && url.pathname === location.pathname) { if (url.hash === '#main') { e.preventDefault(); main.focus(); } return; }
  e.preventDefault();
  go(url.pathname + url.search);
});
window.addEventListener('popstate', () => render());

/* ---------- Network and updates ---------- */
let update = null;
function drawBanner() {
  const b = $('banner');
  if (update) fill(b, h('span', null, 'A new version is ready.'), button('Update now', () => update.postMessage('update'), {}));
  else if (navigator.onLine === false) fill(b, icon('offline'), h('span', null, 'You are offline. Saved lessons and tools still work.'));
  else fill(b);
}
window.addEventListener('online', drawBanner);
window.addEventListener('offline', drawBanner);
if ('serviceWorker' in navigator) {
  let had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); had = true; });
  navigator.serviceWorker.register('/sw.js').then((reg) => {
    const ready = (w) => { if (w && navigator.serviceWorker.controller) { update = w; drawBanner(); } };
    ready(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed') ready(w); }); });
  }).catch(() => { /* needs HTTPS; the site still works online */ });
}

on('prefs', applyPrefs);
on('user', () => drawChrome(location.pathname));
on('signedout', () => { say('You were signed out. Please sign in again.'); if (/^\/(teach|admin|me|password)/.test(location.pathname)) go('/signin'); });
// Fresh lessons redraw the page only when nobody is in the middle of using it.
on('lessons', () => { if (document.activeElement?.closest?.('main') && !document.activeElement.matches('main,h1')) return; if (location.pathname === '/' || location.pathname === '/learn') render({ focus: false }); });

applyPrefs();
drawBanner();
render({ focus: false }).then(sync);
