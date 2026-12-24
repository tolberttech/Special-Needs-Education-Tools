import { h, fill, link } from '../lib/dom.js';
import { icon } from '../lib/art.js';
import { track } from '../lib/store.js';

export const TOOLS = {
  listen: ['Read to me', 'Type or paste any words and hear them read aloud.', 'ear'],
  magnifier: ['Camera magnifier', 'Point the camera at a book or the board to make it bigger.', 'camera'],
  'large-print': ['Large print', 'Turn words into giant letters to read or print.', 'text'],
  braille: ['Braille', 'Change words into braille, and practice the dots.', 'more'],
  captions: ['Speech to text', 'Turn what people say into large words on the screen.', 'mic'],
  signs: ['Signs and finger spelling', 'Spell any word with your hands and watch sign videos.', 'hand'],
  talk: ['Talk cards', 'Touch pictures to say what you need.', 'play'],
  reader: ['Easy reader', 'Read one sentence at a time, with nothing else in the way.', 'learn'],
  numbers: ['Number pictures', 'See adding, taking away and sharing with counters.', 'plus'],
  timer: ['Focus timer', 'See how much time is left. No loud alarm.', 'clock'],
};
const GROUPS = [
  ['For listening and large print', 'If you are blind or have low vision.', ['listen', 'magnifier', 'large-print', 'braille']],
  ['For seeing words and signs', 'If you are deaf or hard of hearing.', ['captions', 'signs']],
  ['For reading, numbers and focus', 'If reading or learning takes more time.', ['reader', 'numbers', 'timer', 'talk']],
];
TOOLS.braille[2] = 'braille';

const toolIcon = (name) => {
  if (name !== 'braille') return icon(name);
  const svg = icon('stop'); // Six dots, drawn from the same line style.
  svg.firstChild.setAttribute('d', 'M8 5v.01M8 12v.01M8 19v.01M16 5v.01M16 12v.01M16 19v.01'); svg.firstChild.setAttribute('stroke-width', '5');
  return svg;
};

export default async function (ctx) {
  const { page, params } = ctx, id = params[0];
  if (!id || !TOOLS[id]) {
    fill(page, h('div', { class: 'stack-lg' }, h('div', { class: 'stack' }, h('h1', null, 'Tools'), h('p', { class: 'lead' }, 'Use any tool you like. All of them open without internet, except speech to text.')),
      GROUPS.map(([title, who, ids]) => h('section', null, h('h2', null, title), h('p', { class: 'muted' }, who),
        h('ul', { class: 'tool-list' }, ids.map((t) => h('li', null, h('a', { href: `/tools/${t}` }, toolIcon(TOOLS[t][2]), h('b', null, TOOLS[t][0]), h('small', null, TOOLS[t][1])))))))));
    return { title: 'Tools' };
  }
  const mod = await import(`../tools/${id}.js`), body = h('div', { class: 'stack' });
  const out = (await mod.default(body, ctx)) || {};
  fill(page, h('div', { class: 'stack' }, h('p', { class: 'no-print no-read' }, link('All tools', '/tools')), h('h1', null, TOOLS[id][0]), h('p', { class: 'lead no-print' }, TOOLS[id][1]), body));

  // One record per visit, and only if the tool was open for a few seconds.
  const start = Date.now();
  let sent = false;
  const record = () => { const s = Math.round((Date.now() - start) / 1000); if (!sent && s >= 5) { sent = true; track('tool', id, { seconds: s }); } };
  const hidden = () => document.hidden && record();
  document.addEventListener('visibilitychange', hidden);
  return { title: TOOLS[id][0], leave: () => { record(); document.removeEventListener('visibilitychange', hidden); out.leave?.(); } };
}
