import { h, fill, field, link } from '../lib/dom.js';
import { state, getSigns, mediaUrl } from '../lib/store.js';
import { LETTERS, handShape, spell } from './letters.js';

export default async function (body) {
  const out = h('div', { class: 'stack' }), signs = await getSigns();
  const video = (s) => h('div', { class: 'block stack' }, h('video', { controls: true, preload: 'none', playsinline: true, src: mediaUrl(s.media), 'aria-label': `Sign for ${s.word}` }), h('p', null, s.how));
  const box = h('input', { type: 'text', maxlength: 24, autocomplete: 'off', value: 'Liberia', oninput: () => draw() });
  const draw = () => {
    const w = box.value.trim(), hit = signs.filter((s) => s.word.toLowerCase() === w.toLowerCase());
    fill(out, hit.map(video), w ? spell(w) : h('p', { class: 'muted' }, 'Type a word to see it spelled.'));
  };
  draw();
  fill(body, field('Spell a word', box), out,
    h('p', { class: 'hint' }, 'You see the hand as if someone is signing to you, with their right hand. The drawings are a simple guide. Learn with a Deaf signer when you can.'),
    h('section', { class: 'stack' }, h('h2', null, 'Sign videos'), signs.length ? h('ul', { class: 'tool-list' }, signs.map((s) => h('li', null, h('details', { class: 'panel' }, h('summary', null, h('b', null, s.word)), video(s)))))
      : h('div', { class: 'empty' }, h('p', null, 'No sign videos yet. Teachers can record signs with a phone, so learners see signs from their own community.'), state.user?.role === 'teacher' && link('Add a sign', '/teach/signs', { kind: 'primary' }))),
    h('section', { class: 'stack' }, h('h2', null, 'The finger alphabet'), h('ul', { class: 'alphabet' }, Object.keys(LETTERS).map((l) => h('li', { class: 'panel' }, handShape(l), h('div', null, h('b', null, l), h('p', null, LETTERS[l].how)))))));
}
