import { h, fill, button, link, say, dialog } from '../lib/dom.js';
import { art, icon } from '../lib/art.js';
import { prefs, on, getLesson, track, mediaUrl, isSaved, saveLesson, unsaveLesson, lessonFiles, canSave, getSigns } from '../lib/store.js';
import { sentences, hasReadingVoice, LANGUAGES } from '../shared/check.js';
import { readAloud, stopReading, pageParts } from '../lib/reader.js';
import { sayAloud } from '../lib/speech.js';
import { cover } from './parts.js';
import { spell } from '../tools/letters.js';

const lazyMedia = (label, make) => {
  if (!prefs.saveData) return make();
  const box = h('div', null, button(label, () => box.replaceWith(make()), { ic: 'save' }));
  return box;
};
const player = (kind, src, label) => h(kind, { controls: true, preload: 'none', playsinline: kind === 'video', src: mediaUrl(src), 'aria-label': label,
  onerror: () => say('This file could not open. Connect to the internet, or save the lesson first.', { bad: true }) });

// Shows a lesson. The lesson maker uses the same function for its preview.
export function lessonBlocks(lesson, { onAnswer = () => {}, signs = [] } = {}) {
  const voice = hasReadingVoice(lesson.language), lang = lesson.language === 'lir' ? 'en' : lesson.language;
  const text = (t) => t.split('\n').filter((p) => p.trim()).map((p) => h('p', { lang }, sentences(p).flatMap((s) => [h('span', { class: 's' }, s), ' '])));
  return lesson.blocks.map((b, i) => {
    switch (b.t) {
      case 'heading': return h('div', { class: 'block' }, h('h2', { lang }, b.text));
      case 'text': return h('div', { class: 'block text stack' }, text(b.text));
      case 'image': {
        const say = `Picture: ${b.alt}`;
        return h('figure', { class: 'block' }, b.art ? art(b.art, b.alt) : lazyMedia('Show the picture', () => h('img', { src: mediaUrl(b.media), alt: b.alt, loading: 'lazy' })),
          h('figcaption', { 'aria-hidden': 'true' }, b.alt), h('span', { class: 'sr', 'aria-hidden': 'true', 'data-read': say }));
      }
      case 'audio': case 'video': return h('div', { class: 'block stack' }, lazyMedia(b.t === 'audio' ? 'Load the recording' : 'Load the video', () => player(b.t, b.media, b.t === 'audio' ? 'Recording' : 'Video')),
        h('details', { open: prefs.signs || b.t === 'audio' }, h('summary', null, b.t === 'audio' ? 'Read the words' : 'Read what the video says'), h('div', { class: 'stack' }, text(b.transcript))));
      case 'word': {
        const sign = signs.find((s) => s.word.toLowerCase() === b.word.trim().toLowerCase());
        return h('div', { class: 'block stack' }, h('div', { class: 'word-card' }, b.art && art(b.art),
          h('div', null, h('b', { lang }, b.word), h('p', { lang }, b.meaning), h('div', { class: 'row no-read' }, voice && button('Hear it', () => sayAloud(`${b.word}. ${b.meaning}`), { ic: 'ear' }),
            sign && button('See the sign', () => dialog(b.word, h('div', { class: 'stack block' }, player('video', sign.media, `Sign for ${b.word}`), h('p', null, sign.how))), { ic: 'hand' })))),
        prefs.signs && h('div', { class: 'no-read' }, spell(b.word)));
      }
      case 'question': return question(b, i, onAnswer, lang);
    }
  });
}

function question(b, i, onAnswer, lang) {
  let tries = 0;
  const feedback = h('p', { class: 'feedback', role: 'status' }), hint = b.hint && button('Give me a hint', () => { feedback.textContent = b.hint; }, { kind: 'quiet' });
  const answers = h('div', { class: 'answers' }, b.options.map((o, n) => h('button', { type: 'button', class: 'answer', onclick: (e) => {
    const el = e.currentTarget;
    if (answers.dataset.done || el.classList.contains('tried')) return;
    tries++;
    if (n === b.answer) {
      answers.dataset.done = '1'; el.classList.add('right'); el.append(h('span', { class: 'row' }, icon('check'), 'Right'));
      hint?.remove();
      feedback.textContent = tries === 1 ? 'Yes, that is right.' : 'Yes, you found it.';
      onAnswer(i, tries === 1);
    } else {
      el.classList.add('tried'); el.append(h('span', null, 'Tried'));
      onAnswer(i, false);
      feedback.textContent = `Not this one. ${b.hint || 'Look again and try another answer.'}`;
    }
    if (prefs.speakButtons) sayAloud(feedback.textContent);
  } }, h('span', { lang }, o))));
  return h('fieldset', { class: 'block question' }, h('legend', { lang }, b.q), answers, feedback, hint);
}

export default async function ({ page, params, go }) {
  const lesson = await getLesson(params[0]);
  if (!lesson) {
    fill(page, h('div', { class: 'stack' }, h('h1', null, 'This lesson is not on this phone'), h('p', null, 'Connect to the internet and try again, or choose another lesson.'), link('See all lessons', '/learn', { kind: 'primary' })));
    return { title: 'Lesson' };
  }
  track('open', lesson.id);
  const signs = lesson.blocks.some((b) => b.t === 'word') ? await getSigns() : [];

  // Counts only the time the lesson is really on the screen.
  let seconds = 0, since = Date.now();
  const tick = () => { if (since) seconds += (Date.now() - since) / 1000; since = document.hidden ? 0 : Date.now(); };
  document.addEventListener('visibilitychange', tick);

  const answered = new Map(), total = lesson.blocks.filter((b) => b.t === 'question').length;
  const blocks = lessonBlocks(lesson, { signs, onAnswer: (i, ok) => { if (!answered.has(i)) answered.set(i, ok); } });
  const voice = hasReadingVoice(lesson.language);
  const area = h('div', null);
  let step = 0, steps = prefs.steps;

  const readable = () => pageParts(area).filter((el) => el.offsetParent || el.dataset.read);
  const parts = () => [...area.querySelectorAll('[data-read]')].concat(readable()).filter((e, i, a) => a.indexOf(e) === i && !e.matches('.feedback:empty,summary'))
    .sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1));
  const read = (from = 0) => readAloud(parts(), { from });
  area.addEventListener('click', (e) => { // Tap a sentence to hear from there.
    if (voice && e.target.classList?.contains('s') && !String(getSelection())) read(parts().indexOf(e.target));
  });

  const finish = () => {
    stopReading(); tick();
    const correct = [...answered.values()].filter(Boolean).length;
    track('done', lesson.id, { correct, total, seconds: Math.round(seconds) });
    const box = h('section', { class: 'finish block' }, h('h2', { tabindex: -1 }, 'You finished this lesson'),
      total > 0 && h('p', null, `You answered ${correct} of ${total} on the first try.`), h('p', null, 'A new stripe is woven into your cloth.'),
      h('div', { class: 'row finish-row' }, link('See my cloth', '/me', { kind: 'primary' }), link('Another lesson', '/learn', { kind: ' ' }), button('Do it again', () => go(location.pathname), {})));
    fill(area, box); box.querySelector('h2').focus({ preventScroll: true });
    box.scrollIntoView({ block: 'center' });
  };
  const draw = (focus) => {
    if (!steps) return fill(area, blocks, h('div', { class: 'block' }, button('I finished this lesson', finish, { ic: 'check', kind: 'primary big' })));
    const last = step === blocks.length - 1, bar = h('i'); bar.style.width = `${(100 * (step + 1)) / blocks.length}%`;
    const where = h('p', { tabindex: -1, class: 'muted no-read' }, `Part ${step + 1} of ${blocks.length}`);
    fill(area, h('div', { class: 'step-bar', 'aria-hidden': 'true' }, bar), where, blocks[step], h('div', { class: 'block row between no-read' },
      step > 0 ? button('Back', () => { step--; stopReading(); draw(true); }, { ic: 'back' }) : h('span'),
      last ? button('I finished', finish, { ic: 'check', kind: 'primary big' }) : button('Next', () => { step++; stopReading(); draw(true); }, { ic: 'next', kind: 'primary big' })));
    if (focus) { where.focus({ preventScroll: true }); area.scrollIntoView({ block: 'start' }); }
  };
  draw();
  let alive = true;
  on('prefs', () => { if (alive && prefs.steps !== steps && !area.querySelector('.finish')) { steps = prefs.steps; step = 0; draw(); } });

  const files = lessonFiles(lesson), saveBox = h('span');
  const drawSave = async () => {
    if (!canSave || !files.length) return;
    const saved = await isSaved(lesson);
    fill(saveBox, saved ? button('Saved. Remove from phone', async () => { await unsaveLesson(lesson); drawSave(); say('Removed from this phone.'); }, { ic: 'check', kind: 'quiet' })
      : button('Save to this phone', async (e) => {
        e.currentTarget.disabled = true; say('Saving…');
        try { await saveLesson(lesson); say('Saved. It works without internet now.'); } catch { say('It could not be saved. Try again when the internet is better.', { bad: true }); }
        drawSave();
      }, { ic: 'save', kind: 'quiet' }));
  };
  drawSave();

  fill(page, h('article', { class: 'lesson-page' }, cover(lesson), h('div', { class: 'stack' },
    h('h1', { lang: lesson.language === 'lir' ? 'en' : lesson.language }, lesson.title), h('p', { class: 'lead' }, lesson.summary),
    h('p', { class: 'muted' }, [lesson.subject, lesson.grade, LANGUAGES[lesson.language]].join(', ')),
    h('div', { class: 'row no-print' }, voice && button('Read to me', () => read(), { ic: 'play', kind: 'primary' }), button('Print', () => window.print(), { ic: 'print', kind: 'quiet' }), saveBox),
    lesson.audio && h('section', { class: 'panel stack no-print' }, h('h2', null, 'Audio lesson'), player('audio', lesson.audio, `Audio lesson: ${lesson.title}`)),
    !voice && !lesson.audio && h('p', { class: 'hint' }, `Phones cannot read ${LANGUAGES[lesson.language]} aloud yet. Ask someone to read this lesson with you.`)), area));
  return { title: lesson.title, leave: () => { alive = false; document.removeEventListener('visibilitychange', tick); } };
}
