// The picture library. Small drawings kept as text: all of them together weigh
// less than one photo, stay sharp at any size and work offline.
const C = { ink: '#1b2140', indigo: '#2b3a8f', leaf: '#1f7a4d', red: '#b8283a', gold: '#f0b429', brown: '#8a5a33', sky: '#9fc9e8', white: '#ffffff', skin: '#7a4a2b', orange: '#e8862e', pale: '#f3e3b8', grey: '#8f96ab' };
const c = (x, y, r, f, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${extra}/>`;
const p = (d, f, extra = '') => `<path d="${d}" fill="${f}" ${extra}/>`;
const line = (d, s = C.ink, w = 3) => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const r = (x, y, w, h, f, rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}"/>`;
const orange = (x, y, s = 1) => c(x, y, 9 * s, C.orange) + p(`M${x} ${y - 9 * s}q${6 * s} ${-7 * s} ${9 * s} ${-2 * s}q${-5 * s} ${3 * s} ${-9 * s} ${2 * s}z`, C.leaf);
const face = (inner) => c(32, 32, 26, C.skin) + inner;
const eyes = c(23, 28, 3.2, C.ink) + c(41, 28, 3.2, C.ink);
const star = (x, y, s, f) => p(Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? s * 0.4 : s;
  return `${i ? 'L' : 'M'}${(x + q * Math.cos(a)).toFixed(1)} ${(y + q * Math.sin(a)).toFixed(1)}`;
}).join('') + 'z', f);
const person = (x, y, shirt, s = 1) => c(x, y, 7 * s, C.skin) + p(`M${x - 11 * s} ${y + 26 * s}v${-9 * s}a${11 * s} ${9 * s} 0 0 1 ${22 * s} 0v${9 * s}z`, shirt);
const table = r(3, 44, 58, 5, C.brown, 2) + r(9, 49, 4, 11, C.brown) + r(51, 49, 4, 11, C.brown);
const cup = (f) => p('M14 18h28l-3 34a4 4 0 0 1-4 4H21a4 4 0 0 1-4-4z', f);

// name: [label for teachers, drawing]
export const ART = {
  book: ['Open book', p('M32 16C25 10 15 9 5 11v40c10-2 20-1 27 5z', C.indigo) + p('M32 16c7-6 17-7 27-5v40c-10-2-20-1-27 5z', C.red) + p('M32 19C26 14 18 13 9 14v32c9-1 17 0 23 5z', C.white) + p('M32 19c6-5 14-6 23-5v32c-9-1-17 0-23 5z', C.white) + line('M14 22q7 0 13 3M14 30q7 0 13 3M50 22q-7 0-13 3M50 30q-7 0-13 3', C.grey, 2)],
  flag: ['Liberian flag', Array.from({ length: 11 }, (_, i) => r(4, 13 + i * 3.6, 56, 3.65, i % 2 ? C.white : C.red)).join('') + r(4, 13, 20, 18, C.indigo) + star(14, 22, 7, C.white) + line('M4 8v52', C.ink, 3)],
  star: ['Star', r(6, 6, 52, 52, C.indigo, 4) + star(32, 34, 20, C.white)],
  map: ['Map with a pin', p('M6 14l16-6 20 6 16-6v42l-16 6-20-6-16 6z', C.pale) + line('M22 8v42M42 14v42', C.brown, 2) + p('M32 46c-9-12-12-15-12-21a12 12 0 0 1 24 0c0 6-3 9-12 21z', C.red) + c(32, 25, 4.5, C.white)],
  orange: ['Orange', c(32, 36, 21, C.orange) + p('M32 15q12-13 20-4-9 8-20 4z', C.leaf) + line('M32 16v-6', C.brown)],
  'oranges-three': ['Three oranges', orange(14, 35) + orange(32, 35) + orange(50, 35) + table],
  'oranges-five': ['Five oranges', [9, 20.5, 32, 43.5, 55].map((x) => orange(x, 38, 0.6)).join('') + table],
  banana: ['Bananas', p('M12 14c2 22 16 36 40 34l3-6C35 42 22 32 19 12z', C.gold) + p('M12 14l1-6 6 1v4z', C.brown) + line('M20 25c5 12 15 19 28 20', C.brown, 1.5)],
  goat: ['Goat', r(0, 52, 64, 6, C.leaf, 3) + p('M12 30q0-6 8-6h20l6-10q8-2 11 5l3 5-5 4-6 0-3 12H16q-4-3-4-10z', C.brown) + r(17, 38, 4, 16, C.brown) + r(25, 38, 4, 16, C.brown) + r(37, 38, 4, 16, C.brown) + r(43, 36, 4, 18, C.brown) + line('M47 14q-1-6-6-8M52 14q0-6-4-9', C.ink, 2.5) + c(52, 19, 1.8, C.white) + line('M55 28v5M12 28l-4-5', C.brown, 3)],
  tracks: ['Goat tracks to a garden', r(0, 0, 64, 64, C.pale, 4) + [[8, 54], [17, 47], [20, 38], [30, 33]].map(([x, y]) => p(`M${x} ${y}q-3-6 0-8 2 3 1 8zM${x + 3} ${y}q3-6 1-8-3 3-2 8z`, C.brown)).join('') + p('M36 26q2-20 12-20t14 18v10H38z', C.leaf) + line('M44 30V16M52 30V13M58 30V18', C.pale, 2)],
  hands: ['Washing hands', p('M26 4h12v8H26z', C.grey) + line('M32 14v14', C.sky, 6) + p('M4 44l10-12q10-6 18-1l10 3q3 3-1 5l-9 1 14-5q5 0 3 4L34 52q-6 4-14 2l-8-1z', C.skin) + [[50, 24, 5], [44, 18, 3], [57, 34, 3.5], [20, 24, 4]].map(([x, y, q]) => c(x, y, q, C.sky, `stroke="${C.indigo}" stroke-width="1.5"`)).join('')],
  rain: ['Rainy season', p('M14 26a10 10 0 0 1 3-19 14 14 0 0 1 26-1 10 10 0 0 1 6 20z', C.grey) + line('M12 30l-4 9M22 30l-4 9M52 30l-4 9', C.indigo, 3) + p('M20 44l16-12 16 12z', C.red) + r(24, 44, 24, 16, C.pale) + r(32, 49, 8, 11, C.brown)],
  sun: ['Dry season sun', c(32, 24, 12, C.gold) + line('M32 5v3M32 40v3M13 24h3M48 24h3M18.500 10.500l2 2M43.500 35.500l2 2M18.500 37.500l2-2M43.500 12.500l2-2', C.gold, 4) + p('M24 48h16l14 16H10z', C.brown) + line('M32 51v3M32 58v4', C.pale, 3)],
  rice: ['Rice plant', line('M32 62V26M22 62q2-24-6-34M42 62q-2-24 6-34M32 40q-8-8-18-6M32 40q8-8 18-6', C.leaf, 3) + [[32, 10], [28, 16], [36, 16], [30, 23], [35, 24], [14, 18], [11, 23], [18, 24], [50, 18], [53, 23], [46, 24]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3" ry="5" fill="${C.gold}"/>`).join('')],
  bowl: ['Bowl of rice', p('M10 30q22-26 44 0z', C.white, `stroke="${C.grey}" stroke-width="1.500"`) + p('M20 24q12-14 24 0-5 6-12 4-8 2-12-4z', C.leaf) + p('M5 30h54q-2 24-18 26H23Q7 54 5 30z', C.red) + line('M10 38h44', C.pale, 3)],
  ball: ['Ball', c(32, 32, 24, C.red) + p('M11 21q21 12 42 0a24 24 0 0 1 2.500 6q-23 13-47 0a24 24 0 0 1 2.500-6z', C.white) + p('M9 40q23 11 46 0a24 24 0 0 1-3 5q-20 9-40 0a24 24 0 0 1-3-5z', C.gold)],
  cup: ['Cup', cup(C.leaf) + line('M42 24q14-1 11 10-3 9-14 8', C.leaf, 5) + p('M14 18h28l-.6 7H14.600z', C.pale)],
  share: ['Equal groups', [[15, 22], [49, 22], [32, 48]].map(([x, y]) => c(x, y, 13, C.pale, `stroke="${C.ink}" stroke-width="2"`) + c(x - 5, y, 4, C.red) + c(x + 5, y, 4, C.red)).join('')],
  happy: ['Happy', face(eyes + line('M20 39q12 13 24 0', C.white, 4))],
  sad: ['Sad', face(eyes + line('M21 46q11-10 22 0', C.white, 4) + p('M44 33q6 8 0 11-6-3 0-11z', C.sky))],
  angry: ['Angry', face(eyes + line('M16 19l11 5M48 19l-11 5', C.ink, 4) + line('M23 44h18', C.white, 4))],
  scared: ['Scared', face(c(23, 28, 6, C.white) + c(41, 28, 6, C.white) + eyes + `<ellipse cx="32" cy="45" rx="5" ry="6" fill="${C.white}"/>`)],
  tired: ['Tired', face(line('M18 29q5 4 10 0M36 29q5 4 10 0', C.ink, 3) + `<ellipse cx="32" cy="44" rx="6" ry="5" fill="${C.white}"/>`)],
  pain: ['Hurt', face(line('M19 24l7 4-7 4M45 24l-7 4 7 4', C.ink, 3) + line('M21 45l5-4 6 4 6-4 5 4', C.white, 3.5)) + star(52, 12, 10, C.red)],
  water: ['Water', p('M32 5C20 23 14 31 14 41a18 18 0 0 0 36 0C50 31 44 23 32 5z', C.sky) + line('M22 41q1 9 10 10', C.white, 4)],
  toilet: ['Toilet', r(14, 6, 26, 18, C.grey, 3) + `<ellipse cx="34" cy="32" rx="20" ry="7" fill="${C.sky}"/>` + p('M14 32h40q-2 14-14 17l2 10H22l2-11q-9-5-10-16z', C.grey) + r(20, 11, 7, 3, C.white, 1)],
  medicine: ['Medicine', r(22, 6, 20, 9, C.indigo, 2) + r(17, 15, 30, 43, C.pale, 5) + p('M29 25h6v7h7v6h-7v7h-6v-7h-7v-6h7z', C.red)],
  home: ['Home', p('M4 32L32 8l28 24z', C.red) + r(12, 32, 40, 26, C.pale) + r(27, 40, 11, 18, C.brown) + r(16, 38, 8, 8, C.sky)],
  school: ['School', r(6, 28, 52, 30, C.pale) + p('M2 28l30-14 30 14z', C.indigo) + r(27, 42, 10, 16, C.brown) + r(12, 36, 9, 9, C.sky) + r(43, 36, 9, 9, C.sky) + line('M32 14V3', C.ink, 2) + p('M32 3h11l-3 3.500 3 3.500H32z', C.red)],
  friend: ['Friends', person(21, 18, C.indigo, 1.2) + person(44, 18, C.leaf, 1.2)],
  family: ['Family', person(16, 15, C.red, 1.2) + person(48, 15, C.indigo, 1.2) + person(32, 32, C.gold, 1)],
  teacher: ['Teacher', r(4, 6, 40, 28, C.leaf, 2) + line('M10 14h16M10 22h22', C.white, 2.500) + person(46, 28, C.red, 1.300)],
  play: ['Play', person(22, 16, C.gold, 1.2) + c(48, 48, 10, C.white, `stroke="${C.ink}" stroke-width="2"`) + p('M48 43l5 3.500-2 5.500h-6l-2-5.500z', C.ink)],
  yes: ['Yes', c(32, 32, 26, C.leaf) + line('M19 33l9 10 18-21', C.white, 6)],
  no: ['No', c(32, 32, 26, C.red) + line('M22 22l20 20M42 22L22 42', C.white, 6)],
  stop: ['Stop', p('M21 5h22l16 16v22L43 59H21L5 43V21z', C.red) + r(16, 28, 32, 8, C.white, 2)],
  more: ['More', c(32, 32, 26, C.indigo) + line('M32 19v26M19 32h26', C.white, 6)],
  help: ['Help', c(32, 14, 8, C.skin) + p('M18 58V38a14 11 0 0 1 28 0v20z', C.gold) + line('M45 36l10-20', C.skin, 6) + line('M18 40l-6 12', C.skin, 6)],
  quiet: ['Too loud', p('M8 24h10l14-12v40L18 40H8z', C.indigo) + line('M40 24q5 8 0 16M47 17q10 15 0 30', C.red, 4)],
  thanks: ['Thank you', p('M32 56C8 40 6 28 8 21c3-10 17-12 24 0 7-12 21-10 24 0 2 7 0 19-24 35z', C.red)],
  drum: ['Drum', p('M12 18l8 38h24l8-38z', C.brown) + line('M14 24l8 28 6-28 4 28 4-28 6 28 8-28', C.pale, 2) + `<ellipse cx="32" cy="18" rx="21" ry="8" fill="${C.pale}" stroke="${C.ink}" stroke-width="2"/>`],
  palm: ['Palm tree', p('M29 60q3-20 1-34h5q2 16 1 34z', C.brown) + line('M32 26Q18 12 6 26M32 26Q46 12 58 26M32 26Q22 6 14 8M32 26Q42 6 50 8M32 26q-10 0-14 14M32 26q10 0 14 14', C.leaf, 5) + c(29, 28, 3, C.red) + c(36, 28, 3, C.red)],
  clock: ['Clock', c(32, 32, 26, C.white, `stroke="${C.ink}" stroke-width="4"`) + line('M32 16v16l10 7', C.ink, 4)],
};

const parser = typeof DOMParser === 'undefined' ? null : new DOMParser();
const cache = new Map();
export function art(name, alt = '') {
  const key = ART[name] ? name : 'book';
  if (!cache.has(key)) cache.set(key, parser.parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${ART[key][1]}</svg>`, 'image/svg+xml').documentElement);
  const svg = document.importNode(cache.get(key), true);
  svg.classList.add('art');
  svg.setAttribute('focusable', 'false');
  if (alt) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', alt); } else svg.setAttribute('aria-hidden', 'true');
  return svg;
}

// Interface icons: one stroke weight, always beside a word.
const ICONS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', learn: 'M12 6c-2-2-5-2-9-2v14c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2zM12 6v14',
  tools: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6M14 17h6', me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1-4 4-6 8-6s7 2 8 6',
  teach: 'M3 5h18v11H3zM8 20l4-4 4 4M7 9h6M7 12h4', admin: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z', text: 'M3 19L8 5l5 14M5 14h6M14 19l3.500-9 3.500 9M15 16h5',
  play: 'M7 4l12 8-12 8z', stop: 'M6 6h12v12H6z', pause: 'M8 5v14M16 5v14', next: 'M5 12h14M13 6l6 6-6 6', back: 'M19 12H5M11 6l-6 6 6 6',
  up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', close: 'M6 6l12 12M18 6L6 18', check: 'M4 12l6 6L20 6', plus: 'M12 5v14M5 12h14',
  save: 'M12 4v11M7 10l5 5 5-5M4 20h16', mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4',
  ear: 'M7 9a5 5 0 0 1 10 0c0 4-4 5-4 8a3 3 0 0 1-5 2M10 10a2 2 0 0 1 4 0c0 2-2 2-2 4', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  hand: 'M8 13V6a1.500 1.500 0 0 1 3 0v5-7a1.500 1.500 0 0 1 3 0v7-5a1.500 1.500 0 0 1 3 0v9c0 4-2 6-5 6-4 0-5-2-8-7-1-2 1-3 2-2z', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', edit: 'M4 20l1-5L16 4l4 4L9 19z', camera: 'M4 8h4l2-3h4l2 3h4v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  warn: 'M12 4l9 16H3zM12 10v4M12 17v.5', offline: 'M3 3l18 18M8 9a10 10 0 0 0-5 3M12 7c4 0 7 2 9 5M9 15a4 4 0 0 1 5-1M12 19v.5', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', copy: 'M8 8h12v12H8zM4 16V4h12',
};
export function icon(name) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false'); svg.classList.add('icon');
  path.setAttribute('d', ICONS[name] || ''); svg.append(path);
  return svg;
}
