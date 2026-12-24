import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { ROOT } from './config.js';
import { openDb } from './db.js';
import { createAuth, hashSecret, newPin, newPassword, checkPassword } from './auth.js';
import { HttpError, SECURITY_HEADERS, loadAssets, sendAsset, sendJson, readBody, parseRange } from './http.js';
import { cleanLesson, mediaIn, newId, seedLessons } from './lessons.js';
import { classReport, learnerReport, adminReport, reportCsv } from './reports.js';
import { checkLesson, GRADES, COUNTIES } from '../public/js/shared/check.js';

const MB = 1048576;
const MEDIA_LIMIT = { image: 3 * MB, audio: 12 * MB, video: 25 * MB };
const TOOLS = new Set(['listen', 'large-print', 'magnifier', 'braille', 'captions', 'signs', 'talk', 'reader', 'numbers', 'timer']);

const text = (v, max, what) => {
  const s = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  if (!s) throw new HttpError(400, `${what} is missing.`);
  if (s.length > max) throw new HttpError(400, `${what} is too long. Use ${max} letters or fewer.`);
  return s;
};
const int = (v) => { const n = Number(v); if (!Number.isSafeInteger(n)) throw new HttpError(404, 'Not found.'); return n; };

export function cleanPrefs(p) {
  const o = {};
  if (!p || typeof p !== 'object') return o;
  if ([1, 1.25, 1.5, 2].includes(p.size)) o.size = p.size;
  if (['light', 'soft', 'dark', 'contrast'].includes(p.theme)) o.theme = p.theme;
  if ([0.6, 0.8, 1, 1.25, 1.5].includes(p.rate)) o.rate = p.rate;
  for (const k of ['spacing', 'ruler', 'steps', 'calm', 'saveData', 'speakButtons', 'signs']) if (typeof p[k] === 'boolean') o[k] = p[k];
  return o;
}

// The file's own bytes decide its type; the name and header sent are ignored.
function sniff(buf, kind) {
  const hex = buf.subarray(0, 4).toString('hex'), at4 = buf.toString('latin1', 4, 8), at8 = buf.toString('latin1', 8, 12);
  if (kind === 'image') {
    if (hex.startsWith('ffd8ff')) return 'image/jpeg';
    if (hex === '89504e47') return 'image/png';
    if (hex === '52494646' && at8 === 'WEBP') return 'image/webp';
  } else {
    if (hex === '1a45dfa3') return `${kind}/webm`;
    if (at4 === 'ftyp') return `${kind}/mp4`;
    if (hex === '4f676753') return `${kind}/ogg`;
    if (kind === 'audio') {
      if (hex.startsWith('494433') || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return 'audio/mpeg';
      if (hex === '52494646' && at8 === 'WAVE') return 'audio/wav';
    }
  }
  throw new HttpError(415, { image: 'Use a JPG, PNG or WebP picture.', audio: 'Use an MP3, M4A, OGG, WebM or WAV recording.', video: 'Use an MP4 or WebM video.' }[kind]);
}

export function createApp(config) {
  const db = openDb(config.dataDir);
  const auth = createAuth(db, config);
  const publicDir = path.join(ROOT, 'public');
  const mediaPath = (id) => path.join(config.dataDir, 'media', id);
  let assets = loadAssets(publicDir);
  seedLessons(db, JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'lessons.json'), 'utf8')));

  // Files uploaded but never saved into a lesson or sign are cleared after two days.
  for (const m of db.all(`SELECT id FROM media WHERE created_at<? AND id NOT IN (SELECT media_id FROM lesson_media)
      AND id NOT IN (SELECT media_id FROM signs)`, Date.now() - 2 * 86400e3)) {
    db.run('DELETE FROM media WHERE id=?', m.id);
    fs.rmSync(mediaPath(m.id), { force: true });
  }

  const publicUser = (u) => ({
    id: u.id, name: u.name, username: u.username, role: u.role, grade: u.grade, mustChange: !!u.must_change,
    school: u.school_id ? db.get('SELECT name FROM schools WHERE id=?', u.school_id).name : null,
    prefs: JSON.parse(u.prefs),
  });
  const lessonOut = (l) => ({ ...JSON.parse(l.data), id: l.id, rev: l.rev, schoolOnly: !(l.share === 'public' && l.approved) });
  const lessonMine = (l) => ({ ...lessonOut(l), status: l.status, share: l.share, approved: !!l.approved, updatedAt: l.updated_at });

  const ownClass = (user, id) => {
    const c = db.get('SELECT * FROM classes WHERE id=? AND teacher_id=?', int(id), user.id);
    if (!c) throw new HttpError(404, 'That class was not found.');
    return c;
  };
  const ownLearner = (user, id) => {
    const l = db.get(`SELECT u.* FROM users u JOIN classes c ON c.id=u.class_id
      WHERE u.id=? AND u.role='learner' AND c.teacher_id=?`, int(id), user.id);
    if (!l) throw new HttpError(404, 'That learner was not found.');
    return l;
  };
  const ownLesson = (user, id) => {
    const l = db.get('SELECT * FROM lessons WHERE id=? AND owner_id=?', id, user.id);
    if (!l) throw new HttpError(404, 'That lesson was not found.');
    return l;
  };
  const schoolMedia = (user, id, kind) => {
    const m = db.get('SELECT * FROM media WHERE id=? AND school_id=?', String(id), user.school_id);
    if (!m || (kind && m.kind !== kind)) throw new HttpError(400, 'A file in this lesson is missing. Add it again.');
    return m;
  };
  const unusedMedia = (ids) => {
    for (const id of ids) {
      if (db.get('SELECT 1 FROM lesson_media WHERE media_id=?1 UNION SELECT 1 FROM signs WHERE media_id=?1', id)) continue;
      db.run('DELETE FROM media WHERE id=?', id);
      fs.rm(mediaPath(id), { force: true }, () => {});
    }
  };
  const makeUsername = (name) => {
    const base = name.normalize('NFD').toLowerCase().split(/\s+/)[0].replace(/[^a-z]/g, '').slice(0, 14) || 'learner';
    for (let tries = 0; ; tries++) {
      const u = base + crypto.randomInt(10, tries < 20 ? 100 : 100000);
      if (!db.get('SELECT 1 FROM users WHERE username=?', u)) return u;
    }
  };
  const canSeeMedia = (user, m) => !!(user && (user.role === 'admin' || user.school_id === m.school_id)) || !!db.get(`
    SELECT 1 FROM lesson_media x JOIN lessons l ON l.id=x.lesson_id
      WHERE x.media_id=?1 AND l.status='published' AND l.share='public' AND l.approved=1
    UNION SELECT 1 FROM signs WHERE media_id=?1 AND share='public' AND approved=1`, m.id);
  const reportDays = (q) => ([7, 30, 90].includes(Number(q.get('days'))) ? Number(q.get('days')) : 30);

  const routes = [];
  // who: null = anyone, 'any' = signed in, or one role.
  const route = (method, pattern, who, handler, opts = {}) => routes.push({
    method, who, handler, ...opts,
    re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[A-Za-z0-9_-]+)') + '$'),
  });

  /* ---------- Account ---------- */
  route('GET', '/api/me', null, ({ user }) => ({ user: user && publicUser(user) }), { early: true });
  route('POST', '/api/login', null, async ({ body, ip, res }) => {
    const user = await auth.login(body.username, body.secret, ip);
    res.setHeader('Set-Cookie', auth.startSession(user));
    return { user: publicUser(user) };
  }, { early: true });
  route('POST', '/api/logout', null, ({ token, res }) => { res.setHeader('Set-Cookie', auth.endSession(token)); return { ok: true }; }, { early: true });
  route('POST', '/api/password', 'any', async ({ user, body, res }) => {
    if (user.role === 'learner') throw new HttpError(403, 'Ask your teacher for a new PIN.');
    checkPassword(body.next, user.username);
    if (typeof body.current !== 'string' || !(await auth.verify(body.current, user.secret))) throw new HttpError(400, 'Your old password is not right.');
    if (body.next === body.current) throw new HttpError(400, 'Choose a password different from the old one.');
    const secret = await hashSecret(body.next);
    db.run('UPDATE users SET secret=?, must_change=0 WHERE id=?', secret, user.id);
    auth.endAllSessions(user.id);
    db.audit(user.id, 'password_changed');
    res.setHeader('Set-Cookie', auth.startSession(user));
    return { user: publicUser({ ...user, must_change: 0 }) };
  }, { early: true });
  route('PUT', '/api/me/prefs', 'any', ({ user, body }) => {
    db.run('UPDATE users SET prefs=? WHERE id=?', JSON.stringify(cleanPrefs(body)), user.id);
    return { ok: true };
  });

  /* ---------- Learning ---------- */
  // Sends only what changed since the caller's last visit, plus the ids still
  // visible, so a returning phone downloads almost nothing.
  route('GET', '/api/lessons', null, ({ user, query }) => {
    const since = Number(query.get('since')) || 0;
    const rows = db.all(`SELECT * FROM lessons WHERE status='published' AND ((share='public' AND approved=1) OR school_id=?) ORDER BY rev`, user?.school_id ?? -1);
    return {
      rev: db.get("SELECT value FROM meta WHERE key='rev'").value,
      ids: rows.map((l) => l.id),
      lessons: rows.filter((l) => l.rev > since).map(lessonOut),
    };
  });
  route('GET', '/api/signs', null, ({ user }) => ({
    signs: db.all(`SELECT id, word, how, media_id AS media, owner_id=?1 AS mine, share, approved FROM signs
      WHERE (share='public' AND approved=1) OR school_id=?2 ORDER BY word`, user?.id ?? -1, user?.school_id ?? -1),
  }));
  route('POST', '/api/events', 'any', ({ user, body }) => {
    const list = Array.isArray(body.events) ? body.events.slice(0, 200) : [];
    const now = Date.now(), saved = [];
    const num = (v, max) => Math.min(max, Math.max(0, Math.round(Number(v) || 0)));
    db.tx(() => {
      for (const e of list) {
        if (!e || typeof e.id !== 'string' || !/^[A-Za-z0-9-]{8,40}$/.test(e.id)) continue;
        saved.push(e.id); // Bad events are acknowledged too, so a phone never resends them forever.
        const known = e.type === 'tool' ? TOOLS.has(e.ref)
          : (e.type === 'open' || e.type === 'done') && typeof e.ref === 'string' && db.get('SELECT 1 FROM lessons WHERE id=?', e.ref);
        if (!known) continue;
        const total = num(e.total, 60), at = Number(e.at);
        db.run('INSERT OR IGNORE INTO events(user_id,id,type,ref,correct,total,seconds,at) VALUES (?,?,?,?,?,?,?,?)',
          user.id, e.id, e.type, e.ref, Math.min(total, num(e.correct, 60)), total, num(e.seconds, 7200),
          at > now - 365 * 86400e3 && at <= now ? Math.round(at) : now); // Cheap phones often have a wrong clock.
      }
    });
    return { saved };
  });
  route('GET', '/api/me/progress', 'any', ({ user }) => learnerReport(db, user.id));

  /* ---------- Teachers: classes and learners ---------- */
  route('GET', '/api/classes', 'teacher', ({ user }) => ({
    classes: db.all(`SELECT c.id, c.name, (SELECT COUNT(*) FROM users WHERE class_id=c.id AND active=1) AS learners
      FROM classes c WHERE c.teacher_id=? ORDER BY c.name`, user.id),
  }));
  route('POST', '/api/classes', 'teacher', ({ user, body }) => ({
    id: Number(db.run('INSERT INTO classes(school_id,teacher_id,name,created_at) VALUES (?,?,?,?)',
      user.school_id, user.id, text(body.name, 60, 'The class name'), Date.now()).lastInsertRowid),
  }));
  route('DELETE', '/api/classes/:id', 'teacher', ({ user, params }) => {
    const c = ownClass(user, params.id);
    if (db.get('SELECT 1 FROM users WHERE class_id=?', c.id)) throw new HttpError(409, 'Remove the learners from this class first.');
    db.run('DELETE FROM classes WHERE id=?', c.id);
    return { ok: true };
  });
  route('GET', '/api/classes/:id/learners', 'teacher', ({ user, params }) => ({
    learners: db.all(`SELECT id, name, username, grade FROM users WHERE class_id=? AND active=1 ORDER BY name COLLATE NOCASE`, ownClass(user, params.id).id),
  }));
  route('POST', '/api/classes/:id/learners', 'teacher', async ({ user, params, body }) => {
    const c = ownClass(user, params.id);
    const names = (Array.isArray(body.names) ? body.names : []).map((n) => text(n, 60, 'A learner name'));
    if (!names.length || names.length > 40) throw new HttpError(400, 'Add between 1 and 40 learners at a time.');
    const grade = typeof body.grade === 'string' ? body.grade.trim().slice(0, 30) : '';
    const made = [];
    for (const name of names) { const pin = newPin(); made.push({ name, pin, secret: await hashSecret(pin) }); }
    db.tx(() => {
      for (const m of made) {
        m.username = makeUsername(m.name);
        m.id = Number(db.run(`INSERT INTO users(school_id,class_id,role,username,name,grade,secret,created_at) VALUES (?,?,'learner',?,?,?,?,?)`,
          user.school_id, c.id, m.username, m.name, grade, m.secret, Date.now()).lastInsertRowid);
        db.audit(user.id, 'learner_created', m.id);
      }
    });
    return { learners: made.map(({ secret, ...m }) => m) };
  });
  route('POST', '/api/learners/:id/pin', 'teacher', async ({ user, params }) => {
    const l = ownLearner(user, params.id);
    const pin = newPin(), secret = await hashSecret(pin);
    db.run('UPDATE users SET secret=?, fails=0, locked_until=0 WHERE id=?', secret, l.id);
    auth.endAllSessions(l.id);
    db.audit(user.id, 'pin_reset', l.id);
    return { learners: [{ id: l.id, name: l.name, username: l.username, pin }] };
  });
  route('GET', '/api/learners/:id', 'teacher', ({ user, params }) => {
    const l = ownLearner(user, params.id);
    return { learner: { id: l.id, name: l.name, username: l.username, grade: l.grade, classId: l.class_id }, ...learnerReport(db, l.id) };
  });
  route('DELETE', '/api/learners/:id', 'teacher', ({ user, params }) => {
    const l = ownLearner(user, params.id);
    db.run('DELETE FROM users WHERE id=?', l.id); // Sessions and progress go too.
    db.audit(user.id, 'learner_deleted', l.id);
    return { ok: true };
  });
  route('GET', '/api/classes/:id/report', 'teacher', ({ user, params, query }) => {
    const c = ownClass(user, params.id);
    return { class: { id: c.id, name: c.name }, ...classReport(db, c.id, reportDays(query)) };
  });
  route('GET', '/api/classes/:id/report-csv', 'teacher', ({ user, params, query, res }) => {
    const c = ownClass(user, params.id);
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="class-report-${c.id}.csv"` });
    res.end(reportCsv(classReport(db, c.id, reportDays(query))));
  });

  /* ---------- Teachers: lessons, media, signs ---------- */
  route('GET', '/api/teach/lessons', 'teacher', ({ user }) => ({
    lessons: db.all('SELECT * FROM lessons WHERE owner_id=? ORDER BY updated_at DESC', user.id).map(lessonMine),
  }));
  route('GET', '/api/teach/lessons/:id', 'teacher', ({ user, params }) => ({ lesson: lessonMine(ownLesson(user, params.id)) }));
  const saveLesson = ({ user, params, body }) => {
    const old = params.id ? ownLesson(user, params.id) : null;
    const lesson = cleanLesson(body);
    const publish = body.status === 'published';
    const { must } = checkLesson(lesson);
    if (publish && must.length) throw new HttpError(422, 'Fix these before you publish.', { must });
    const share = body.share === 'public' ? 'public' : 'school';
    if (lesson.audio) schoolMedia(user, lesson.audio, 'audio');
    lesson.blocks.forEach((b) => { if (b.media) schoolMedia(user, b.media, b.t); });
    const id = old?.id ?? newId(), used = mediaIn(lesson), data = JSON.stringify(lesson);
    const same = old && old.data === data && old.share === share;
    const before = old ? db.all('SELECT media_id FROM lesson_media WHERE lesson_id=?', id).map((r) => r.media_id) : [];
    db.tx(() => {
      // Any change to a lesson shared with all of Liberia must be reviewed again.
      db.run(`INSERT INTO lessons(id,owner_id,school_id,title,status,share,approved,data,rev,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET title=excluded.title,status=excluded.status,share=excluded.share,approved=excluded.approved,
          data=excluded.data,rev=excluded.rev,updated_at=excluded.updated_at`,
        id, user.id, user.school_id, lesson.title || 'Lesson with no title', publish ? 'published' : 'draft', share,
        same && old.approved ? 1 : 0, data, db.nextRev(), Date.now());
      db.run('DELETE FROM lesson_media WHERE lesson_id=?', id);
      for (const m of used) db.run('INSERT INTO lesson_media VALUES (?,?)', id, m);
    });
    unusedMedia(before.filter((m) => !used.includes(m)));
    return { lesson: lessonMine(ownLesson(user, id)) };
  };
  route('POST', '/api/teach/lessons', 'teacher', saveLesson);
  route('PUT', '/api/teach/lessons/:id', 'teacher', saveLesson);
  route('DELETE', '/api/teach/lessons/:id', 'teacher', ({ user, params }) => {
    const l = ownLesson(user, params.id);
    const used = db.all('SELECT media_id FROM lesson_media WHERE lesson_id=?', l.id).map((r) => r.media_id);
    db.run('DELETE FROM lessons WHERE id=?', l.id);
    unusedMedia(used);
    return { ok: true };
  });
  route('POST', '/api/media/:kind', 'teacher', async ({ req, user, params }) => {
    const limit = MEDIA_LIMIT[params.kind];
    if (!limit) throw new HttpError(404, 'Not found.');
    const buf = await readBody(req, limit);
    const mime = sniff(buf, params.kind);
    const used = db.get('SELECT COALESCE(SUM(bytes),0) AS n FROM media WHERE school_id=?', user.school_id).n;
    if (used + buf.length > config.schoolQuotaBytes) throw new HttpError(413, 'Your school has used all its storage. Remove old videos first.');
    const id = newId();
    await fs.promises.writeFile(mediaPath(id), buf, { mode: 0o600 });
    db.run('INSERT INTO media VALUES (?,?,?,?,?,?,?)', id, user.id, user.school_id, params.kind, mime, buf.length, Date.now());
    return { id, bytes: buf.length };
  }, { raw: true });
  route('POST', '/api/signs', 'teacher', ({ user, body }) => {
    const m = schoolMedia(user, body.media, 'video');
    return { id: Number(db.run('INSERT INTO signs(owner_id,school_id,word,how,media_id,share,created_at) VALUES (?,?,?,?,?,?,?)', user.id, user.school_id,
      text(body.word, 60, 'The word'), text(body.how, 400, 'The description of the sign'), m.id, body.share === 'public' ? 'public' : 'school', Date.now()).lastInsertRowid) };
  });
  route('DELETE', '/api/signs/:id', 'teacher', ({ user, params }) => {
    const s = db.get('SELECT * FROM signs WHERE id=? AND owner_id=?', int(params.id), user.id);
    if (!s) throw new HttpError(404, 'That sign was not found.');
    db.run('DELETE FROM signs WHERE id=?', s.id);
    unusedMedia([s.media_id]);
    return { ok: true };
  });

  /* ---------- Administrators ---------- */
  route('GET', '/api/admin/overview', 'admin', ({ query }) => ({
    ...adminReport(db, reportDays(query)),
    teachers: db.all(`SELECT id, name, username, active, school_id AS schoolId FROM users WHERE role='teacher' ORDER BY name COLLATE NOCASE`),
    pendingLessons: db.all(`SELECT l.*, s.name AS school FROM lessons l JOIN schools s ON s.id=l.school_id
      WHERE l.status='published' AND l.share='public' AND l.approved=0 ORDER BY l.updated_at`).map((l) => ({ ...lessonOut(l), school: l.school })),
    pendingSigns: db.all(`SELECT g.id, g.word, g.how, g.media_id AS media, s.name AS school FROM signs g JOIN schools s ON s.id=g.school_id
      WHERE g.share='public' AND g.approved=0 ORDER BY g.created_at`),
  }));
  route('POST', '/api/admin/schools', 'admin', ({ user, body }) => {
    if (!COUNTIES.includes(body.county)) throw new HttpError(400, 'Choose a county.');
    const id = Number(db.run('INSERT INTO schools(name,county,created_at) VALUES (?,?,?)', text(body.name, 100, 'The school name'), body.county, Date.now()).lastInsertRowid);
    db.audit(user.id, 'school_created', id);
    return { id };
  });
  route('POST', '/api/admin/teachers', 'admin', async ({ user, body }) => {
    const name = text(body.name, 60, 'The teacher’s name');
    const school = db.get('SELECT id FROM schools WHERE id=?', int(body.schoolId));
    if (!school) throw new HttpError(400, 'Choose a school.');
    const password = newPassword(), secret = await hashSecret(password), username = makeUsername(name);
    const id = Number(db.run(`INSERT INTO users(school_id,role,username,name,secret,must_change,created_at) VALUES (?,'teacher',?,?,?,1,?)`,
      school.id, username, name, secret, Date.now()).lastInsertRowid);
    db.audit(user.id, 'teacher_created', id);
    return { name, username, password };
  });
  const teacher = (id) => {
    const t = db.get("SELECT * FROM users WHERE id=? AND role='teacher'", int(id));
    if (!t) throw new HttpError(404, 'That teacher was not found.');
    return t;
  };
  route('POST', '/api/admin/teachers/:id/password', 'admin', async ({ user, params }) => {
    const t = teacher(params.id), password = newPassword(), secret = await hashSecret(password);
    db.run('UPDATE users SET secret=?, must_change=1, fails=0, locked_until=0 WHERE id=?', secret, t.id);
    auth.endAllSessions(t.id);
    db.audit(user.id, 'teacher_password_reset', t.id);
    return { name: t.name, username: t.username, password };
  });
  route('POST', '/api/admin/teachers/:id/active', 'admin', ({ user, params, body }) => {
    const t = teacher(params.id), on = body.active === true ? 1 : 0;
    db.run('UPDATE users SET active=? WHERE id=?', on, t.id);
    if (!on) auth.endAllSessions(t.id);
    db.audit(user.id, on ? 'teacher_enabled' : 'teacher_disabled', t.id);
    return { ok: true };
  });
  route('POST', '/api/admin/review/:what/:id', 'admin', ({ user, params, body }) => {
    const table = { lesson: 'lessons', sign: 'signs' }[params.what];
    if (!table) throw new HttpError(404, 'Not found.');
    const id = table === 'signs' ? int(params.id) : params.id, ok = body.approve === true;
    db.tx(() => {
      const r = db.run(ok ? `UPDATE ${table} SET approved=1 WHERE id=? AND share='public'` : `UPDATE ${table} SET share='school', approved=0 WHERE id=?`, id);
      if (!r.changes) throw new HttpError(404, 'That item was not found.');
      if (table === 'lessons') db.run('UPDATE lessons SET rev=? WHERE id=?', db.nextRev(), id);
      db.audit(user.id, `${params.what}_${ok ? 'approved' : 'declined'}`, id);
    });
    return { ok: true };
  });

  /* ---------- Request handling ---------- */
  function sendMedia(req, res, user, id) {
    const m = db.get('SELECT * FROM media WHERE id=?', id);
    if (!m || !canSeeMedia(user, m)) throw new HttpError(404, 'Not found.');
    const r = parseRange(req.headers.range, m.bytes);
    res.writeHead(r ? 206 : 200, {
      'Content-Type': m.mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-cache',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Content-Length': r ? r.end - r.start + 1 : m.bytes,
      ...(r && { 'Content-Range': `bytes ${r.start}-${r.end}/${m.bytes}` }),
    });
    if (req.method === 'HEAD') return res.end();
    pipeline(fs.createReadStream(mediaPath(id), r || {}), res, () => {});
  }

  function clientIp(req) {
    if (config.trustProxy) {
      const last = (req.headers['x-forwarded-for'] || '').split(',').pop().trim();
      if (last) return last;
    }
    return req.socket.remoteAddress;
  }

  async function handle(req, res) {
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
    if (config.secureCookies) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    const url = new URL(req.url, 'http://x');
    const p = url.pathname, read = req.method === 'GET' || req.method === 'HEAD';

    if (p === '/healthz') return sendJson(req, res, 200, { ok: true });
    if (!p.startsWith('/api/')) {
      if (!read) throw new HttpError(405, 'Not allowed.');
      const m = /^\/media\/([A-Za-z0-9_-]{22})$/.exec(p);
      if (m) return sendMedia(req, res, auth.userFor(auth.cookieToken(req)), m[1]);
      if (config.dev) assets = loadAssets(publicDir);
      const asset = assets.get(p === '/' ? '/index.html' : p);
      if (asset) return sendAsset(req, res, asset);
      if (/\.\w+$/.test(p) || p.startsWith('/media/')) throw new HttpError(404, 'Not found.');
      return sendAsset(req, res, assets.get('/index.html')); // The app shows the right screen.
    }

    let found = null, params, wrongMethod = false;
    for (const r of routes) {
      const m = r.re.exec(p);
      if (!m) continue;
      if (r.method !== req.method) { wrongMethod = true; continue; }
      found = r; params = { ...m.groups }; break;
    }
    if (!found) throw new HttpError(wrongMethod ? 405 : 404, 'Not found.');

    // Other sites cannot send this header without permission, which we never give.
    if (!read && req.headers['x-learn'] !== '1') throw new HttpError(403, 'Not allowed.');
    const token = auth.cookieToken(req), user = auth.userFor(token);
    if (found.who) {
      if (!user) throw new HttpError(401, 'Please sign in.');
      if (found.who !== 'any' && found.who !== user.role) throw new HttpError(403, 'Your account cannot do that.');
    }
    if (user?.must_change && !found.early) throw new HttpError(403, 'Choose your own password first.');

    let body = {};
    if (!read && !found.raw) {
      const buf = await readBody(req, MB);
      if (buf.length) {
        try { body = JSON.parse(buf.toString('utf8')); } catch { throw new HttpError(400, 'The message could not be read.'); }
        if (!body || typeof body !== 'object') throw new HttpError(400, 'The message could not be read.');
      }
    }
    const out = await found.handler({ req, res, user, token, params, query: url.searchParams, body, ip: clientIp(req) });
    if (!res.headersSent) sendJson(req, res, 200, out);
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      if (!(e instanceof HttpError)) console.error(req.method, req.url.split('?')[0], e);
      if (res.headersSent) return res.destroy();
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 413) res.setHeader('Connection', 'close');
      sendJson(req, res, status, { error: status === 500 ? 'Something went wrong on our side. Try again soon.' : e.message, ...e.extra });
    });
  });
  // Uploads over 2G are slow but legitimate.
  server.requestTimeout = 15 * 60e3;
  return { server, db };
}
