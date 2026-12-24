import { h, fill, button, say, choices } from '../lib/dom.js';
import { art } from '../lib/art.js';
import { local } from '../lib/store.js';
import { sayAloud } from '../lib/speech.js';

const CARDS = {
  'I need': [['help', 'Help', 'Please help me.'], ['water', 'Water', 'I want water, please.'], ['bowl', 'Food', 'I am hungry.'], ['toilet', 'Toilet', 'I need the toilet.'], ['medicine', 'Medicine', 'I need medicine.'], ['tired', 'Rest', 'I need to rest.'], ['quiet', 'Too loud', 'It is too loud here.'], ['stop', 'Stop', 'Please stop.'], ['more', 'More', 'I want more, please.'], ['pain', 'I am hurt', 'I am hurt. Please get help.']],
  'I feel': [['happy', 'Happy', 'I feel happy.'], ['sad', 'Sad', 'I feel sad.'], ['angry', 'Angry', 'I feel angry.'], ['scared', 'Scared', 'I feel scared.'], ['tired', 'Tired', 'I feel tired.'], ['pain', 'Hurt', 'Something hurts.']],
  People: [['family', 'Family', 'I want my family.'], ['friend', 'Friend', 'I want to be with my friend.'], ['teacher', 'Teacher', 'I want to talk to my teacher.'], ['home', 'Home', 'I want to go home.'], ['school', 'School', 'I want to go to school.']],
  Answers: [['yes', 'Yes', 'Yes.'], ['no', 'No', 'No.'], ['thanks', 'Thank you', 'Thank you.'], ['play', 'Play', 'I want to play.'], ['book', 'Read', 'I want to read a book.'], ['clock', 'Wait', 'Please wait. I need more time.'], ['drum', 'Music', 'I want music.']],
};

export default function (body) {
  let group = 'I need';
  const said = h('p', { class: 'stage big-text', role: 'status' }), grid = h('div', { class: 'talk' }), own = h('div', { class: 'row' });
  said.style.setProperty('--big', '2rem'); said.textContent = 'Touch a card.';
  const tell = (t) => { said.textContent = t; sayAloud(t); };
  const draw = () => fill(grid, CARDS[group].map(([a, name, words]) => h('button', { type: 'button', onclick: () => tell(words) }, art(a), name)));
  const box = h('input', { type: 'text', maxlength: 120, 'aria-label': 'Your own words' });
  const drawOwn = () => fill(own, local.get('myCards', []).map((t, i) => h('span', { class: 'row' }, button(t, () => tell(t), { ic: 'play' }), button('Remove', () => { local.set('myCards', local.get('myCards', []).filter((_, n) => n !== i)); drawOwn(); }, { kind: 'quiet', 'aria-label': `Remove: ${t}` }))));
  draw(); drawOwn();
  fill(body, said, choices('Cards', Object.keys(CARDS).map((k) => [k, k]), group, (v) => { group = v; draw(); }), grid,
    h('form', { class: 'stack', onsubmit: (e) => { e.preventDefault(); const t = box.value.trim(); if (!t) return box.focus(); tell(t); local.set('myCards', [t, ...local.get('myCards', []).filter((x) => x !== t)].slice(0, 20)); box.value = ''; drawOwn(); say('Card saved.'); } },
      h('h2', null, 'My own cards'), box, h('button', { class: 'btn primary', type: 'submit' }, 'Say it and save it')), own);
}
