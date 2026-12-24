import { h, fill, field, button, say } from '../lib/dom.js';
import { local } from '../lib/store.js';
import { readAloud, stopReading } from '../lib/reader.js';
import { sentences } from '../shared/check.js';

export default function (body) {
  const box = h('textarea', { rows: 7, value: local.get('listenText', ''), oninput: () => { local.set('listenText', box.value.slice(0, 20000)); if (view.childNodes.length) fill(view); } });
  const view = h('div', { class: 'block text stack' });
  const read = () => {
    const parts = sentences(box.value);
    if (!parts.length) { say('Type or paste some words first.'); return box.focus(); }
    const spans = parts.map((s) => h('span', { class: 's' }, s));
    fill(view, h('p', null, spans.flatMap((s) => [s, ' '])));
    spans.forEach((s, i) => s.addEventListener('click', () => readAloud(spans, { from: i, source: 'button' })));
    readAloud(spans, { source: 'button' });
  };
  fill(body, field('Words to read', box, { hint: 'To paste, hold your finger here and choose Paste.' }),
    h('div', { class: 'row' }, button('Read to me', read, { ic: 'play', kind: 'primary big' }), button('Clear', () => { stopReading(); box.value = ''; local.del('listenText'); fill(view); box.focus(); }, {})), view);
}
