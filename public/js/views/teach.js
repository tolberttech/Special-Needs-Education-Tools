import { h, fill, link, button, field, say, dialog, confirmBox, plural, minutes, day, choices, toggle } from '../lib/dom.js';
import { icon } from '../lib/art.js';
import { api, mediaUrl, local, state } from '../lib/store.js';
import { recorder, filePicker } from '../lib/record.js';
import { TOOLS } from './tools.js';

export const tabs = (path) => h('nav', { class: 'tabs', 'aria-label': 'Teacher pages' }, [['Learners and reports', '/teach'], ['My lessons', '/teach/lessons'], ['Sign videos', '/teach/signs']].map(([l, p]) => h('a', { href: p, 'aria-current': path === p && 'page' }, l)));
const fail = (e) => say(e.message, { bad: true });
const pct = (r) => (r.total ? `${Math.round((100 * r.correct) / r.total)}%` : 'None yet');

// One color, one measure, with the number always written beside the bar.
export function bars(rows) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return h('ul', { class: 'bars' }, rows.map((r) => { const i = h('i'); i.style.width = `${(100 * r.value) / max}%`; return h('li', null, h('span', null, r.label), h('span', { class: 'track', 'aria-hidden': 'true' }, i), h('b', null, r.text ?? String(r.value))); }));
}

// Shows new sign-in details once. They are never stored in readable form.
export function slips(title, people, secretName = 'PIN') {
  const d = dialog(title, h('div', { class: 'stack' }, h('p', null, `Write these down or print them now. For safety, the ${secretName} will not be shown again.`),
    h('div', { class: 'slips' }, people.map((p) => h('div', { class: 'slip' }, h('p', null, p.name), h('p', null, 'Username: ', h('b', null, p.username)), h('p', null, `${secretName}: `, h('b', null, p.pin || p.password))))),
    h('div', { class: 'row no-print' }, button('Print', () => window.print(), { ic: 'print', kind: 'primary' }))), { wide: true, onclose: () => document.body.classList.remove('print-dialog') });
  document.body.classList.add('print-dialog');
  return d;
}

export default async function (ctx) {
  const { path, params } = ctx;
  if (path === '/teach/lessons') return lessonsPage(ctx);
  if (path === '/teach/signs') return signsPage(ctx);
  if (params[0] === 'learner') return learnerPage(ctx);
  if (params[0] === 'class') return classPage(ctx);
  const { classes } = await api('GET', '/classes');
  if (classes.length === 1) return classPage({ ...ctx, params: ['class', classes[0].id] });
  fill(ctx.page, h('div', { class: 'stack' }, h('h1', null, 'My classes'), tabs('/teach'),
    classes.length ? h('ul', { class: 'tool-list' }, classes.map((c) => h('li', null, h('a', { href: `/teach/class/${c.id}` }, icon('teach'), h('b', null, c.name), h('small', null, plural(c.learners, 'learner'))))))
      : h('p', null, 'Make your first class, then add your learners.'), newClass(ctx)));
  return { title: 'My classes' };
}
function newClass({ go }) {
  const name = h('input', { type: 'text', maxlength: 60, required: true });
  return h('form', { class: 'form stack panel', onsubmit: async (e) => { e.preventDefault(); try { const { id } = await api('POST', '/classes', { name: name.value }); go(`/teach/class/${id}`); } catch (err) { fail(err); } } },
    h('h2', null, 'New class'), field('Class name', name, { hint: 'For example: Morning class, or Grade 3 A.' }), h('button', { class: 'btn primary', type: 'submit' }, 'Make class'));
}

async function classPage(ctx) {
  const { page, params, go } = ctx, id = params[1], box = h('div', { class: 'stack-lg' });
  let days = 30;
  const addLearners = () => {
    const names = h('textarea', { rows: 6 }), grade = h('input', { type: 'text', maxlength: 30 });
    const d = dialog('Add learners', h('form', { class: 'stack', onsubmit: async (e) => {
      e.preventDefault(); const go = e.submitter; if (go) go.disabled = true;
      try { const { learners } = await api('POST', `/classes/${id}/learners`, { names: names.value.split('\n').map((s) => s.trim()).filter(Boolean), grade: grade.value }, { timeout: 60000 }); d.close(); await draw(); slips('New learners', learners); }
      catch (err) { fail(err); if (go) go.disabled = false; }
    } }, field('Names', names, { hint: 'One name on each line. A first name is enough.' }), field('Grade (you can leave this empty)', grade), h('p', { class: 'hint' }, 'Do not write about a learner’s disability or health here. The app never needs it.'), h('button', { class: 'btn primary', type: 'submit' }, 'Add learners')));
  };
  const draw = async () => {
    const r = await api('GET', `/classes/${id}/report?days=${days}`), L = r.learners, active = L.filter((l) => l.seconds || l.lessons).length;
    const sum = (k) => L.reduce((n, l) => n + l[k], 0);
    fill(box, h('div', { class: 'stack' }, h('div', { class: 'row between' }, h('h1', null, r.class.name), button('Add learners', addLearners, { ic: 'plus', kind: 'primary' })), tabs('/teach')),
      !L.length ? h('div', { class: 'empty' }, h('h2', null, 'No learners yet'), h('p', null, 'Add your learners. Each one gets a username and a 6-number PIN.'), button('Add learners', addLearners, { kind: 'primary' }),
        button('Remove this class', async () => { if (await confirmBox('Remove this class?', 'The class has no learners, so nothing else is lost.', 'Remove class')) try { await api('DELETE', `/classes/${id}`); go('/teach'); } catch (e) { fail(e); } }, { kind: 'quiet' })) : [
        choices('Show the last', [[7, '7 days'], [30, '30 days'], [90, '90 days']], days, (v) => { days = v; draw().then(() => box.querySelector('.choices input:checked')?.focus()).catch(fail); }),
        h('dl', { class: 'stats' }, [['Learners active', `${active} of ${L.length}`], ['Lessons finished', L.reduce((n, l) => n + l.lessons, 0)], ['Learning time', minutes(sum('seconds'))], ['Right on first try', pct({ correct: sum('correct'), total: sum('total') })]].map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, String(v))))),
        h('section', { class: 'stack' }, h('div', { class: 'row between' }, h('h2', null, 'Learners'), h('a', { class: 'btn quiet', href: `/api/classes/${id}/report-csv?days=${days}`, download: true }, icon('save'), h('span', null, 'Download as a spreadsheet'))),
          h('div', { class: 'table', tabindex: 0, role: 'region', 'aria-label': 'Learners' }, h('table', null, h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Name'), h('th', { scope: 'col', class: 'n' }, 'Lessons'), h('th', { scope: 'col', class: 'n' }, 'Time'), h('th', { scope: 'col', class: 'n' }, 'Right first try'), h('th', { scope: 'col' }, 'Last active'))),
            h('tbody', null, L.map((l) => h('tr', null, h('th', { scope: 'row' }, h('a', { href: `/teach/learner/${l.id}` }, l.name)), h('td', { class: 'n' }, String(l.lessons)), h('td', { class: 'n' }, l.seconds ? minutes(l.seconds) : 'None'), h('td', { class: 'n' }, pct(l)), h('td', null, l.last_at ? day(l.last_at) : 'Not yet'))))))),
        h('section', { class: 'stack' }, h('h2', null, 'Learning time each week'), h('div', { class: 'panel' }, bars(r.weeks.map((w, i) => ({ label: i === r.weeks.length - 1 ? 'This week' : `From ${day(w.start).replace(/ \d{4}$/, '')}`, value: w.seconds, text: w.seconds ? minutes(w.seconds) : 'None' }))))),
        h('section', { class: 'stack' }, h('h2', null, 'Tools learners used'), r.tools.length ? h('div', { class: 'panel' }, bars(r.tools.map((t) => ({ label: TOOLS[t.tool]?.[0] || t.tool, value: t.uses, text: plural(t.uses, 'time') })))) : h('p', { class: 'muted' }, 'No tools used in this time.')),
        r.lessons.length > 0 && h('section', { class: 'stack' }, h('h2', null, 'Lessons finished'), h('p', { class: 'muted' }, 'A low score often means the lesson needs to be clearer, not that learners did badly.'), h('div', { class: 'table', tabindex: 0, role: 'region', 'aria-label': 'Lessons finished' }, h('table', null, h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Lesson'), h('th', { scope: 'col', class: 'n' }, 'Learners'), h('th', { scope: 'col', class: 'n' }, 'Right first try'))),
          h('tbody', null, r.lessons.map((l) => h('tr', null, h('td', null, l.title), h('td', { class: 'n' }, String(l.learners)), h('td', { class: 'n' }, pct(l)))))))),
      ],
      h('details', null, h('summary', null, 'Other classes'), h('div', { class: 'stack' }, h('ul', null, (await api('GET', '/classes')).classes.map((c) => h('li', null, link(`${c.name} (${plural(c.learners, 'learner')})`, `/teach/class/${c.id}`)))), newClass(ctx))));
  };
  await draw();
  fill(page, box);
  return { title: 'My class' };
}

async function learnerPage({ page, params, go }) {
  const { learner: l, lessons, tools } = await api('GET', `/learners/${params[1]}`);
  fill(page, h('div', { class: 'stack-lg' }, h('div', { class: 'stack' }, link('Back to the class', `/teach/class/${l.classId}`), h('h1', null, l.name), h('p', { class: 'muted' }, [l.grade, `Username: ${l.username}`].filter(Boolean).join('. '))),
    h('section', { class: 'stack' }, h('h2', null, 'Finished lessons'), lessons.length ? h('div', { class: 'table', tabindex: 0, role: 'region', 'aria-label': 'Finished lessons' }, h('table', null, h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Lesson'), h('th', { scope: 'col', class: 'n' }, 'Times'), h('th', { scope: 'col', class: 'n' }, 'Best score'), h('th', { scope: 'col', class: 'n' }, 'Time'), h('th', { scope: 'col' }, 'Last time'))),
      h('tbody', null, lessons.map((x) => h('tr', null, h('td', null, x.title), h('td', { class: 'n' }, String(x.times)), h('td', { class: 'n' }, x.best == null ? 'No questions' : `${x.best}%`), h('td', { class: 'n' }, minutes(x.seconds)), h('td', null, day(x.last_at))))))) : h('p', null, 'No finished lessons yet.')),
    h('section', { class: 'stack' }, h('h2', null, 'Tools that help'), tools.length ? h('div', { class: 'panel' }, bars(tools.map((t) => ({ label: TOOLS[t.tool]?.[0] || t.tool, value: t.uses, text: plural(t.uses, 'time') })))) : h('p', null, 'No tools used yet.')),
    h('section', { class: 'stack' }, h('h2', null, 'Account'), h('div', { class: 'row' }, button('Give a new PIN', async () => { try { slips('New PIN', (await api('POST', `/learners/${l.id}/pin`)).learners); } catch (e) { fail(e); } }, {}),
      button('Delete learner', async () => { if (await confirmBox(`Delete ${l.name}?`, 'This removes the account and all of its progress. It cannot be undone.', 'Delete learner')) try { await api('DELETE', `/learners/${l.id}`); say('The learner was deleted.'); go(`/teach/class/${l.classId}`); } catch (e) { fail(e); } }, { kind: 'danger' })))));
  return { title: l.name };
}

const shareNote = (x) => (x.status === 'draft' ? 'Draft' : x.share === 'public' ? (x.approved ? 'Shared with all of Liberia' : 'My school sees it. Waiting for approval to share with everyone') : 'Shared with my school');
async function lessonsPage({ page, redraw }) {
  const { lessons } = await api('GET', '/teach/lessons'), prefix = `draft:${state.user.id}:new`, waiting = local.get(prefix);
  fill(page, h('div', { class: 'stack' }, h('div', { class: 'row between' }, h('h1', null, 'My lessons'), link('Make a lesson', '/teach/edit/new', { ic: 'plus', kind: 'primary' })), tabs('/teach/lessons'),
    waiting && h('p', { class: 'panel row between' }, `You have a lesson on this phone that is not saved yet: ${waiting.title || 'no title'}.`, link('Continue it', '/teach/edit/new', { kind: ' ' })),
    lessons.length ? h('div', { class: 'table', tabindex: 0, role: 'region', 'aria-label': 'My lessons' }, h('table', null, h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Lesson'), h('th', { scope: 'col' }, 'Who can see it'), h('th', { scope: 'col' }, 'Changed'), h('th', { scope: 'col' }, h('span', { class: 'sr' }, 'Actions')))),
      h('tbody', null, lessons.map((l) => h('tr', null, h('td', null, h('a', { href: `/teach/edit/${l.id}` }, l.title || 'Lesson with no title')), h('td', null, shareNote(l)), h('td', null, day(l.updatedAt)),
        h('td', null, button('Delete', async () => { if (await confirmBox('Delete this lesson?', `“${l.title || 'Lesson with no title'}” and its recordings will be removed for everyone.`, 'Delete lesson')) try { await api('DELETE', `/teach/lessons/${l.id}`); local.del(`draft:${state.user.id}:${l.id}`); redraw(); } catch (e) { fail(e); } }, { ic: 'trash', kind: 'quiet', 'aria-label': `Delete ${l.title}` })))))))
      : h('div', { class: 'empty' }, h('h2', null, 'Your lessons will be here'), h('p', null, 'The lesson maker checks as you write, so every learner can use what you make.'), link('Make a lesson', '/teach/edit/new', { kind: 'primary' }))));
  return { title: 'My lessons' };
}

async function signsPage({ page, redraw }) {
  const { signs } = await api('GET', '/signs'), word = h('input', { type: 'text', maxlength: 60 }), how = h('textarea', { rows: 3, maxlength: 400 }), preview = h('div');
  let blob = null, share = false;
  const got = (b) => { blob = b; fill(preview, h('video', { controls: true, class: 'thumb', src: URL.createObjectURL(b), playsinline: true, 'aria-label': 'Your sign video' })); };
  const save = h('button', { class: 'btn primary big', type: 'submit' }, 'Save sign');
  fill(page, h('div', { class: 'stack-lg' }, h('div', { class: 'stack' }, h('h1', null, 'Sign videos'), tabs('/teach/signs'), h('p', null, 'Record a Deaf teacher or a skilled signer. Learners see the video when the word is in a lesson.')),
    h('form', { class: 'panel stack', onsubmit: async (e) => {
      e.preventDefault();
      if (!word.value.trim() || !how.value.trim() || !blob) return say('Add the word, how to make the sign, and a video.', { bad: true });
      save.disabled = true; say('Sending the video…');
      try { const { id } = await api('POST', '/media/video', blob, { raw: true, timeout: 15 * 60e3 }); await api('POST', '/signs', { word: word.value, how: how.value, media: id, share: share ? 'public' : 'school' }); say('The sign is saved.'); redraw(); }
      catch (err) { fail(err); save.disabled = false; }
    } }, h('h2', null, 'Add a sign'), field('Word', word), field('How to make the sign', how, { hint: 'Describe the hand shape and movement in words. Deafblind learners and family need this.' }), preview,
    h('div', { class: 'row' }, recorder('video', got), filePicker('Choose a video', 'video/mp4,video/webm', got)), h('p', { class: 'hint' }, 'Keep it under 1 minute. Stand in good light with a plain wall behind you.'),
    toggle('Share with all schools in Liberia', false, (v) => { share = v; }, 'An administrator checks it first. Only film people who agree. For a child, ask the parent.'), save),
    h('section', { class: 'stack' }, h('h2', null, 'Signs your learners can see'), signs.length ? h('ul', { class: 'tool-list' }, signs.map((s) => h('li', { class: 'panel stack' }, h('h3', null, s.word), h('video', { class: 'thumb', controls: true, preload: 'none', playsinline: true, src: mediaUrl(s.media), 'aria-label': `Sign for ${s.word}` }), h('p', null, s.how),
      s.mine ? h('div', { class: 'row between' }, h('span', { class: 'muted' }, shareNote(s)), button('Delete', async () => { if (await confirmBox(`Delete the sign for “${s.word}”?`, 'The video will be removed for everyone.', 'Delete sign')) try { await api('DELETE', `/signs/${s.id}`); redraw(); } catch (e) { fail(e); } }, { kind: 'quiet', ic: 'trash' })) : null))) : h('p', { class: 'muted' }, 'No sign videos yet.'))));
  return { title: 'Sign videos' };
}
