import { h, dialog, choices, toggle } from '../lib/dom.js';
import { prefs, setPrefs } from '../lib/store.js';
import { sayAloud } from '../lib/speech.js';

export function settingsForm() {
  const set = (k) => (v) => setPrefs({ [k]: v });
  return h('div', { class: 'stack' },
    choices('Letter size', [[1, 'Normal'], [1.25, 'Large'], [1.5, 'Larger'], [2, 'Very large']], prefs.size, set('size')),
    choices('Colors', [['light', 'Light'], ['soft', 'Soft paper'], ['dark', 'Dark'], ['contrast', 'Yellow on black']], prefs.theme, set('theme')),
    choices('Reading voice speed', [[0.6, 'Very slow'], [0.8, 'Slow'], [1, 'Normal'], [1.25, 'Fast'], [1.5, 'Very fast']], prefs.rate, (v) => { setPrefs({ rate: v }); sayAloud('This is how fast I will read to you.'); }),
    toggle('More space between letters and lines', prefs.spacing, set('spacing')),
    toggle('Reading ruler', prefs.ruler, set('ruler'), 'Dims the page except for the lines near your finger or mouse.'),
    toggle('One step at a time', prefs.steps, set('steps'), 'Lessons show one small part, then the next.'),
    toggle('Say the names of buttons', prefs.speakButtons, set('speakButtons'), 'Leave this off if you use TalkBack or another screen reader.'),
    toggle('Show finger spelling in lessons', prefs.signs, set('signs'), 'New words also appear in finger spelling.'),
    toggle('Less movement on the screen', prefs.calm, set('calm')),
    toggle('Save data', prefs.saveData, set('saveData'), 'Photos and videos load only when you ask.'));
}
export const openSettings = () => dialog('How the app looks and sounds', settingsForm());
