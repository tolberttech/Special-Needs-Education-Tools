import { h } from '../lib/dom.js';
import { art, icon } from '../lib/art.js';
import { finished } from '../lib/store.js';
import { LANGUAGES } from '../shared/check.js';

export const cover = (l) => h('div', { class: `cover c-${l.color}`, 'aria-hidden': 'true' }, art(l.art));
export function lessonCard(l, { level = 'h3', done = finished() } = {}) {
  return h('li', null, h('article', { class: 'lesson' }, cover(l), h('div', { class: 'body' },
    h(level, null, h('a', { href: `/lesson/${l.id}` }, l.title)), h('p', null, l.summary),
    h('div', { class: 'meta' }, done[l.id] && h('span', { class: 'ok' }, icon('check'), 'Finished'), h('span', null, l.subject), h('span', null, l.grade),
      l.language !== 'en' && h('span', null, LANGUAGES[l.language]),
      (l.audio || l.blocks.some((b) => b.t === 'audio')) && h('span', null, icon('ear'), 'Audio'),
      l.blocks.some((b) => b.t === 'video') && h('span', null, icon('hand'), 'Video'), l.schoolOnly && h('span', null, 'My school')))));
}
