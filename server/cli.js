import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { loadConfig } from './config.js';
import { openDb } from './db.js';
import { hashSecret, checkPassword } from './auth.js';
import { createApp } from './app.js';

const config = loadConfig();
const cmd = process.argv[2];

if (cmd === 'create-admin') {
  let { ADMIN_USERNAME: username, ADMIN_PASSWORD: password } = process.env;
  if (!username || !password) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    username = (await rl.question('Administrator username: ')).trim();
    password = await rl.question('Password (10 characters or more; it shows as you type): ');
    rl.close();
  }
  if (!/^[a-z0-9._-]{3,30}$/i.test(username)) fail('Use 3 to 30 letters or numbers for the username.');
  try { checkPassword(password, username); } catch (e) { fail(e.message); }
  const db = openDb(config.dataDir);
  if (db.get('SELECT 1 FROM users WHERE username=?', username)) fail('That username is taken.');
  db.run("INSERT INTO users(role,username,name,secret,created_at) VALUES ('admin',?,?,?,?)", username, username, await hashSecret(password), Date.now());
  db.close();
  console.log(`Administrator "${username}" is ready.`);
} else if (cmd === 'backup') {
  const dir = path.resolve(process.argv[3] || path.join(config.dataDir, 'backups', new Date().toISOString().replace(/[:.]/g, '-')));
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = openDb(config.dataDir);
  db.raw.prepare('VACUUM INTO ?').run(path.join(dir, 'learn.db')); // Safe while the server is running.
  db.close();
  fs.cpSync(path.join(config.dataDir, 'media'), path.join(dir, 'media'), { recursive: true });
  console.log(`Backup saved in ${dir}`);
} else if (cmd === 'demo') {
  await demo();
} else fail('Commands: create-admin, backup, demo');

function fail(msg) { console.error(msg); process.exit(1); }

// Made-up people and activity, for trying the platform out. Never run on real data.
async function demo() {
  if (process.env.NODE_ENV === 'production') fail('Demo data cannot be added in production.');
  const { db } = createApp(config);
  if (db.get('SELECT 1 FROM users')) { console.log('Demo data is already there.'); return db.close(); }
  const now = Date.now(), DAY = 86400e3;
  const pw = await hashSecret('try-the-demo'), pin = await hashSecret('123456');
  db.tx(() => {
    const school = Number(db.run("INSERT INTO schools(name,county,created_at) VALUES ('Demo Inclusive School','Montserrado',?)", now).lastInsertRowid);
    db.run("INSERT INTO users(role,username,name,secret,created_at) VALUES ('admin','demo-admin','Demo Administrator',?,?)", pw, now);
    const t = Number(db.run("INSERT INTO users(school_id,role,username,name,secret,created_at) VALUES (?,'teacher','demo-teacher','Teacher Kollie',?,?)", school, pw, now).lastInsertRowid);
    const c = Number(db.run("INSERT INTO classes(school_id,teacher_id,name,created_at) VALUES (?,?,'Morning class',?)", school, t, now).lastInsertRowid);
    const lessons = db.all('SELECT id, data FROM lessons ORDER BY rev').map((l) => ({ id: l.id, q: JSON.parse(l.data).blocks.filter((b) => b.t === 'question').length }));
    const tools = [['listen', 'braille', 'magnifier'], ['captions', 'signs'], ['reader', 'timer', 'listen'], ['talk', 'numbers'], ['large-print', 'magnifier'], ['reader', 'numbers']];
    ['Martha', 'Emmanuel', 'Princess', 'Abu', 'Decontee', 'Saah'].forEach((name, i) => {
      const u = Number(db.run("INSERT INTO users(school_id,class_id,role,username,name,grade,secret,created_at) VALUES (?,?,'learner',?,?,?,?,?)",
        school, c, `demo-${name.toLowerCase()}`, name, `Grade ${2 + (i % 3)}`, pin, now).lastInsertRowid);
      const ev = (type, ref, d, correct = 0, total = 0, seconds = 0) => db.run('INSERT INTO events VALUES (?,?,?,?,?,?,?,?)',
        u, crypto.randomUUID(), type, ref, correct, total, seconds, Math.round(now - d * DAY - 3600e3));
      lessons.slice(0, 8 - i).forEach((l, k) => ev('done', l.id, 1 + k * 3.4 + i, Math.max(0, l.q - ((i + k) % 3 === 0)), l.q, 240 + ((i * 97 + k * 61) % 300)));
      tools[i].forEach((tool, k) => { for (let n = 0; n <= 5 - k * 2; n++) ev('tool', tool, 1 + n * 4 + i / 2, 0, 0, 120); });
    });
  });
  db.close();
  console.log('\nDemo accounts\n  Administrator  demo-admin    try-the-demo\n  Teacher        demo-teacher  try-the-demo\n  Learner        demo-martha   123456\n');
}
