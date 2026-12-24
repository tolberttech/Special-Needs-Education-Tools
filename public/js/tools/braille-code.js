// Uncontracted (letter for letter) Unified English Braille.
const DOTS = { a: '1', b: '12', c: '14', d: '145', e: '15', f: '124', g: '1245', h: '125', i: '24', j: '245', k: '13', l: '123', m: '134', n: '1345', o: '135', p: '1234', q: '12345', r: '1235', s: '234', t: '2345', u: '136', v: '1236', w: '2456', x: '1346', y: '13456', z: '1356' };
const MARKS = { ',': '2', ';': '23', ':': '25', '.': '256', '!': '235', '?': '236', "'": '3', '’': '3', '-': '36', '(': '5,126', ')': '5,345', '“': '236', '”': '356' };
export const BRAILLE = DOTS;
export const cell = (dots) => String.fromCharCode(0x2800 + [...dots].reduce((n, d) => n + (1 << (d - 1)), 0));
const cells = (s) => s.split(',').map(cell).join('');
const CAPITAL = cell('6'), NUMBER = cell('3456'), LETTER = cell('56');

export function toBraille(text) {
  let quoteOpen = false, unknown = 0;
  const out = text.normalize('NFC').split(/(\s+)/).map((word) => {
    if (/^\s*$/.test(word)) return word.replace(/[^\n]/g, '\u2800');
    const allCaps = /^[^a-z]*[A-Z]{2,}[^a-z]*$/.test(word);
    let s = '', number = false, capsSet = false;
    for (const ch of word) {
      const low = ch.toLowerCase();
      if (/[0-9]/.test(ch)) { if (!number) s += NUMBER; number = true; s += cell(DOTS['jabcdefghi'[+ch]]); continue; }
      if (number && (ch === '.' || ch === ',')) { s += cells(MARKS[ch]); continue; } // Number mode carries on: 3.5
      if (DOTS[low]) {
        const capital = ch !== low;
        if (number && !capital && /[a-j]/.test(low)) s += LETTER; // Otherwise "2b" would read as "22".
        number = false;
        if (allCaps && capital) { if (!capsSet) { s += CAPITAL + CAPITAL; capsSet = true; } } else if (capital) s += CAPITAL;
        s += cell(DOTS[low]); continue;
      }
      number = false; if (!/[’'-]/.test(ch)) capsSet = false;
      if (ch === '"') { quoteOpen = !quoteOpen; s += cell(quoteOpen ? '236' : '356'); }
      else if (MARKS[ch]) s += cells(MARKS[ch]);
      else { unknown++; s += '\u2800'; }
    }
    return s;
  }).join('');
  return { out, unknown };
}
