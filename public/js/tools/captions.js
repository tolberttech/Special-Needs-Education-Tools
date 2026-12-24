import { h, fill, button, say } from '../lib/dom.js';
import { local } from '../lib/store.js';
import { canListen, listen } from '../lib/speech.js';
import { recorder } from '../lib/record.js';

export default function (body) {
  let session = null, before = local.get('captions', ''), final = '';
  const saved = h('span'), interim = h('span', { class: 'interim' }), view = h('div', { class: 'stage captions', role: 'log', 'aria-label': 'Words', tabindex: 0 }, saved, interim);
  saved.textContent = before;
  const status = h('p', { role: 'status', class: 'muted' }), all = () => (before + final).trim();
  const go = button('Start listening', () => {
    if (session) { session.stop(); return; }
    final = '';
    session = listen({
      onText(f, i) { const bottom = view.scrollHeight - view.scrollTop - view.clientHeight < 80; final = f; saved.textContent = before + f; interim.textContent = i; local.set('captions', all() + ' '); if (bottom) view.scrollTop = view.scrollHeight; },
      onState(s, msg) {
        if (s === 'on') { status.textContent = 'Listening. Speak near the phone.'; set('Stop listening', true); return; }
        session?.stop(); session = null; before = all() ? all() + ' ' : ''; final = ''; interim.textContent = ''; saved.textContent = before; set('Start listening', false); status.textContent = msg || 'Stopped.';
      },
    });
  }, { ic: 'mic', kind: 'primary big' });
  const set = (t, on) => { go.lastChild.textContent = t; go.setAttribute('aria-pressed', String(on)); };
  const wipe = () => { session?.stop(); before = final = ''; saved.textContent = interim.textContent = ''; local.del('captions'); };

  const notes = h('div', { class: 'stack' });
  fill(body, canListen ? [h('div', { class: 'row' }, go, button('Copy', async () => { try { await navigator.clipboard.writeText(all()); say('Copied.'); } catch { say('It could not be copied.', { bad: true }); } }, { ic: 'copy' }), button('Clear', wipe, {})), status, view,
    h('p', { class: 'hint' }, 'This tool needs the internet on most phones. Your browser (for example Chrome) sends the sound to its own maker to turn it into words. We do not keep the sound. The words stay on this phone until you clear them.')]
    : h('div', { class: 'empty' }, h('p', null, 'This browser cannot turn speech into text. Open this page in Chrome on Android or on a computer.')),
  h('section', { class: 'stack' }, h('h2', null, 'Keep the sound instead'), h('p', null, 'No internet? Record the voice now and write the words later. The recording disappears when you leave this page, unless you download it.'),
    recorder('audio', (blob) => { const url = URL.createObjectURL(blob); notes.append(h('div', { class: 'stack' }, h('audio', { controls: true, src: url }), h('a', { class: 'btn', href: url, download: `recording.${blob.type.includes('mp4') ? 'm4a' : 'webm'}` }, 'Download'))); }), notes));
  return { leave: () => session?.stop() };
}
