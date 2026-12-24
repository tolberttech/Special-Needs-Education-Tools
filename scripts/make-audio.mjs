// Makes the recorded audio lessons from content/lessons.json, so learners can
// listen on phones that have no reading voice.
// Needs: pico2wave (apt install libttspico-utils) and ffmpeg. Run: node scripts/make-audio.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../server/config.js';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'audio-'));
for (const l of JSON.parse(fs.readFileSync(path.join(ROOT, 'content/lessons.json'), 'utf8'))) {
  const say = [`${l.title}. ${l.summary}`];
  for (const b of l.blocks) {
    if (b.t === 'heading' || b.t === 'text') say.push(b.text);
    if (b.t === 'image') say.push(`Picture. ${b.alt}`);
    if (b.t === 'word') say.push(`New word. ${b.word}. ${b.meaning}`);
    if (b.t === 'question') say.push(`Question. ${b.q} ${b.options.map((o, i) => `${i + 1}. ${o}.`).join(' ')}`, `The answer is: ${b.options[b.answer]}.`);
  }
  say.push('The end. Well done for listening.');
  const parts = say.map((s, i) => {
    const wav = path.join(tmp, `${i}.wav`);
    // Slower than normal speech, with a pause after each part (longer after a question).
    execFileSync('pico2wave', ['-l', 'en-US', '-w', wav, `<speed level="85">${s.replace(/ ÷ /g, ' divided by ').replace(/ = /g, ' equals ').replace(/&/g, 'and').replace(/[<>]/g, ' ')}</speed>`]);
    const out = path.join(tmp, `${i}-p.wav`);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-af', `apad=pad_dur=${s.startsWith('Question') ? 4 : 0.7}`, out]);
    return `file '${out}'`;
  });
  fs.writeFileSync(path.join(tmp, 'list.txt'), parts.join('\n'));
  const mp3 = path.join(ROOT, 'public/audio', `${l.id}.mp3`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'list.txt'), '-ac', '1', '-ar', '16000', '-b:a', '24k', '-map_metadata', '-1', mp3]);
  console.log(l.id, Math.round(fs.statSync(mp3).size / 1024) + ' KB');
}
fs.rmSync(tmp, { recursive: true });
