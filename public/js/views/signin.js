import { h, fill, field, button, say, toggle } from '../lib/dom.js';
import { state, signIn, changePassword } from '../lib/store.js';

const START = { teacher: '/teach', admin: '/admin', learner: '/' };

function form(fields, label, submit) {
  const error = h('p', { class: 'error', role: 'alert' }), go = h('button', { class: 'btn primary big', type: 'submit' }, label);
  const inputs = fields.map((f) => f.input);
  return h('form', { class: 'form stack', novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); error.textContent = ''; go.disabled = true;
    try { await submit(...inputs.map((i) => i.value)); }
    catch (err) { error.textContent = err.message; go.disabled = false; inputs[inputs.length - 1].focus(); }
  } }, fields.map((f) => field(f.label, f.input, { hint: f.hint })),
  toggle('Show what I type', false, (v) => inputs.forEach((i) => { if (i.dataset.secret) i.type = v ? 'text' : 'password'; })), error, go);
}
const secret = (autocomplete) => h('input', { type: 'password', autocomplete, 'data-secret': '1', required: true });

export default async function ({ page, path, query, go }) {
  if (path === '/password') {
    if (!state.user) return go('/signin', { replace: true }), { title: 'Sign in' };
    const must = state.user.mustChange;
    fill(page, h('div', { class: 'stack' }, h('h1', null, must ? 'Choose your own password' : 'Change your password'),
      h('p', null, must ? 'The password you were given works once. Now choose one only you know.' : 'You will be signed out on other phones and computers.'),
      form([{ label: must ? 'Password you were given' : 'Old password', input: secret('current-password') },
        { label: 'New password', hint: 'At least 10 characters. Three or four words together is easy to remember.', input: secret('new-password') }], 'Save password',
      async (current, next) => { await changePassword(current, next); say('Your password is saved.'); go(START[state.user.role]); })));
    return { title: 'Password' };
  }
  if (state.user) return go(START[state.user.role], { replace: true }), { title: 'Sign in' };
  const next = query.get('next');
  fill(page, h('div', { class: 'stack' }, h('h1', null, 'Sign in'), h('p', null, 'Your teacher gives you a username and a PIN. You can also learn without signing in.'),
    form([{ label: 'Username', input: h('input', { type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true }) },
      { label: 'PIN or password', hint: 'A learner’s PIN has 6 numbers.', input: secret('current-password') }], 'Sign in', async (u, s) => {
      const user = await signIn(u, s);
      say(`Welcome, ${user.name}.`);
      const ok = next && new RegExp(`^/${user.role === 'teacher' ? 'teach' : 'admin'}(/|$)`).test(next);
      go(user.mustChange ? '/password' : ok ? next : START[user.role]);
    })));
  return { title: 'Sign in' };
}
