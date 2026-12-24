import { h, fill, field, button } from '../lib/dom.js';
import { local } from '../lib/store.js';

export default function (body) {
  let size = local.get('bigSize', 72);
  const out = h('div', { class: 'stage big-text', 'aria-label': 'Large print', role: 'region', tabindex: 0 });
  const box = h('textarea', { rows: 3, value: local.get('bigText', 'Every child can learn.'), oninput: () => draw() });
  const label = h('span', { role: 'status' });
  const draw = () => { local.set('bigText', box.value); local.set('bigSize', size); out.textContent = box.value; out.style.setProperty('--big', `${size}px`); label.textContent = `Size ${size}`; };
  const step = (d) => () => { size = Math.min(220, Math.max(32, size + d)); draw(); };
  draw();
  fill(body, h('div', { class: 'no-print' }, field('Your words', box)),
    h('div', { class: 'row no-print' }, button('Smaller', step(-16), {}), button('Bigger', step(16), { kind: 'primary' }), label, button('Print', () => window.print(), { ic: 'print' })), out);
}
