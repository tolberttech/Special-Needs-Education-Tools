import { h, fill, field, button, say } from '../lib/dom.js';
import { local } from '../lib/store.js';
import { sayAloud } from '../lib/speech.js';
import { BRAILLE, cell, toBraille } from './braille-code.js';

export default function (body) {
  const out = h('div', { class: 'stage braille', role: 'img' }), note = h('p', { class: 'hint', role: 'status' });
  const box = h('textarea', { rows: 3, value: local.get('brailleText', 'My name is Hawa.'), oninput: () => draw() });
  let code = '';
  const draw = () => { const r = toBraille(box.value); local.set('brailleText', box.value); code = r.out; out.textContent = r.out.replace(/\u2800/g, ' '); out.setAttribute('aria-label', `Braille for: ${box.value}`); note.textContent = r.unknown ? 'Some signs have no braille here yet and were left as a space.' : ''; };
  draw();

  // Practice: press the dots for a letter. Dots 1 2 3 run down the left side, 4 5 6 down the right.
  const letters = Object.keys(BRAILLE);
  let target, pressed;
  const ask = h('p', { class: 'sum', role: 'status' }), pad = h('div', { class: 'cell', role: 'group', 'aria-label': 'Braille dots' });
  const drawPad = () => { const f = document.activeElement?.dataset?.dot; fill(pad, [1, 4, 2, 5, 3, 6].map((d) => h('button', { type: 'button', class: 'dot', 'data-dot': d, 'aria-pressed': String(pressed.has(d)), 'aria-label': `Dot ${d}`, onclick: () => { pressed.has(d) ? pressed.delete(d) : pressed.add(d); drawPad(); } }, String(d)))); if (f) pad.querySelector(`[data-dot="${f}"]`)?.focus(); };
  const next = () => { target = letters[Math.floor(Math.random() * letters.length)]; pressed = new Set(); ask.textContent = `Make the letter ${target.toUpperCase()}`; drawPad(); };
  const tell = (t) => { say(t); sayAloud(t); };
  const names = () => { const d = [...BRAILLE[target]]; return `${d.length === 1 ? 'dot' : 'dots'} ${d.join(', ')}`; };
  next();
  fill(body, h('div', { class: 'no-print' }, field('Your words', box)), out, note, h('div', { class: 'row no-print' }, button('Print', () => window.print(), { ic: 'print' }), button('Copy braille', async () => { try { await navigator.clipboard.writeText(code); say('Copied.'); } catch { say('It could not be copied.', { bad: true }); } }, { ic: 'copy' })),
    h('p', { class: 'hint no-print' }, 'This is letter-for-letter braille (Grade 1). Printed dots are flat, for sighted teachers and family. Raised dots need an embosser or a slate and stylus.'),
    h('section', { class: 'stack no-print' }, h('h2', null, 'Practice'), ask, pad, h('div', { class: 'row' }, button('Check', () => {
      const got = [...pressed].sort().join('');
      if (got === BRAILLE[target]) { tell(`Yes. ${target.toUpperCase()} is ${names()}.`); next(); } else tell(got ? 'Not yet. Try again.' : 'Press the dots first.');
    }, { kind: 'primary' }), button('Show me', () => tell(`${target.toUpperCase()} is ${names()}.`), {}), button('Another letter', next, { kind: 'quiet' }))),
    h('section', { class: 'stack' }, h('h2', null, 'The alphabet'), h('ul', { class: 'letters' }, letters.map((l) => h('li', null, h('div', { class: 'braille', 'aria-hidden': 'true' }, cell(BRAILLE[l])), h('b', null, l.toUpperCase()), h('span', { class: 'sr' }, ` dots ${[...BRAILLE[l]].join(' ')}`))))));
}
