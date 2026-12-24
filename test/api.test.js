import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { loadConfig } from '../server/config.js';
import { hashSecret } from '../server/auth.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'learn-'));
const { server, db } = createApp({ ...loadConfig({}), dataDir: dir });
let base;
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60)]);
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(96, 7)]);

function client() {
  let cookie = '';
  const call = async (method, p, body, { headers = {}, raw } = {}) => {
    const res = await fetch(base + p, { method, headers: { 'X-Learn': '1', cookie, ...headers }, body: raw ? body : body && JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data, headers: res.headers };
  };
  return { call, get: (p, o) => call('GET', p, null, o), post: (p, b, o) => call('POST', p, b ?? {}, o), put: (p, b) => call('PUT', p, b), del: (p) => call('DELETE', p),
    login: (username, secret) => call('POST', '/api/login', { username, secret }) };
}
const good = (extra = {}) => ({ title: 'Test lesson', summary: 'Read it.', subject: 'Reading', language: 'en', status: 'published', share: 'school', blocks: [{ t: 'text', text: 'Hello there.' }], ...extra });

const admin = client(), t1 = client(), t2 = client(), kid = client(), guest = client();
let class1, kidInfo;

before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  db.run("INSERT INTO users(role,username,name,secret,created_at) VALUES ('admin','boss','Boss',?,1)", await hashSecret('correct horse'));
  assert.equal((await admin.login('boss', 'correct horse')).status, 200);
  for (const [t, name, county] of [[t1, 'School One', 'Bong'], [t2, 'School Two', 'Lofa']]) {
    const { data: s } = await admin.post('/api/admin/schools', { name, county });
    const { data: n } = await admin.post('/api/admin/teachers', { name: 'Teacher ' + name, schoolId: s.id });
    const first = await t.login(n.username, n.password);
    assert.equal(first.data.user.mustChange, true);
    assert.equal((await t.get('/api/classes')).status, 403, 'nothing works until the password is changed');
    assert.equal((await t.post('/api/password', { current: n.password, next: 'short' })).status, 400);
    assert.equal((await t.post('/api/password', { current: n.password, next: 'rice farm river goat' })).status, 200);
  }
  class1 = (await t1.post('/api/classes', { name: 'Morning' })).data.id;
  kidInfo = (await t1.post(`/api/classes/${class1}/learners`, { names: ['=HYPERLINK("x")', 'Hawa'], grade: '2' })).data.learners[1];
  assert.match(kidInfo.pin, /^\d{6}$/);
  assert.equal((await kid.login(kidInfo.username, kidInfo.pin)).status, 200);
});
after(() => { server.close(); server.closeAllConnections(); db.close(); fs.rmSync(dir, { recursive: true }); });

test('visitors can learn without an account', async () => {
  const { data } = await guest.get('/api/lessons');
  assert.ok(data.lessons.length >= 10);
  const again = await guest.get(`/api/lessons?since=${data.rev}`);
  assert.equal(again.data.lessons.length, 0, 'a returning phone downloads nothing new');
  assert.equal(again.data.ids.length, data.ids.length);
  assert.equal((await guest.get('/api/me')).data.user, null);
});

test('roles are enforced', async () => {
  for (const [c, p, s] of [[guest, '/api/classes', 401], [kid, '/api/classes', 403], [kid, '/api/admin/overview', 403], [t1, '/api/admin/overview', 403], [admin, `/api/classes/${class1}/report`, 403]]) assert.equal((await c.get(p)).status, s, p);
});

test('a teacher cannot reach another teacher’s learners or lessons', async () => {
  for (const p of [`/api/classes/${class1}/learners`, `/api/classes/${class1}/report`, `/api/classes/${class1}/report-csv`, `/api/learners/${kidInfo.id}`]) assert.equal((await t2.get(p)).status, 404, p);
  assert.equal((await t2.post(`/api/learners/${kidInfo.id}/pin`)).status, 404);
  assert.equal((await t2.del(`/api/learners/${kidInfo.id}`)).status, 404);
  const { data } = await t1.post('/api/teach/lessons', good());
  assert.equal((await t2.put(`/api/teach/lessons/${data.lesson.id}`, good({ title: 'Taken' }))).status, 404);
  assert.equal((await t2.del(`/api/teach/lessons/${data.lesson.id}`)).status, 404);
});

test('requests from other sites are refused', async () => {
  const r = await fetch(base + '/api/login', { method: 'POST', body: '{}' });
  assert.equal(r.status, 403);
  const page = await fetch(base + '/');
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'/);
  assert.doesNotMatch(page.headers.get('content-security-policy'), /unsafe/);
});

test('session cookies are locked down and secrets are hashed', async () => {
  const c = client(), r = await c.login(kidInfo.username, kidInfo.pin);
  assert.match(r.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
  assert.doesNotMatch(JSON.stringify(r.data), /scrypt|secret/);
  assert.match(db.get('SELECT secret FROM users WHERE id=?', kidInfo.id).secret, /^scrypt\$/);
  const token = r.headers.get('set-cookie').split(/[=;]/)[1];
  assert.equal(db.get('SELECT 1 FROM sessions WHERE token_hash=?', token), undefined, 'the database never holds a usable token');
  await c.post('/api/logout');
  assert.equal((await fetch(base + '/api/me/progress', { headers: { cookie: `sid=${token}` } })).status, 401);
});

test('guessing a PIN locks the account, even in parallel, and a new PIN unlocks it', async () => {
  const [l] = (await t1.post(`/api/classes/${class1}/learners`, { names: ['Lock Test'] })).data.learners, c = client();
  const wrong = l.pin === '000000' ? '111111' : '000000';
  const tries = await Promise.all(Array.from({ length: 12 }, () => c.login(l.username, wrong)));
  assert.ok(tries.every((r) => r.status === 401 || r.status === 429));
  assert.equal((await c.login(l.username, l.pin)).status, 429, 'the right PIN is refused while locked');
  const fresh = (await t1.post(`/api/learners/${l.id}/pin`)).data.learners[0];
  assert.equal((await c.login(l.username, fresh.pin)).status, 200);
});

test('publishing requires an accessible lesson; drafts do not', async () => {
  const { data: m } = await t1.post('/api/media/image', JPG, { raw: true });
  const bad = good({ blocks: [{ t: 'image', media: m.id, alt: '' }] });
  const r = await t1.post('/api/teach/lessons', bad);
  assert.equal(r.status, 422);
  assert.match(r.data.must[0].text, /describe the picture/);
  assert.equal((await t1.post('/api/teach/lessons', { ...bad, status: 'draft' })).status, 200);
});

test('school lessons stay in the school; public ones need approval, and again after a change', async () => {
  const { data: m } = await t1.post('/api/media/video', WEBM, { raw: true });
  const body = good({ title: 'Our signs', share: 'public', blocks: [{ t: 'video', media: m.id, transcript: 'Hello.' }] });
  const { id } = (await t1.post('/api/teach/lessons', body)).data.lesson;
  const sees = async (c) => (await c.get('/api/lessons')).data.ids.includes(id);
  const opens = async (c) => (await c.get(`/media/${m.id}`)).status;
  assert.deepEqual([await sees(kid), await sees(t2), await sees(guest)], [true, false, false]);
  assert.deepEqual([await opens(kid), await opens(t2), await opens(guest)], [200, 404, 404]);
  assert.equal((await admin.get('/api/admin/overview')).data.pendingLessons.length, 1);
  await admin.post(`/api/admin/review/lesson/${id}`, { approve: true });
  assert.deepEqual([await sees(guest), await opens(guest)], [true, 200]);
  const part = await guest.get(`/media/${m.id}`, { headers: { range: 'bytes=0-9' } });
  assert.equal(part.status, 206); assert.equal(part.headers.get('content-range'), 'bytes 0-9/100');
  await t1.put(`/api/teach/lessons/${id}`, { ...body, title: 'Changed' });
  assert.deepEqual([await sees(guest), await opens(guest), await sees(kid)], [false, 404, true]);
  await t1.del(`/api/teach/lessons/${id}`);
  assert.equal(await opens(t1), 404, 'deleting a lesson deletes its files');
});

test('a teacher cannot publish another school’s private file', async () => {
  const { data: m } = await t1.post('/api/media/image', JPG, { raw: true });
  assert.equal((await t2.post('/api/teach/lessons', good({ share: 'public', blocks: [{ t: 'image', media: m.id, alt: 'x' }] }))).status, 400);
});

test('uploads are checked by content, not by name', async () => {
  assert.equal((await t1.post('/api/media/image', '<svg onload=alert(1)>', { raw: true, headers: { 'content-type': 'image/png' } })).status, 415);
  assert.equal((await t1.post('/api/media/image', Buffer.concat([JPG, Buffer.alloc(4 * 1048576)]), { raw: true })).status, 413);
  assert.equal((await kid.post('/api/media/image', JPG, { raw: true })).status, 403);
});

test('progress sent twice counts once, and reports add up', async () => {
  const now = Date.now(), e = (id, x) => ({ id, type: 'done', ref: 'market-math', at: now - 1000, correct: 2, total: 3, seconds: 120, ...x });
  const events = [e('event-0001'), e('event-0002', { correct: 99, total: 3, seconds: 1e9 }), e('event-0003', { type: 'tool', ref: 'braille', correct: 0, total: 0, seconds: 30 }), e('event-0004', { ref: 'no-such-lesson' }), e('event-0005', { type: 'open', at: now + 1e12, total: 0 })];
  for (let i = 0; i < 2; i++) assert.equal((await kid.post('/api/events', { events })).data.saved.length, 5);
  const { data: r } = await t1.get(`/api/classes/${class1}/report?days=7`), l = r.learners.find((x) => x.id === kidInfo.id);
  assert.deepEqual([l.lessons, l.correct, l.total, l.seconds], [1, 5, 6, 120 + 7200 + 30 + 120]);
  assert.equal(r.weeks.reduce((n, w) => n + w.seconds, 0), l.seconds);
  assert.deepEqual(r.tools.map((t) => ({ ...t })), [{ tool: 'braille', uses: 1, learners: 1 }]);
  assert.equal((await kid.get('/api/me/progress')).data.lessons[0].best, 100);
  const csv = (await t1.get(`/api/classes/${class1}/report-csv`)).data;
  assert.match(csv, /"'=HYPERLINK/, 'names cannot run as spreadsheet formulas');
  const all = JSON.stringify((await admin.get('/api/admin/overview')).data);
  assert.ok(!all.includes('Hawa'), 'administrators never see learner names');
});

test('settings are saved to the account and cleaned', async () => {
  await kid.put('/api/me/prefs', { size: 2, theme: 'dark', diagnosis: 'x', rate: 99 });
  assert.deepEqual((await kid.get('/api/me')).data.user.prefs, { size: 2, theme: 'dark' });
});

test('turning a teacher off ends their session; deleting a learner removes progress', async () => {
  const id = db.get("SELECT id FROM users WHERE name='Teacher School Two'").id;
  await admin.post(`/api/admin/teachers/${id}/active`, { active: false });
  assert.equal((await t2.get('/api/classes')).status, 401);
  await t1.del(`/api/learners/${kidInfo.id}`);
  assert.equal((await kid.get('/api/me')).data.user, null);
  assert.equal(db.get('SELECT COUNT(*) AS n FROM events WHERE user_id=?', kidInfo.id).n, 0);
});

test('bad input never causes a server error', async () => {
  for (const b of [{ blocks: [null] }, { blocks: 'x' }, { blocks: [{ t: 'question', options: 5 }] }, { title: { a: 1 } }]) assert.ok((await t1.post('/api/teach/lessons', { ...good(), ...b })).status < 500);
  for (const p of ['/api/classes/abc/report', '/api/nope', '/media/../learn.db', '/%2e%2e/package.json']) assert.ok((await t1.get(p)).status < 500);
  assert.equal((await t1.call('POST', '/api/classes', '{bad', { raw: true })).status, 400);
});
