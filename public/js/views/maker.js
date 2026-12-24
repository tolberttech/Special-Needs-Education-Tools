import { h, fill, link, button, field, select, say, dialog, choices, confirmBox } from '../lib/dom.js';
import { art, icon, ART } from '../lib/art.js';
import { api, local, state, mediaUrl, refreshLessons } from '../lib/store.js';
import { recorder, filePicker, shrinkImage } from '../lib/record.js';
import { canListen, listen } from '../lib/speech.js';
import { checkLesson, SUBJECTS, GRADES, COLORS, LANGUAGES } from '../shared/check.js';
import { lessonBlocks } from './lesson.js';

const NAMES = { text: 'Words', heading: 'Title', image: 'Picture', word: 'Word card', question: 'Question', audio: 'Recording', video: 'Video' };
const EMPTY = { text: { text: '' }, heading: { text: '' }, image: { alt: '' }, word: { word: '', meaning: '' }, question: { q: '', options: ['', ''], answer: 0, hint: '' }, audio: { transcript: '' }, video: { transcript: '' } };

export default async function ({ page, params, go }) {
  const id = params[0], isNew = id === 'new', key = `draft:${state.user.id}:${id}`;
  const draft = local.get(key);
  let saved = null;
  if (!isNew) { try { saved = (await api('GET', `/teach/lessons/${id}`)).lesson; } catch (e) { if (!draft || e.status) throw e; } }
  const lesson = draft || saved || { title: '', summary: '', subject: 'Reading', grade: 'Grades 1–3', language: 'en', color: 'indigo', art: 'book', share: 'school', blocks: [{ t: 'text', text: '' }] };
  let session = null, alive = true, checkTimer;

  // Every change is kept on the phone, so a dead battery or lost network loses nothing.
  const status = h('p', { class: 'muted', role: 'status' }, draft ? 'We kept your unsaved changes on this phone.' : '');
  const changed = () => { status.textContent = local.set(key, lesson) ? 'Changes kept on this phone. Not sent yet.' : 'This phone is full. Save now to keep your changes.'; clearTimeout(checkTimer); checkTimer = setTimeout(drawChecks, 400); };
  const input = (obj, k, props = {}) => h(props.rows ? 'textarea' : 'input', { ...(props.rows ? {} : { type: 'text' }), value: obj[k] || '', ...props, oninput: (e) => { obj[k] = e.target.value; changed(); } });

  const upload = async (kind, file) => {
    say('Sending…');
    try {
      const { id: m } = await api('POST', `/media/${kind}`, kind === 'image' ? await shrinkImage(file) : file, { raw: true, timeout: 15 * 60e3 });
      say('Added.'); return m;
    } catch (e) { say(e.status === undefined ? 'That picture could not be opened.' : e.message, { bad: true }); return null; }
  };
  const pickArt = (onPick) => { const d = dialog('Choose a picture', h('div', { class: 'pick-art' }, Object.entries(ART).map(([k, [name]]) => h('button', { type: 'button', onclick: () => { d.close(); onPick(k); } }, art(k), name))), { wide: true }); };
  const mediaTools = (kind, obj, k, redraw) => {
    const got = async (f) => { const m = await upload(kind, f); if (m) { obj[k] = m; changed(); redraw(); } };
    return [obj[k] && h(kind, { controls: true, preload: 'none', playsinline: true, class: 'thumb', src: mediaUrl(obj[k]), 'aria-label': kind === 'audio' ? 'Your recording' : 'Your video' }),
      h('div', { class: 'row' }, recorder(kind, got), filePicker(kind === 'audio' ? 'Choose a sound file' : 'Choose a video', kind === 'audio' ? 'audio/*' : 'video/mp4,video/webm', got), obj[k] && button('Remove', () => { delete obj[k]; changed(); redraw(); }, { kind: 'quiet' }))];
  };
  const dictate = (obj, k, area) => canListen && button('Speak to write', (e) => {
    const b = e.currentTarget;
    if (session) return session.stop();
    const before = area.value ? area.value.trim() + ' ' : '';
    session = listen({ onText: (f, i) => { area.value = before + f + i; obj[k] = area.value.trim(); changed(); }, onState: (s, msg) => {
      if (s === 'on') { b.lastChild.textContent = 'Stop'; b.setAttribute('aria-pressed', 'true'); } else { session?.stop(); session = null; b.lastChild.textContent = 'Speak to write'; b.setAttribute('aria-pressed', 'false'); if (msg) say(msg, { bad: true }); }
    } });
  }, { ic: 'mic', kind: 'quiet' });

  const editor = (b, redraw) => {
    switch (b.t) {
      case 'heading': return field('Title for the next part', input(b, 'text', { maxlength: 120 }));
      case 'text': { const a = input(b, 'text', { rows: 4, maxlength: 4000 }); return [field('Words', a, { hint: 'Short sentences help everyone.' }), dictate(b, 'text', a)]; }
      case 'image': return [(b.art || b.media) && h('div', { class: 'thumb' }, b.art ? h('figure', null, art(b.art)) : h('img', { class: 'thumb', src: mediaUrl(b.media), alt: '' })),
        h('div', { class: 'row' }, button('Choose a drawing', () => pickArt((k) => { b.art = k; delete b.media; changed(); redraw(); }), {}), filePicker('Use a photo', 'image/*', async (f) => { const m = await upload('image', f); if (m) { b.media = m; delete b.art; changed(); redraw(); } })),
        field('Describe the picture', input(b, 'alt', { rows: 2, maxlength: 400 }), { hint: 'Say what matters in it. A blind learner will hear these words.' })];
      case 'word': return [h('div', { class: 'two' }, field('Word', input(b, 'word', { maxlength: 60 })), field('Easy meaning', input(b, 'meaning', { maxlength: 300 }))),
        h('div', { class: 'row' }, button(b.art ? 'Change drawing' : 'Add a drawing', () => pickArt((k) => { b.art = k; changed(); redraw(); }), { kind: 'quiet' }), b.art && button('Remove drawing', () => { delete b.art; changed(); redraw(); }, { kind: 'quiet' }))];
      case 'question': {
        const name = `q${Math.random()}`;
        return [field('Question', input(b, 'q', { maxlength: 400 })), h('fieldset', null, h('legend', null, 'Answers. Mark the right one.'), b.options.map((o, i) => h('div', { class: 'option-row' },
          h('input', { type: 'radio', name, checked: b.answer === i, 'aria-label': `Answer ${i + 1} is right`, onchange: () => { b.answer = i; changed(); } }),
          h('input', { type: 'text', value: o, maxlength: 200, 'aria-label': `Answer ${i + 1}`, oninput: (e) => { b.options[i] = e.target.value; changed(); } }),
          b.options.length > 2 ? button('Remove', () => { b.options.splice(i, 1); if (b.answer === i) b.answer = -1; else if (b.answer > i) b.answer--; changed(); redraw(); }, { kind: 'quiet', 'aria-label': `Remove answer ${i + 1}` }) : h('span')))),
        b.options.length < 6 && button('Add an answer', () => { b.options.push(''); changed(); redraw(); }, { ic: 'plus', kind: 'quiet' }), field('Hint', input(b, 'hint', { maxlength: 300 }), { hint: 'Shown when a learner is stuck. Help them think; do not give the answer.' })];
      }
      default: return [mediaTools(b.t, b, 'media', redraw), field(b.t === 'audio' ? 'Words of the recording' : 'What the video says or signs', input(b, 'transcript', { rows: 4, maxlength: 6000 }), { hint: 'So learners who cannot hear or see it get the same lesson.' })];
    }
  };

  const parts = h('div');
  const drawParts = (focus) => {
    session?.stop();
    const move = (i, d) => () => { const [b] = lesson.blocks.splice(i, 1); lesson.blocks.splice(i + d, 0, b); changed(); drawParts(i + d); say(`Moved to part ${i + d + 1}.`); };
    fill(parts, lesson.blocks.map((b, i) => {
      const body = h('div', { class: 'stack' }), draw = () => fill(body, editor(b, draw)); draw();
      return h('section', { class: 'part', 'data-part': i, tabindex: -1, 'aria-label': `Part ${i + 1}, ${NAMES[b.t]}` }, h('div', { class: 'part-head' }, h('h3', null, `Part ${i + 1}: ${NAMES[b.t]}`), h('div', { class: 'row' },
        i > 0 && button('Up', move(i, -1), { ic: 'up', kind: 'quiet', 'aria-label': `Move part ${i + 1} up` }), i < lesson.blocks.length - 1 && button('Down', move(i, 1), { ic: 'down', kind: 'quiet', 'aria-label': `Move part ${i + 1} down` }),
        button('Remove', () => { const [gone] = lesson.blocks.splice(i, 1); changed(); drawParts(Math.max(0, i - 1)); say(`Part ${i + 1} removed.`); undo(gone, i); }, { ic: 'trash', kind: 'quiet', 'aria-label': `Remove part ${i + 1}` }))), body);
    }));
    if (typeof focus === 'number') parts.querySelector(`[data-part="${focus}"]`)?.focus();
    drawChecks();
  };
  const undoBox = h('div');
  const undo = (b, i) => fill(undoBox, h('p', { class: 'panel row between' }, 'A part was removed.', button('Put it back', () => { lesson.blocks.splice(Math.min(i, lesson.blocks.length), 0, b); fill(undoBox); changed(); drawParts(i); }, {})));

  const checks = h('div', { class: 'stack' });
  const drawChecks = () => {
    if (!alive) return;
    const { must, better } = checkLesson(lesson);
    const row = (c, cls) => h('li', { class: cls }, icon(cls === 'must' ? 'warn' : 'edit'), c.block == null ? h('span', null, c.text) : h('button', { type: 'button', onclick: () => { const p = parts.querySelector(`[data-part="${c.block}"]`); p.scrollIntoView({ block: 'center' }); p.focus(); } }, c.text));
    fill(checks, h('h2', null, 'Can everyone use it?'), !must.length && !better.length ? h('p', { class: 'row' }, icon('check'), 'Yes. This lesson is ready for every learner.') : null,
      must.length > 0 && [h('h3', null, 'Fix before you publish'), h('ul', { class: 'checks' }, must.map((c) => row(c, 'must')))], better.length > 0 && [h('h3', null, 'Ideas to make it better'), h('ul', { class: 'checks' }, better.map((c) => row(c, 'better')))]);
    parts.querySelectorAll('.part').forEach((p, i) => p.classList.toggle('flag', must.some((c) => c.block === i) && saved?.tried === true));
  };

  const audioBox = h('div', { class: 'stack' }), drawAudio = () => fill(audioBox, mediaTools('audio', lesson, 'audio', () => { drawAudio(); drawChecks(); })); drawAudio();
  const coverBox = h('div', { class: 'row' }), drawCover = () => fill(coverBox, h('div', { class: `cover c-${lesson.color} thumb` }, art(lesson.art)), button('Change drawing', () => pickArt((k) => { lesson.art = k; changed(); drawCover(); }), {})); drawCover();

  const send = async (state_, btn) => {
    const { must } = checkLesson(lesson);
    if (state_ === 'published' && must.length) { saved = { ...saved, tried: true }; drawChecks(); say(`${must.length === 1 ? 'One thing needs' : `${must.length} things need`} fixing before you publish.`, { bad: true }); return checks.scrollIntoView({ block: 'center' }); }
    btn.disabled = true;
    try {
      const r = await api(isNew ? 'POST' : 'PUT', isNew ? '/teach/lessons' : `/teach/lessons/${id}`, { ...lesson, status: state_ }, { timeout: 60000 });
      local.del(key); clearTimeout(checkTimer); refreshLessons();
      say(state_ === 'published' ? (lesson.share === 'public' && !r.lesson.approved ? 'Published for your school. An administrator will check it before all of Liberia sees it.' : 'Published. Learners can see it now.') : 'Draft saved.');
      if (state_ === 'published') go('/teach/lessons'); else if (isNew) go(`/teach/edit/${r.lesson.id}`, { replace: true }); else { saved = r.lesson; status.textContent = 'Saved.'; btn.disabled = false; }
    } catch (e) { say(e.message, { bad: true }); btn.disabled = false; }
  };

  drawParts();
  fill(page, h('div', { class: 'stack' }, h('p', null, link('Back to my lessons', '/teach/lessons')), h('h1', null, isNew ? 'Make a lesson' : 'Change a lesson'), status,
    h('div', { class: 'maker' }, h('div', { class: 'stack' },
      h('section', { class: 'stack' }, field('Lesson title', input(lesson, 'title', { maxlength: 120 })), field('What will the learner do?', input(lesson, 'summary', { maxlength: 240 }), { hint: 'One short sentence.' }),
        h('div', { class: 'two' }, field('Subject', select(SUBJECTS, lesson.subject, (v) => { lesson.subject = v; changed(); })), field('Grade', select(GRADES, lesson.grade, (v) => { lesson.grade = v; changed(); })), field('Language', select(Object.entries(LANGUAGES), lesson.language, (v) => { lesson.language = v; changed(); }))),
        coverBox, choices('Cloth color', COLORS.map((c) => [c, c[0].toUpperCase() + c.slice(1)]), lesson.color, (v) => { lesson.color = v; changed(); drawCover(); })),
      h('section', null, h('h2', null, 'Lesson parts'), parts, undoBox,
        h('div', { class: 'part' }, h('h3', null, 'Add a part'), h('div', { class: 'row' }, Object.entries(NAMES).map(([t, n]) => button(n, () => { lesson.blocks.push({ t, ...structuredClone(EMPTY[t]) }); changed(); drawParts(lesson.blocks.length - 1); }, { ic: 'plus' }))))),
      h('section', { class: 'stack' }, h('h2', null, 'Your voice'), h('p', null, 'Read the whole lesson aloud and record it. Learners can listen without a reading voice, in any language.'), audioBox),
      choices('Who can see it', [['school', 'My school'], ['public', 'All of Liberia, after a check']], lesson.share || 'school', (v) => { lesson.share = v; changed(); }),
      h('div', { class: 'row' }, button('Publish', (e) => send('published', e.currentTarget), { kind: 'primary big' }), saved?.status !== 'published' && button('Save as draft', (e) => send('draft', e.currentTarget), {}),
        button('Preview', () => dialog('Preview', h('div', { class: 'lesson-page' }, h('h1', null, lesson.title || 'No title yet'), lessonBlocks(lesson)), { wide: true }), { ic: 'eye' }),
        draft && saved && button('Undo my changes', async () => { if (await confirmBox('Undo your changes?', 'The lesson goes back to the last saved version.', 'Undo changes')) { local.del(key); clearTimeout(checkTimer); go(location.pathname, { replace: true }); } }, { kind: 'quiet' }))),
    h('aside', { class: 'panel', 'aria-label': 'Accessibility check' }, checks))));
  return { title: 'Lesson maker', leave: () => { alive = false; session?.stop(); } };
}
