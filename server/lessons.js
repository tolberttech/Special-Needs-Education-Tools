import crypto from 'node:crypto';
import { HttpError } from './http.js';
import { SUBJECTS, GRADES, COLORS, LANGUAGES } from '../public/js/shared/check.js';

const MEDIA_ID = /^[A-Za-z0-9_-]{22}$/;
const str = (v, max) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').slice(0, max) : '');
const pick = (v, list) => (list.includes(v) ? v : list[0]);
const media = (v) => (typeof v === 'string' && MEDIA_ID.test(v) ? v : undefined);
const art = (v) => (typeof v === 'string' && /^[a-z-]{1,30}$/.test(v) ? v : undefined);

// Rebuilds the lesson from known fields only. Anything else sent is dropped.
export function cleanLesson(input) {
  if (!input || typeof input !== 'object') throw new HttpError(400, 'The lesson could not be read.');
  const blocks = (Array.isArray(input.blocks) ? input.blocks : []).slice(0, 60).map((b) => {
    switch (b?.t) {
      case 'heading': return { t: 'heading', text: str(b.text, 120) };
      case 'text': return { t: 'text', text: str(b.text, 4000) };
      case 'image': return { t: 'image', art: art(b.art), media: media(b.media), alt: str(b.alt, 400) };
      case 'audio': case 'video': return { t: b.t, media: media(b.media), transcript: str(b.transcript, 6000) };
      case 'word': return { t: 'word', word: str(b.word, 60), meaning: str(b.meaning, 300), art: art(b.art) };
      case 'question': {
        const options = (Array.isArray(b.options) ? b.options : []).slice(0, 6).map((o) => str(o, 200));
        return { t: 'question', q: str(b.q, 400), options, answer: Number.isInteger(b.answer) ? b.answer : -1, hint: str(b.hint, 300) };
      }
      default: throw new HttpError(400, 'The lesson has a part this version does not know.');
    }
  });
  return {
    title: str(input.title, 120).trim(),
    summary: str(input.summary, 240).trim(),
    subject: pick(input.subject, SUBJECTS),
    grade: pick(input.grade, GRADES),
    language: pick(input.language, Object.keys(LANGUAGES)),
    color: pick(input.color, COLORS),
    art: art(input.art) || 'book',
    audio: media(input.audio),
    blocks,
  };
}

export const mediaIn = (lesson) =>
  [...new Set([lesson.audio, ...lesson.blocks.map((b) => b.media)].filter((m) => m && MEDIA_ID.test(m)))];

export const newId = () => crypto.randomBytes(16).toString('base64url');

// Built-in lessons ship with the code; changed ones are refreshed on start-up.
export function seedLessons(db, list) {
  db.tx(() => {
    for (const { id, ...lesson } of list) {
      const data = JSON.stringify(lesson);
      const old = db.get('SELECT data FROM lessons WHERE id=?', id);
      if (old?.data === data) continue;
      db.run(`INSERT INTO lessons(id,title,status,share,approved,data,rev,updated_at) VALUES (?,?,'published','public',1,?,?,?)
        ON CONFLICT(id) DO UPDATE SET title=excluded.title, data=excluded.data, rev=excluded.rev, updated_at=excluded.updated_at`,
        id, lesson.title, data, db.nextRev(), Date.now());
    }
  });
}
