import { h, fill, field, select, toggle, button, say, plural } from '../lib/dom.js';
import { getLessons, finished, saveLesson, canSave, lessonFiles } from '../lib/store.js';
import { SUBJECTS } from '../shared/check.js';
import { lessonCard } from './parts.js';

const keep = { q: '', subject: '', audio: false }; // Stays while moving between a lesson and the list.

export default async function ({ page }) {
  const lessons = await getLessons(), done = finished();
  const list = h('ul', { class: 'lessons' }), count = h('p', { role: 'status', class: 'muted' });
  const draw = () => {
    const q = keep.q.trim().toLowerCase();
    const show = lessons.filter((l) => (!keep.subject || l.subject === keep.subject) && (!keep.audio || l.audio || l.blocks.some((b) => b.t === 'audio'))
      && (!q || `${l.title} ${l.summary} ${l.subject}`.toLowerCase().includes(q)));
    show.sort((a, b) => !!done[a.id] - !!done[b.id]);
    count.textContent = show.length ? plural(show.length, 'lesson') : lessons.length ? 'No lesson matches. Try another word or subject.' : 'Connect to the internet once to get the lessons. After that they stay on this phone.';
    fill(list, show.map((l) => lessonCard(l, { done, level: 'h2' })));
  };
  const saveAll = canSave && lessons.some((l) => lessonFiles(l).length) && button('Save all audio lessons to this phone', async () => {
    const withAudio = lessons.filter((l) => l.audio);
    saveAll.disabled = true;
    let ok = 0;
    for (const l of withAudio) { say(`Saving ${ok + 1} of ${withAudio.length}…`); try { await saveLesson({ ...l, blocks: [] }); ok++; } catch { break; } }
    say(ok === withAudio.length ? 'All audio lessons are saved. You can listen without internet.' : `Saved ${ok} of ${withAudio.length}. Try again when the internet is better.`, { bad: ok < withAudio.length });
    saveAll.disabled = false;
  }, { ic: 'save' });
  draw();
  fill(page, h('div', { class: 'stack' }, h('h1', null, 'Lessons'),
    h('div', { class: 'two' },
      field('Find a lesson', h('input', { type: 'search', value: keep.q, oninput: (e) => { keep.q = e.target.value; draw(); } })),
      field('Subject', select([['', 'All subjects'], ...SUBJECTS], keep.subject, (v) => { keep.subject = v; draw(); }))),
    h('div', { class: 'row between' }, toggle('Audio lessons only', keep.audio, (v) => { keep.audio = v; draw(); }), saveAll),
    count, list));
  return { title: 'Lessons' };
}
