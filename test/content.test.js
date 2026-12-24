import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../server/config.js';
import { checkLesson, sentences } from '../public/js/shared/check.js';
import { cleanLesson } from '../server/lessons.js';
import { cleanPrefs } from '../server/app.js';
import { toBraille } from '../public/js/tools/braille-code.js';
import { ART } from '../public/js/lib/art.js';
import { loadAssets } from '../server/http.js';

const lessons = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/lessons.json'), 'utf8'));

test('every built-in lesson passes our own accessibility check, with nothing left to improve', () => {
  for (const l of lessons) {
    assert.deepEqual(checkLesson(l), { must: [], better: [] }, l.id);
    assert.ok(fs.existsSync(path.join(ROOT, 'public', l.audio)), l.audio);
    for (const a of [l.art, ...l.blocks.map((b) => b.art)].filter(Boolean)) assert.ok(ART[a], `drawing ${a}`);
  }
});
test('sentences are split for reading aloud', () => {
  assert.deepEqual(sentences('One. Two! “Three?” Four'), ['One.', 'Two!', '“Three?”', 'Four']);
});
test('braille follows Unified English Braille, uncontracted', () => {
  const b = (t) => toBraille(t).out;
  assert.equal(b('abc'), '⠁⠃⠉');
  assert.equal(b('Hawa'), '⠠⠓⠁⠺⠁');
  assert.equal(b('OK'), '⠠⠠⠕⠅');
  assert.equal(b('26'), '⠼⠃⠋');
  assert.equal(b('2b'), '⠼⠃⠰⠃');
  assert.equal(b('3.5'), '⠼⠉⠲⠑');
  assert.equal(b('Why?'), '⠠⠺⠓⠽⠦');
  assert.equal(b('go on.'), '⠛⠕⠀⠕⠝⠲');
});
test('unknown fields are dropped', () => {
  assert.equal(cleanLesson({ title: 'x', evil: 1, blocks: [] }).evil, undefined);
  assert.throws(() => cleanLesson({ blocks: [{ t: 'script' }] }));
  assert.deepEqual(cleanPrefs({ disability: 'x', size: 1.5 }), { size: 1.5 });
});
test('the whole app stays small enough for a slow connection', () => {
  const assets = loadAssets(path.join(ROOT, 'public'));
  let total = 0;
  for (const [f, a] of assets) if (!f.startsWith('/audio/') && !f.endsWith('.txt')) total += (a.br || a.body).length;
  assert.ok(total < 150 * 1024, `${Math.round(total / 1024)} KB`);
  console.log(`# whole app: ${Math.round(total / 1024)} KB`);
});
