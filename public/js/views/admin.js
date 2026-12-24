import { h, fill, button, field, select, say, dialog, plural } from '../lib/dom.js';
import { api, mediaUrl } from '../lib/store.js';
import { COUNTIES } from '../shared/check.js';
import { bars, slips } from './teach.js';
import { TOOLS } from './tools.js';
import { lessonBlocks } from './lesson.js';

export default async function ({ page, redraw }) {
  const d = await api('GET', '/admin/overview?days=30');
  const act = async (fn, msg) => { try { const r = await fn(); if (msg) say(msg); await redraw(); return r; } catch (e) { say(e.message, { bad: true }); } };
  const total = (k) => d.schools.reduce((n, s) => n + s[k], 0);
  const review = (what, x, name, body) => h('li', { class: 'panel stack' }, h('h3', null, name), h('p', { class: 'muted' }, x.school), body, h('div', { class: 'row' },
    button('Share with all of Liberia', () => act(() => api('POST', `/admin/review/${what}/${x.id}`, { approve: true }), 'Shared.'), { kind: 'primary', ic: 'check' }), button('Keep in the school only', () => act(() => api('POST', `/admin/review/${what}/${x.id}`, { approve: false }), 'Kept in the school.'), {})));

  const sName = h('input', { type: 'text', maxlength: 100 }), sCounty = select([['', 'Choose a county'], ...COUNTIES], '');
  const tName = h('input', { type: 'text', maxlength: 60 }), tSchool = select([['', 'Choose a school'], ...d.schools.map((s) => [s.id, s.name])], '');
  const pending = d.pendingLessons.length + d.pendingSigns.length;

  fill(page, h('div', { class: 'stack-lg' }, h('div', { class: 'stack' }, h('h1', null, 'Manage'), h('p', { class: 'muted' }, 'You see totals for each school. Learners’ names and results stay with their teachers.')),
    h('dl', { class: 'stats' }, [['Schools', d.schools.length], ['Teachers', total('teachers')], ['Learners', total('learners')], ['Active in 30 days', total('active')], ['Lessons finished in 30 days', total('done')]].map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, String(v))))),
    pending > 0 && h('section', { class: 'stack' }, h('h2', null, `${plural(pending, 'item')} to check`), h('p', null, 'Look for clear words, correct facts, and permission from anyone who can be seen.'), h('ul', { class: 'tool-list' },
      d.pendingLessons.map((l) => review('lesson', l, l.title, [h('p', null, l.summary), button('Read the lesson', () => dialog(l.title, h('div', { class: 'stack' }, l.audio && h('audio', { controls: true, src: mediaUrl(l.audio), 'aria-label': 'Audio lesson' }), lessonBlocks(l)), { wide: true }), { ic: 'eye' })])),
      d.pendingSigns.map((s) => review('sign', s, `Sign: ${s.word}`, [h('video', { class: 'thumb', controls: true, preload: 'none', playsinline: true, src: mediaUrl(s.media), 'aria-label': `Sign for ${s.word}` }), h('p', null, s.how)])))),
    h('section', { class: 'stack' }, h('h2', null, 'Schools'), d.schools.length ? h('div', { class: 'table', tabindex: 0, role: 'region', 'aria-label': 'Schools' }, h('table', null, h('thead', null, h('tr', null, ['School', 'County'].map((t) => h('th', { scope: 'col' }, t)), ['Teachers', 'Learners', 'Active', 'Finished', 'Own lessons'].map((t) => h('th', { scope: 'col', class: 'n' }, t)))),
      h('tbody', null, d.schools.map((s) => h('tr', null, h('th', { scope: 'row' }, s.name), h('td', null, s.county), [s.teachers, s.learners, s.active, s.done, s.lessons].map((n) => h('td', { class: 'n' }, String(n)))))))) : h('p', null, 'Add the first school below.')),
    h('section', { class: 'stack' }, h('h2', null, 'Tools learners used in 30 days'), d.tools.length ? h('div', { class: 'panel' }, bars(d.tools.map((t) => ({ label: TOOLS[t.tool]?.[0] || t.tool, value: t.uses, text: plural(t.uses, 'time') })))) : h('p', { class: 'muted' }, 'No tools used yet.')),
    h('div', { class: 'two' },
      h('form', { class: 'panel stack', onsubmit: (e) => { e.preventDefault(); act(() => api('POST', '/admin/schools', { name: sName.value, county: sCounty.value }), 'School added.'); } }, h('h2', null, 'Add a school'), field('School name', sName), field('County', sCounty), h('button', { class: 'btn primary', type: 'submit' }, 'Add school')),
      h('form', { class: 'panel stack', onsubmit: async (e) => { e.preventDefault(); const t = await act(() => api('POST', '/admin/teachers', { name: tName.value, schoolId: tSchool.value || 0 })); if (t) slips('New teacher', [t], 'Password'); } }, h('h2', null, 'Add a teacher'), field('Teacher’s name', tName), field('School', tSchool), h('button', { class: 'btn primary', type: 'submit' }, 'Add teacher'))),
    d.teachers.length > 0 && h('section', { class: 'stack' }, h('h2', null, 'Teachers'), h('div', { class: 'table', tabindex: 0, role: 'region', 'aria-label': 'Teachers' }, h('table', null, h('thead', null, h('tr', null, ['Name', 'Username', 'School', 'Account'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', null, d.teachers.map((t) => h('tr', null, h('th', { scope: 'row' }, t.name), h('td', null, t.username), h('td', null, d.schools.find((s) => s.id === t.schoolId)?.name), h('td', null, h('div', { class: 'row' },
        button('New password', async () => { const r = await act(() => api('POST', `/admin/teachers/${t.id}/password`)); if (r) slips('New password', [r], 'Password'); }, { 'aria-label': `New password for ${t.name}` }),
        button(t.active ? 'Turn off' : 'Turn on', () => act(() => api('POST', `/admin/teachers/${t.id}/active`, { active: !t.active }), t.active ? 'Account turned off.' : 'Account turned on.'), { kind: t.active ? 'danger' : '', 'aria-label': `${t.active ? 'Turn off' : 'Turn on'} ${t.name}` })))))))))));
  return { title: 'Manage' };
}
