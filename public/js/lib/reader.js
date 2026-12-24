import { button, fill, say, choices } from './dom.js';
import { icon } from './art.js';
import { speak, stopSpeaking, canSpeak, NO_VOICE } from './speech.js';
import { prefs, setPrefs, track } from './store.js';
import { sentences } from '../shared/check.js';

// Reads parts of the page aloud and shows the place. One player for the whole app.
let current = null;
const bar = () => document.getElementById('player');

const clear = () => {
  if (!current) return;
  const { el, original } = current.shown || {};
  if (el) { el.classList.remove('reading'); if (original != null && el.isConnected) el.textContent = original; }
  current.shown = null;
};
export function stopReading() { stopSpeaking(); clear(); current = null; const b = bar(); if (b) b.hidden = true; }

const textOf = (el) => el.dataset.read || (el.getAttribute('aria-label') ?? el.textContent).trim();

export async function readAloud(els, { from = 0, onEnd, source } = {}) {
  if (!(await canSpeak())) return say(NO_VOICE, { bad: true });
  stopReading();
  const items = els.flatMap((el) => { const t = textOf(el); return el.classList.contains('s') || el.dataset.read ? [{ el, t }] : sentences(t).map((s) => ({ el, t: s })); }).filter((x) => /[\p{L}\p{N}]/u.test(x.t));
  if (!items.length) return;
  current = { items, i: Math.min(from, items.length - 1), onEnd, paused: false };
  if (source !== 'button') track('tool', 'listen');
  draw(); go(current.i);
}
function go(i) {
  const me = current;
  me.i = Math.max(0, Math.min(i, me.items.length - 1)); me.paused = false; draw();
  speak(me.items.map((x) => x.t), {
    from: me.i,
    onSentence(n) {
      if (current !== me) return;
      clear(); me.i = n;
      const { el } = me.items[n];
      if (!el.isConnected) return stopReading();
      const plain = el.childNodes.length === 1 && el.firstChild.nodeType === 3 && el.textContent.trim() === me.items[n].t;
      me.shown = { el, original: plain ? el.textContent : null };
      el.classList.add('reading');
      el.scrollIntoView({ block: 'center', behavior: prefs.calm ? 'auto' : 'smooth' });
    },
    onWord(n, at, len) {
      const s = me.shown;
      if (current !== me || s?.original == null || !len) return;
      const m = document.createElement('mark'), t = me.items[n].t;
      m.textContent = t.slice(at, at + len);
      s.el.replaceChildren(t.slice(0, at), m, t.slice(at + len));
    },
    onEnd(ok) { if (current !== me) return; const f = me.onEnd; stopReading(); if (ok) f?.(); else say('The reading voice stopped. Try again.', { bad: true }); },
  });
}
function draw() {
  const b = bar(), me = current, had = b.contains(document.activeElement) && document.activeElement.dataset.k;
  const mk = (label, k, ic, fn) => button(label, fn, { ic, 'data-k': k });
  fill(b, mk('Back', 'b', 'back', () => go(me.i - 1)),
    me.paused ? mk('Play', 'p', 'play', () => go(me.i)) : mk('Pause', 'p', 'pause', () => { stopSpeaking(); me.paused = true; draw(); }),
    mk('Next', 'n', 'next', () => go(me.i + 1)),
    mk({ 0.6: 'Very slow', 0.8: 'Slow', 1: 'Normal speed', 1.25: 'Fast', 1.5: 'Very fast' }[prefs.rate], 'r', 'clock', () => {
      const r = [0.6, 0.8, 1, 1.25, 1.5]; setPrefs({ rate: r[(r.indexOf(prefs.rate) + 1) % r.length] }); me.paused ? draw() : go(me.i);
    }),
    mk('Stop', 's', 'close', stopReading));
  b.setAttribute('role', 'group'); b.setAttribute('aria-label', 'Reading aloud'); b.hidden = false;
  if (had) b.querySelector(`[data-k=${had}]`)?.focus();
}
export const pageParts = (root) => [...root.querySelectorAll('h1,h2,h3,p,li,legend,label,button,a.btn,.s,b,dt,dd,td,th')].filter((el, _, all) =>
  el.offsetParent && !el.closest('[aria-hidden=true],.no-read') && !all.some((o) => o !== el && o.contains(el) && !o.querySelector('.s')) && !(el.querySelector('.s')));
export { icon, choices };
