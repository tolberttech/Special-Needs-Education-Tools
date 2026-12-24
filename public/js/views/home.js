import { h, link, fill, say } from '../lib/dom.js';
import { icon } from '../lib/art.js';
import { state, prefs, setPrefs, getLessons, finished } from '../lib/store.js';
import { lessonCard } from './parts.js';

// People choose what helps them. We never ask for, or store, a disability.
const WAYS = [
  { ic: 'ear', name: 'I like to listen', text: 'Hear lessons and the names of buttons.', on: { speakButtons: true }, off: { speakButtons: false } },
  { ic: 'text', name: 'I like big, clear letters', text: 'Very large print with strong colors.', on: { size: 1.5, theme: 'contrast' }, off: { size: 1, theme: 'light' } },
  { ic: 'hand', name: 'I like to see signs', text: 'Finger spelling, sign videos and written words.', on: { signs: true }, off: { signs: false } },
  { ic: 'learn', name: 'I like small steps', text: 'One part at a time, with more space and soft colors.', on: { steps: true, spacing: true, theme: 'soft' }, off: { steps: false, spacing: false, theme: 'light' } },
];
const isOn = (w) => Object.entries(w.on).every(([k, v]) => prefs[k] === v || (k === 'theme' && w.on.steps && prefs.theme !== 'light') || (k === 'size' && prefs.size >= 1.5));

export default async function ({ page }) {
  const lessons = await getLessons(), done = finished();
  const next = lessons.filter((l) => !done[l.id]).sort((a, b) => !!b.schoolOnly - !!a.schoolOnly).slice(0, 3);
  const ways = h('div', { class: 'ways' });
  const draw = () => fill(ways, WAYS.map((w, i) => h('button', { type: 'button', class: 'way', 'aria-pressed': String(isOn(w)), 'data-i': i, onclick: () => {
    const on = !isOn(w), change = { ...(on ? w.on : w.off) };
    // Two choices can both want a color. Strong colors win, because they are about seeing at all.
    if (on && w.on.steps && prefs.theme !== 'light') delete change.theme;
    if (!on && change.theme && isOn(WAYS[w.on.steps ? 1 : 3])) delete change.theme;
    setPrefs(change); draw(); ways.querySelector(`[data-i="${i}"]`).focus();
    say(on ? `On: ${w.name.replace('I like', 'you like')}.` : 'Turned off.');
  } }, icon(w.ic), h('b', null, w.name), h('small', null, w.text), h('span', { class: 'tick' }, icon('check')))));
  draw();

  fill(page, h('div', { class: 'stack-lg' },
    h('section', null, h('h1', null, state.user ? `Hello, ${state.user.name}. How do you like to learn?` : 'How do you like to learn?'),
      h('p', { class: 'lead' }, 'Choose one or more. The whole app changes for you.'), ways),
    h('section', { class: 'stack' }, h('div', { class: 'row between' }, h('h2', null, next.length ? 'Lessons for you' : 'You finished every lesson'), link('See all lessons', '/learn', { ic: 'learn', kind: 'quiet' })),
      lessons.length ? h('ul', { class: 'lessons' }, (next.length ? next : lessons.slice(0, 3)).map((l) => lessonCard(l, { done })))
        : h('div', { class: 'empty' }, h('p', null, 'Lessons will appear here after you connect to the internet once.'))),
    h('section', { class: 'stack' }, h('h2', null, 'Tools for any book, any class'), h('p', null, 'Make print bigger with the camera, turn speech into words, spell with your hands, or read in braille.'),
      link('Open the tools', '/tools', { ic: 'tools', kind: 'primary' }))));
  return { title: 'Start' };
}
