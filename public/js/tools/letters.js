import { h } from '../lib/dom.js';

// Finger spelling guide for the American manual alphabet, used in Deaf schools
// in Liberia. Drawn as you SEE a right-handed person signing to you: their
// thumb is on your right. Simple guides, not a replacement for a Deaf teacher.
const X = { p: 33, r: 44, m: 55, i: 66 }, TIP = { p: 34, r: 23, m: 18, i: 24 };
const up = (f, lean = 0) => `M${X[f]} 62L${X[f] + lean} ${TIP[f]}`;
const curl = (...f) => f.map((k) => `M${X[k]} 59V77`);
const PALM = 'M30 62Q30 55 37 55H64Q72 55 72 63V88Q70 99 62 102V122H38V102Q30 97 30 88z';
const SIDE = 'M34 66Q34 60 40 60H54Q58 62 58 70L64 96 62 104V122H38V104Q33 92 34 66z';
const SIDE_G = 'M22 56Q22 48 30 48H52Q58 48 58 56V80Q58 88 50 88H34L14 122H-6L20 80z';
const DOWN = 'M4 -2H26L38 18H58Q66 18 66 28V50Q66 60 56 60H36Q28 60 26 50z';

// palm: the hand's body. back: fingers drawn first. front: drawn on top. move: path traced in the air.
const L = {
  A: { back: ['M76 90L80 58'], front: curl('p', 'r', 'm', 'i'), how: 'Close your hand. Rest your thumb straight up at the side.' },
  B: { back: ['p', 'r', 'm', 'i'].map((f) => up(f)), front: ['M74 92L46 82'], how: 'Four fingers straight up, close together. Fold your thumb across your palm.' },
  C: { palm: SIDE, back: [], front: ['M42 68Q40 34 76 32', 'M54 92Q68 95 80 82'], how: 'Curve your fingers and thumb to make the shape of a C.' },
  D: { palm: SIDE, back: [], front: ['M40 70V16', 'M50 68Q58 46 74 52 82 57 80 68', 'M54 93Q78 95 80 73'], how: 'Point one finger up. Touch your thumb to the tips of your other fingers to make a circle.' },
  E: { back: [], front: [...['p', 'r', 'm', 'i'].map((k) => `M${X[k]} 57V69`), 'M74 90L42 83'], how: 'Bend all your fingers down so the tips rest on your thumb.' },
  F: { back: [up('p', -6), up('r', -3), up('m')], front: ['M66 64Q78 48 86 66', 'M72 92Q88 88 86 68'], how: 'Touch your thumb and pointing finger to make a circle. Hold the other three fingers up.' },
  G: { palm: SIDE_G, back: [], front: ['M46 52H78', 'M50 66H94'], how: 'Turn your hand to the side. Point your finger and thumb sideways, with a small space between them.' },
  H: { palm: SIDE_G, back: [], front: ['M50 54H94', 'M50 66H92', 'M30 60L46 78'], how: 'Turn your hand to the side. Point two fingers sideways, close together.' },
  I: { back: [up('p')], front: [...curl('r', 'm', 'i'), 'M76 90L46 76'], how: 'Close your hand with your thumb in front. Hold only your smallest finger up.' },
  J: { back: [up('p')], front: [...curl('r', 'm', 'i'), 'M76 90L46 76'], move: 'M16 28V100Q16 114 32 114', how: 'Make the letter I. Use your smallest finger to draw a J in the air.' },
  K: { back: ['M64 62L70 22', 'M54 62L44 20'], front: [...curl('p', 'r'), 'M74 92L57 54'], how: 'Hold two fingers up and apart. Put your thumb between them.' },
  L: { back: [up('i'), 'M66 90L97 84'], front: curl('p', 'r', 'm'), how: 'Point one finger up and your thumb out to the side. It looks like an L.' },
  M: { back: [], front: ['M76 92L35 84', 'M33 60V70', ...['r', 'm', 'i'].map((k) => `M${X[k]} 57V82`)], how: 'Fold three fingers down over your thumb.' },
  N: { back: [], front: ['M76 92L46 84', 'M33 60V74', 'M44 60V70', ...['m', 'i'].map((k) => `M${X[k]} 57V82`)], how: 'Fold two fingers down over your thumb.' },
  O: { palm: SIDE, back: [], front: ['M42 68Q42 34 64 35 80 38 81 58', 'M54 93Q80 95 81 65'], how: 'Bring all your fingertips to your thumb to make a round O.' },
  P: { palm: DOWN, back: [], front: ['M58 40L94 50', 'M50 54L52 100', 'M34 40L52 70'], how: 'Make the letter K, then tip your hand so your fingers point down.' },
  Q: { palm: DOWN, back: [], front: ['M36 54L34 98', 'M58 52L56 88'], how: 'Make the letter G, then point your finger and thumb down.' },
  R: { back: ['M54 62L64 18', 'M65 62L55 20'], front: [...curl('p', 'r'), 'M76 90L46 78'], how: 'Hold two fingers up and cross them.' },
  S: { back: [], front: [...curl('p', 'r', 'm', 'i'), 'M77 88L42 72'], how: 'Close your hand. Fold your thumb across the front of your fingers.' },
  T: { back: ['M76 92L61 48'], front: curl('p', 'r', 'm', 'i'), how: 'Close your hand with your thumb pushed up between your first two fingers.' },
  U: { back: ['M55 62V18', 'M66 62V22'], front: [...curl('p', 'r'), 'M76 90L42 78'], how: 'Hold two fingers up, close together.' },
  V: { back: ['M55 62L45 19', 'M65 62L78 24'], front: [...curl('p', 'r'), 'M76 90L42 78'], how: 'Hold two fingers up and apart.' },
  W: { back: ['M44 62L32 25', 'M55 62V17', 'M66 62L79 25'], front: [...curl('p'), 'M76 90L36 78'], how: 'Hold three fingers up and apart. Your thumb holds down your smallest finger.' },
  X: { back: ['M66 62V38Q66 27 75 30 80 33 77 42'], front: [...curl('p', 'r', 'm'), 'M76 90L46 78'], how: 'Close your hand. Lift your pointing finger and bend it like a hook.' },
  Y: { back: ['M35 64L16 34', 'M68 88L96 62'], front: curl('r', 'm', 'i'), how: 'Stretch out your thumb and smallest finger. Keep the others closed.' },
  Z: { back: [up('i')], front: [...curl('p', 'r', 'm'), 'M76 90L46 78'], move: 'M96 12H78L96 34H78', how: 'Point one finger. Use it to draw a Z in the air.' },
};
export const LETTERS = L;

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const INK = '#1b2140', SKIN = '#a8693f';
export function handShape(letter) {
  const s = L[letter], svg = el('svg', { viewBox: '-4 4 112 118', role: 'img', 'aria-label': `Hand shape for ${letter}. ${s.how}` });
  const finger = (d) => svg.append(el('path', { d, fill: 'none', stroke: INK, 'stroke-width': 13.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), el('path', { d, fill: 'none', stroke: SKIN, 'stroke-width': 9.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  s.back.forEach(finger);
  if (s.palm !== null) svg.append(el('path', { d: s.palm || PALM, fill: SKIN, stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  s.front.forEach(finger);
  if (s.move) {
    svg.append(el('path', { d: s.move, fill: 'none', stroke: '#b8283a', 'stroke-width': 3.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': '6 5' }),
      el('circle', { cx: s.move.match(/M(\d+)/)[1], cy: s.move.match(/M\d+ (\d+)/)[1], r: 4, fill: '#b8283a' }));
  }
  return svg;
}
export function spell(word, { how = false } = {}) {
  const chars = word.normalize('NFD').toUpperCase().replace(/[^A-Z ]/g, '').split('');
  return h('ul', { class: 'letters', 'aria-label': `Finger spelling of ${word}` }, chars.map((c) => (c === ' ' ? h('li', { 'aria-label': 'space' }, ' ') : h('li', null, handShape(c), h('b', { 'aria-hidden': 'true' }, c), how && h('p', { class: 'hint' }, L[c].how)))));
}
