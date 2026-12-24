import { prefs } from './store.js';

/* ---------- Text to speech: the phone's own voice, so it works offline ---------- */
const synth = window.speechSynthesis;
let voices = [];
const load = () => { voices = synth?.getVoices() || []; };
load();
synth?.addEventListener?.('voiceschanged', load);

const pickVoice = () => {
  const en = voices.filter((v) => /^en/i.test(v.lang));
  return en.find((v) => v.localService && /^en[-_](NG|GH|KE|ZA|US)/i.test(v.lang)) || en.find((v) => v.localService) || en[0] || null;
};
export async function canSpeak() {
  if (!synth) return false;
  for (let i = 0; i < 10 && !voices.length; i++) { await new Promise((r) => setTimeout(r, 100)); load(); }
  return !!pickVoice();
}
export const NO_VOICE = 'This phone has no reading voice. On Android: Settings, then “Text-to-speech”, then install a voice. Lessons marked “Audio” still play.';

let run = 0;
export function stopSpeaking() { run++; synth?.cancel(); }

// Speaks a list of sentences one by one. Short pieces avoid the bug where
// Chrome goes silent after 15 seconds, and let us show the place being read.
export function speak(list, { from = 0, rate = prefs.rate, onSentence, onWord, onEnd } = {}) {
  stopSpeaking();
  const mine = ++run;
  const next = (i) => {
    if (mine !== run) return;
    if (i >= list.length) return onEnd?.(true);
    const u = new SpeechSynthesisUtterance(list[i]);
    const v = pickVoice();
    if (v) u.voice = v;
    u.lang = v?.lang || 'en-US'; u.rate = rate;
    u.onboundary = (e) => { if (mine === run && (e.name === 'word' || !e.name)) onWord?.(i, e.charIndex, e.charLength || (/^[\p{L}\p{N}’'-]+/u.exec(list[i].slice(e.charIndex)) || [''])[0].length); };
    let ended = false;
    const end = () => { if (!ended) { ended = true; next(i + 1); } };
    u.onend = end;
    u.onerror = (e) => { if (e.error === 'interrupted' || e.error === 'canceled') return; if (mine === run) { stopSpeaking(); onEnd?.(false); } };
    onSentence?.(i);
    synth.speak(u);
  };
  setTimeout(() => next(from), 60); // Some phones drop speech that starts right after cancel().
}
export const sayAloud = (text) => { if (synth && text) speak([text]); };

/* ---------- Speech to text: provided by the browser, usually over the internet ---------- */
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = !!Rec;
export function listen({ onText, onState }) {
  const rec = new Rec();
  let on = true, final = '', lastError = '';
  rec.lang = 'en-US'; rec.continuous = true; rec.interimResults = true;
  let base = 0;
  rec.onresult = (e) => {
    let interim = '';
    for (let i = Math.max(e.resultIndex, base); i < e.results.length; i++) {
      if (e.results[i].isFinal) { final += e.results[i][0].transcript.trim() + '. '; base = i + 1; } else interim += e.results[i][0].transcript;
    }
    onText(final, interim);
  };
  rec.onstart = () => onState('on');
  rec.onerror = (e) => { lastError = e.error; if (e.error !== 'no-speech' && e.error !== 'aborted') { on = false; onState('error', {
    'not-allowed': 'The microphone is blocked. Allow it in your browser settings, then try again.',
    'service-not-allowed': 'This browser does not allow speech to text. Try Chrome.',
    'audio-capture': 'No microphone was found.',
    network: 'Speech to text needs the internet, and it is not reachable now.',
  }[e.error] || 'Speech to text stopped. Try again.'); } };
  // Browsers stop after a silence; start again until the person says stop.
  rec.onend = () => { base = 0; if (on) setTimeout(() => { if (on) try { rec.start(); } catch { /* already running */ } }, lastError === 'no-speech' ? 300 : 50); else onState('off'); };
  rec.start();
  return { stop() { on = false; rec.stop(); }, clear() { final = ''; } };
}
