import { icon } from './art.js';

// Builds elements from data. Text always goes in as text, never as HTML.
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'muted' || k === 'srcObject') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
export function add(el, kids) {
  for (const k of [kids].flat(9)) if (k != null && k !== false && k !== '') el.append(k);
  return el;
}
export const fill = (el, ...kids) => { el.replaceChildren(); return add(el, kids); };

export const button = (label, onclick, { ic, kind = '', ...rest } = {}) =>
  h('button', { type: 'button', class: `btn ${kind}`, onclick, ...rest }, ic && icon(ic), h('span', null, label));
export const link = (label, href, { ic, kind = '', ...rest } = {}) =>
  h('a', { href, class: kind && `btn ${kind}`, ...rest }, ic && icon(ic), kind ? h('span', null, label) : label);

let uid = 0;
export const newUid = () => `f${++uid}`;
export function field(label, control, { hint, error } = {}) {
  const id = control.id || (control.id = newUid());
  const kids = [h('label', { for: id }, label)];
  if (hint) { kids.push(h('p', { class: 'hint', id: id + 'h' }, hint)); control.setAttribute('aria-describedby', id + 'h'); }
  kids.push(control);
  return h('div', { class: 'field' }, kids);
}
export const select = (options, value, onchange, props = {}) =>
  h('select', { onchange: onchange && ((e) => onchange(e.target.value)), ...props },
    options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v, selected: String(v) === String(value) }, l); }));

// A row of choices where one is on. Native radios, so keys and screen readers work.
export function choices(legend, options, value, onchange, { className = '' } = {}) {
  const name = newUid();
  return h('fieldset', { class: `choices ${className}` }, h('legend', null, legend),
    h('div', { class: 'choice-row' }, options.map(([v, l]) => h('label', { class: 'choice' },
      h('input', { type: 'radio', name, checked: v === value, onchange: () => onchange(v) }), h('span', null, l)))));
}
export const toggle = (label, on, onchange, hint) => {
  const id = newUid();
  return h('div', { class: 'toggle' },
    h('input', { type: 'checkbox', id, checked: on, onchange: (e) => onchange(e.target.checked), 'aria-describedby': hint && id + 'h' }),
    h('label', { for: id }, label), hint && h('p', { class: 'hint', id: id + 'h' }, hint));
};

// Spoken by screen readers and shown on screen, so nobody misses it.
let hideTimer;
export function say(message, { bad = false } = {}) {
  const box = document.getElementById('toast');
  box.className = bad ? 'show bad' : 'show';
  box.textContent = '';
  requestAnimationFrame(() => { box.textContent = message; });
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => { box.className = ''; }, 4000 + message.length * 70);
}

export function dialog(title, body, { onclose, wide } = {}) {
  const id = newUid();
  const d = h('dialog', { 'aria-labelledby': id, class: wide ? 'wide' : '' },
    h('div', { class: 'dialog-head' }, h('h2', { id }, title), button('Close', () => close(), { ic: 'close', kind: 'quiet' })), body);
  const back = document.activeElement;
  let done = false;
  const close = () => { if (done) return; done = true; if (d.open) d.close(); d.remove(); onclose?.(); if (back?.isConnected) back.focus(); };
  d.addEventListener('close', close);
  document.body.append(d);
  d.showModal();
  return { el: d, close };
}
export const confirmBox = (title, message, yes) => new Promise((resolve) => {
  let answer = false;
  const box = dialog(title, h('div', { class: 'stack' }, h('p', null, message), h('div', { class: 'row' },
    button(yes, () => { answer = true; box.close(); }, { kind: 'danger' }), button('Go back', () => box.close(), {}))), { onclose: () => resolve(answer) });
});

export const minutes = (sec) => { const m = Math.round(sec / 60); if (m >= 120) return `${Math.floor(m / 60)} h ${m % 60} min`; return sec > 0 && m === 0 ? 'under 1 minute' : `${m} ${m === 1 ? 'minute' : 'minutes'}`; };
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const day = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
