import { h, fill, field, button, say, choices } from '../lib/dom.js';
import { local, setPrefs, prefs } from '../lib/store.js';
import { sayAloud, stopSpeaking } from '../lib/speech.js';
import { sentences } from '../shared/check.js';

export default function (body) {
  let list = [], i = 0, voice = local.get('readerVoice', true);
  const box = h('textarea', { rows: 7, value: local.get('readerText', ''), oninput: () => local.set('readerText', box.value.slice(0, 20000)) });
  const edit = h('div', { class: 'stack' }), view = h('div', { class: 'stack', hidden: true });
  const line = h('p', { class: 'focus-line', tabindex: -1 }), prev = h('p', { class: 'dim' }), next = h('p', { class: 'dim' }), where = h('p', { class: 'muted' });
  const show = (n) => {
    i = n; line.textContent = list[i]; prev.textContent = list[i - 1] || ''; next.textContent = list[i + 1] || ''; where.textContent = `Sentence ${i + 1} of ${list.length}`;
    back.disabled = i === 0; fwd.lastChild.textContent = i === list.length - 1 ? 'Finish' : 'Next'; line.focus({ preventScroll: true });
    if (voice) sayAloud(list[i]);
  };
  const leave = () => { stopSpeaking(); view.hidden = true; edit.hidden = false; box.focus(); };
  const back = button('Back', () => show(i - 1), { ic: 'back' }), fwd = button('Next', () => { if (i < list.length - 1) return show(i + 1); say('You read it all.'); leave(); }, { ic: 'next', kind: 'primary big' });
  fill(edit, field('Words to read', box, { hint: 'Paste a story or a page from your lesson.' }), button('Start reading', () => { list = sentences(box.value); if (!list.length) { say('Type or paste some words first.'); return box.focus(); } edit.hidden = true; view.hidden = false; show(0); }, { kind: 'primary big', ic: 'play' }));
  fill(view, where, h('div', { class: 'stage stack' }, prev, line, next), h('div', { class: 'row between' }, back, button('Hear it', () => sayAloud(list[i]), { ic: 'ear' }), fwd),
    choices('Read each sentence aloud', [[true, 'Yes'], [false, 'No']], voice, (v) => { voice = v; local.set('readerVoice', v); if (!v) stopSpeaking(); }),
    choices('Space', [[false, 'Normal'], [true, 'More space']], prefs.spacing, (v) => setPrefs({ spacing: v })), button('Change the words', leave, { kind: 'quiet' }));
  fill(body, edit, view);
  return { leave: stopSpeaking };
}
