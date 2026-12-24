// Accessibility check for lessons. Runs live in the lesson maker and again on
// the server before publishing, so the two can never disagree.
export const SUBJECTS = ['Reading', 'Math', 'Science', 'Social studies', 'Health', 'Life skills', 'Stories'];
export const GRADES = ['Early years', 'Grades 1–3', 'Grades 4–6', 'Grades 7–9', 'All grades'];
export const COLORS = ['indigo', 'leaf', 'hibiscus', 'marigold', 'plum', 'river'];
export const COUNTIES = ['Bomi', 'Bong', 'Gbarpolu', 'Grand Bassa', 'Grand Cape Mount', 'Grand Gedeh', 'Grand Kru', 'Lofa',
  'Margibi', 'Maryland', 'Montserrado', 'Nimba', 'River Cess', 'River Gee', 'Sinoe'];
export const LANGUAGES = {
  en: 'English', lir: 'Liberian English', xpe: 'Kpelle', bsq: 'Bassa', vai: 'Vai', lom: 'Loma', mev: 'Mano', dnj: 'Dan (Gio)',
  klu: 'Klao (Kru)', grb: 'Grebo', kqo: 'Krahn', kss: 'Kissi', gol: 'Gola',
};
// Phones have reading voices for English only among these.
export const hasReadingVoice = (lang) => lang === 'en' || lang === 'lir';

export const sentences = (text) =>
  (text.match(/[^.!?\n]+(?:[.!?]+["”’)]*|\n|$)/g) || []).map((s) => s.trim()).filter(Boolean);
export const words = (text) => text.match(/[\p{L}\p{N}’'-]+/gu) || [];

const MAX_WORDS = 15;
const has = (s) => typeof s === 'string' && s.trim().length > 0;

export function checkLesson(lesson) {
  const must = [], better = [];
  const add = (list, block, text) => list.push({ block, text });
  const blocks = lesson.blocks || [];
  const explained = new Set(blocks.filter((b) => b.t === 'word' && has(b.word)).flatMap((b) => words(b.word.toLowerCase())));

  if (!has(lesson.title)) add(must, null, 'Give the lesson a title.');
  if (!has(lesson.summary)) add(must, null, 'Say in one sentence what the learner will do.');
  if (!blocks.length) add(must, null, 'Add at least one part to the lesson.');

  blocks.forEach((b, i) => {
    const n = `Part ${i + 1}`;
    if (b.t === 'text' || b.t === 'heading') {
      if (!has(b.text)) return add(must, i, `${n} is empty. Write in it or remove it.`);
      if (b.t === 'heading' || !hasReadingVoice(lesson.language)) return;
      const ss = sentences(b.text);
      const long = ss.filter((s) => words(s).length > MAX_WORDS);
      if (long.length) add(better, i, `${n} has ${long.length === 1 ? 'a long sentence' : `${long.length} long sentences`}. Try ${MAX_WORDS} words or fewer.`);
      if (ss.length > 5) add(better, i, `${n} has ${ss.length} sentences together. Split it into smaller parts.`);
      const hard = [...new Set(words(b.text).filter((w) => w.length > 11 && !explained.has(w.toLowerCase())))];
      if (hard.length) add(better, i, `${n} uses hard words: ${hard.slice(0, 3).join(', ')}. Add a word card to explain them.`);
    } else if (b.t === 'image') {
      if (!b.art && !b.media) add(must, i, `${n} needs a picture.`);
      else if (!has(b.alt)) add(must, i, `${n}: describe the picture for learners who cannot see it.`);
      else if (/^(picture|image|photo) of\b/i.test(b.alt.trim())) add(better, i, `${n}: you can leave out “picture of”. Screen readers already say it.`);
    } else if (b.t === 'audio' || b.t === 'video') {
      if (!b.media) add(must, i, `${n} needs ${b.t === 'audio' ? 'a recording' : 'a video'}.`);
      else if (!has(b.transcript)) add(must, i, b.t === 'audio'
        ? `${n}: write the words of the recording for learners who cannot hear it.`
        : `${n}: write what the video says or signs, for learners who cannot see or hear it.`);
    } else if (b.t === 'word') {
      if (!has(b.word) || !has(b.meaning)) add(must, i, `${n}: a word card needs a word and an easy meaning.`);
    } else if (b.t === 'question') {
      if (!has(b.q)) add(must, i, `${n} needs a question.`);
      const opts = (b.options || []).filter(has);
      if (opts.length < 2 || opts.length !== b.options.length) add(must, i, `${n} needs at least two answers, with none left empty.`);
      else if (!(b.answer >= 0 && b.answer < b.options.length)) add(must, i, `${n}: mark which answer is right.`);
      if (!has(b.hint)) add(better, i, `${n}: add a hint so a learner who is stuck can keep going.`);
    }
  });

  if (blocks.length) {
    if (!blocks.some((b) => b.t === 'image' || b.t === 'video')) add(better, null, 'Add a picture or a sign video for learners who learn by seeing.');
    if (!blocks.some((b) => b.t === 'question')) add(better, null, 'Add a question so learners can check themselves.');
    if (!lesson.audio && !blocks.some((b) => b.t === 'audio')) add(better, null, hasReadingVoice(lesson.language)
      ? 'Record the lesson in your own voice. Some phones have no reading voice.'
      : 'Record the lesson in your own voice. Phones cannot read this language aloud.');
    if (blocks.length > 14) add(better, null, `This lesson has ${blocks.length} parts. Two short lessons may work better.`);
  }
  return { must, better };
}
