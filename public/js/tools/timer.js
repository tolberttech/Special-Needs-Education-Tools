import { h, fill, button, choices, say } from '../lib/dom.js';

export default function (body) {
  let mins = 10, left = mins * 60, end = 0, iv = null, lock = null;
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), base = document.createElementNS(NS, 'circle'), pie = document.createElementNS(NS, 'path');
  svg.setAttribute('viewBox', '0 0 200 200'); svg.setAttribute('aria-hidden', 'true');
  for (const [k, v] of Object.entries({ cx: 100, cy: 100, r: 94, class: 'base' })) base.setAttribute(k, v);
  pie.setAttribute('class', 'left'); svg.append(base, pie);
  const label = h('p', { class: 'sum' }), stage = h('div', { class: 'stage timer' }, svg, label);
  const draw = () => {
    const f = Math.min(0.9999, left / (mins * 60)), a = f * 2 * Math.PI;
    pie.setAttribute('d', left > 0 ? `M100 100V8A92 92 0 ${f > 0.5 ? 1 : 0} 1 ${100 + 92 * Math.sin(a)} ${100 - 92 * Math.cos(a)}z` : '');
    const m = Math.ceil(left / 60);
    label.textContent = left <= 0 ? 'Time is finished' : left < 60 ? 'Less than 1 minute left' : `${m} ${m === 1 ? 'minute' : 'minutes'} left`;
    stage.classList.toggle('done', left <= 0);
  };
  const stop = () => { clearInterval(iv); iv = null; lock?.release?.().catch(() => {}); lock = null; go.lastChild.textContent = left > 0 && left < mins * 60 ? 'Go on' : 'Start'; };
  const tick = () => { left = Math.max(0, (end - Date.now()) / 1000); draw(); if (left <= 0) { stop(); navigator.vibrate?.([300, 150, 300]); say('Time is finished. Well done. Take a short break.'); } };
  const go = button('Start', () => {
    if (iv) return stop();
    if (left <= 0) left = mins * 60;
    end = Date.now() + left * 1000; iv = setInterval(tick, 500); go.lastChild.textContent = 'Pause'; say('The timer started.');
    navigator.wakeLock?.request('screen').then((l) => { if (iv) lock = l; else l.release(); }).catch(() => {});
  }, { kind: 'primary big' });
  draw();
  fill(body, choices('How long?', [5, 10, 15, 20, 30].map((m) => [m, `${m} minutes`]), mins, (v) => { mins = v; left = v * 60; stop(); draw(); }), stage, h('div', { class: 'row' }, go, button('Start over', () => { left = mins * 60; stop(); draw(); }, {})));
  return { leave: stop };
}
