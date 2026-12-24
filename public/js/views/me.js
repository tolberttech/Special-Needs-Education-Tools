import { h, fill, link, button, plural, day, say } from '../lib/dom.js';
import { icon } from '../lib/art.js';
import { state, finished, getLessons, signOut, waitingCount } from '../lib/store.js';
import { settingsForm } from './settings.js';

export default async function ({ page, go }) {
  const u = state.user, done = finished(), lessons = new Map((await getLessons()).map((l) => [l.id, l]));
  const rows = Object.entries(done).map(([id, d]) => ({ ...d, l: lessons.get(id) })).filter((r) => r.l).sort((a, b) => a.first - b.first);
  const waiting = await waitingCount();
  const progress = u?.role !== 'teacher' && u?.role !== 'admin' && h('section', { class: 'stack' }, h('h2', null, 'My cloth'),
    h('p', null, rows.length ? `You have woven ${plural(rows.length, 'stripe')}. Each stripe is a lesson you finished.` : 'Your cloth is ready to weave. Finish a lesson to add the first stripe.'),
    h('div', { class: 'my-cloth', 'aria-hidden': 'true' }, rows.map((r) => h('i', { class: `c-${r.l.color}` }))),
    rows.length ? h('div', { class: 'table' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Lesson'), h('th', null, 'Best score'), h('th', null, 'Last time'))),
      h('tbody', null, [...rows].reverse().map((r) => h('tr', null, h('td', null, h('a', { href: `/lesson/${r.l.id}` }, r.l.title)), h('td', null, r.best >= 0 ? `${r.best}%` : 'No questions'), h('td', null, day(r.at)))))))
      : link('Choose a lesson', '/learn', { kind: 'primary' }));
  fill(page, h('div', { class: 'stack-lg' },
    h('section', { class: 'stack' }, h('h1', null, u ? u.name : 'My learning'), u && h('p', { class: 'muted' }, [u.school, u.grade, `Username: ${u.username}`].filter(Boolean).join('. ')),
      waiting > 0 && h('p', { class: 'row' }, icon('offline'), 'Some of your progress is on this phone only. It will be sent when there is internet.')),
    progress,
    h('section', { class: 'stack' }, h('h2', null, 'What helps me learn'), h('p', { class: 'muted' }, u ? 'These settings follow you to any phone where you sign in.' : 'These settings are saved on this phone.'), settingsForm()),
    u && h('section', { class: 'stack' }, h('h2', null, 'This phone'), h('p', null, 'If other people use this phone, sign out when you finish.'), h('div', { class: 'row' },
      button('Sign out', async () => { await signOut(); say('You are signed out.'); go('/'); }, { kind: 'danger' }), u.role !== 'learner' && link('Change password', '/password', { kind: ' ' })))));
  return { title: 'Me' };
}
