import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

// Each entry runs once, in order. Never edit a shipped entry; add a new one.
const MIGRATIONS = [`
  CREATE TABLE meta (key TEXT PRIMARY KEY, value INTEGER NOT NULL);
  INSERT INTO meta VALUES ('rev', 0);

  CREATE TABLE schools (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, county TEXT NOT NULL, created_at INTEGER NOT NULL
  );
  CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    school_id INTEGER REFERENCES schools(id),
    class_id INTEGER REFERENCES classes(id) ON DELETE RESTRICT,
    role TEXT NOT NULL CHECK (role IN ('learner','teacher','admin')),
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    grade TEXT NOT NULL DEFAULT '',
    secret TEXT NOT NULL,
    must_change INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    fails INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER NOT NULL DEFAULT 0,
    prefs TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE classes (
    id INTEGER PRIMARY KEY,
    school_id INTEGER NOT NULL REFERENCES schools(id),
    teacher_id INTEGER NOT NULL REFERENCES users(id),
    name TEXT NOT NULL, created_at INTEGER NOT NULL
  );
  CREATE INDEX users_class ON users(class_id);
  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
  );
  CREATE INDEX sessions_user ON sessions(user_id);

  CREATE TABLE lessons (
    id TEXT PRIMARY KEY,
    owner_id INTEGER REFERENCES users(id),
    school_id INTEGER REFERENCES schools(id),
    title TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('draft','published')),
    share TEXT NOT NULL CHECK (share IN ('school','public')),
    approved INTEGER NOT NULL DEFAULT 0,
    data TEXT NOT NULL,
    rev INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE media (
    id TEXT PRIMARY KEY,
    owner_id INTEGER NOT NULL REFERENCES users(id),
    school_id INTEGER NOT NULL REFERENCES schools(id),
    kind TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL, created_at INTEGER NOT NULL
  );
  CREATE TABLE lesson_media (
    lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    media_id TEXT NOT NULL REFERENCES media(id),
    PRIMARY KEY (lesson_id, media_id)
  );
  CREATE INDEX lesson_media_media ON lesson_media(media_id);
  CREATE TABLE signs (
    id INTEGER PRIMARY KEY,
    owner_id INTEGER NOT NULL REFERENCES users(id),
    school_id INTEGER NOT NULL REFERENCES schools(id),
    word TEXT NOT NULL COLLATE NOCASE,
    how TEXT NOT NULL,
    media_id TEXT NOT NULL REFERENCES media(id),
    share TEXT NOT NULL CHECK (share IN ('school','public')),
    approved INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX signs_media ON signs(media_id);

  CREATE TABLE events (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('open','done','tool')),
    ref TEXT NOT NULL,
    correct INTEGER NOT NULL DEFAULT 0,
    total INTEGER NOT NULL DEFAULT 0,
    seconds INTEGER NOT NULL DEFAULT 0,
    at INTEGER NOT NULL,
    PRIMARY KEY (user_id, id)
  );
  CREATE INDEX events_user_at ON events(user_id, at);
  CREATE TABLE audit (
    id INTEGER PRIMARY KEY, at INTEGER NOT NULL, user_id INTEGER, action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT ''
  );
`];

export function openDb(dataDir) {
  fs.mkdirSync(path.join(dataDir, 'media'), { recursive: true, mode: 0o700 });
  const raw = new DatabaseSync(path.join(dataDir, 'learn.db'));
  raw.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA synchronous=NORMAL;');

  const cache = new Map();
  const prep = (sql) => {
    let s = cache.get(sql);
    if (!s) cache.set(sql, (s = raw.prepare(sql)));
    return s;
  };
  const db = {
    raw,
    get: (sql, ...a) => prep(sql).get(...a),
    all: (sql, ...a) => prep(sql).all(...a),
    run: (sql, ...a) => prep(sql).run(...a),
    // Synchronous only: never await inside fn.
    tx(fn) {
      raw.exec('BEGIN IMMEDIATE');
      try { const r = fn(); raw.exec('COMMIT'); return r; }
      catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
    nextRev: () => prep("UPDATE meta SET value=value+1 WHERE key='rev' RETURNING value").get().value,
    audit: (userId, action, detail = '') =>
      prep('INSERT INTO audit(at,user_id,action,detail) VALUES (?,?,?,?)').run(Date.now(), userId ?? null, action, String(detail)),
    close: () => raw.close(),
  };

  const { user_version: version } = raw.prepare('PRAGMA user_version').get();
  for (let i = version; i < MIGRATIONS.length; i++) {
    db.tx(() => { raw.exec(MIGRATIONS[i]); raw.exec(`PRAGMA user_version=${i + 1}`); });
  }
  return db;
}
