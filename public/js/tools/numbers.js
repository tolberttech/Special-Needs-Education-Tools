import { h, fill, button, choices } from '../lib/dom.js';
import { sayAloud } from '../lib/speech.js';

const dots = (n, cls = '') => Array.from({ length: n }, (_, i) => h('i', { class: typeof cls === 'function' ? cls(i) : cls }));
const row = (...kids) => h('div', { class: 'counters' }, kids);
const OPS = {
  '+': { name: 'Add', word: 'plus', max: [10, 10], draw: (a, b) => row(dots(a), dots(b, 'b')), ans: (a, b) => a + b, text: (a, b, c) => `${a} and ${b} more make ${c}.` },
  '−': { name: 'Take away', word: 'take away', max: [20, 20], draw: (a, b) => row(dots(a, (i) => (i >= a - b ? 'gone' : ''))), ans: (a, b) => a - b, text: (a, b, c) => `Start with ${a}. Take ${b} away. ${c} ${c === 1 ? 'is' : 'are'} left.` },
  '×': { name: 'Groups of', word: 'times', max: [10, 10], draw: (a, b) => h('div', { class: 'groups' }, Array.from({ length: a }, () => h('div', { class: 'group' }, row(dots(b))))), ans: (a, b) => a * b, text: (a, b, c) => `${a} ${a === 1 ? 'group' : 'groups'} of ${b} make ${c}.` },
  '÷': { name: 'Share', word: 'divided by', max: [40, 10], draw: (a, b) => h('div', null, h('div', { class: 'groups' }, Array.from({ length: b }, () => h('div', { class: 'group' }, row(dots(Math.floor(a / b)))))), a % b > 0 && h('div', null, h('p', null, 'Left over:'), row(dots(a % b, 'b')))), ans: (a, b) => Math.floor(a / b), text: (a, b, c) => `Share ${a} between ${b}. Each gets ${c}.${a % b ? ` ${a % b} left over.` : ''}` },
};
export default function (body) {
  let op = '+', a = 5, b = 3;
  const stage = h('div', { class: 'stage', 'aria-hidden': 'true' }), sum = h('p', { class: 'sum', 'aria-hidden': 'true' }), words = h('p', { class: 'lead', role: 'status' }), inputs = h('div', { class: 'two' });
  const draw = () => { const o = OPS[op], c = o.ans(a, b); fill(stage, o.draw(a, b)); sum.textContent = `${a} ${op} ${b} = ${c}${op === '÷' && a % b ? ` and ${a % b} left` : ''}`; words.textContent = o.text(a, b, c); };
  const counter = (label, get, set, min, max) => {
    const out = h('b', { class: 'sum' }, String(get()));
    const step = (d) => () => { set(Math.max(min(), Math.min(max(), get() + d))); fix(); };
    return h('div', { role: 'group', 'aria-label': label }, h('p', null, label), h('div', { class: 'row' }, button('Less', step(-1), {}), out, button('More', step(1), { kind: 'primary' })));
  };
  const fix = () => {
    const [ma, mb] = OPS[op].max; a = Math.min(a, ma); b = Math.min(b, mb); if (op === '−') b = Math.min(b, a); if (op === '÷' || op === '×') b = Math.max(1, b);
    const f = document.activeElement, all = [...inputs.querySelectorAll('button')], at = all.indexOf(f);
    fill(inputs, counter('First number', () => a, (v) => { a = v; }, () => (op === '×' ? 1 : 0), () => ma), counter('Second number', () => b, (v) => { b = v; }, () => (op === '×' || op === '÷' ? 1 : 0), () => (op === '−' ? a : mb)));
    if (at >= 0) inputs.querySelectorAll('button')[at].focus();
    draw();
  };
  fix();
  fill(body, choices('What to do', Object.entries(OPS).map(([k, o]) => [k, `${k}  ${o.name}`]), op, (v) => { op = v; fix(); }), inputs, sum, stage, words,
    button('Hear it', () => sayAloud(`${a} ${OPS[op].word} ${b}. ${words.textContent}`), { ic: 'ear' }));
}
