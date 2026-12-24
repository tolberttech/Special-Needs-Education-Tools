import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { HttpError } from './http.js';

const scrypt = promisify(crypto.scrypt);
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const DAY = 86400e3;
const SESSION_MS = { learner: 30 * DAY, teacher: 7 * DAY, admin: 1 * DAY };
const MAX_FAILS = 5;

export async function hashSecret(secret) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(String(secret).normalize('NFKC'), salt, 32, COST);
  return `scrypt$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

async function verifySecret(secret, stored) {
  const [, salt, key] = stored.split('$');
  const got = await scrypt(String(secret).normalize('NFKC'), Buffer.from(salt, 'base64url'), 32, COST);
  return crypto.timingSafeEqual(got, Buffer.from(key, 'base64url'));
}

export const newPin = () => String(crypto.randomInt(0, 1e6)).padStart(6, '0');

// Easy to read aloud and copy by hand: no 0/O, 1/l/I.
export function newPassword() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  const part = () => Array.from({ length: 4 }, () => abc[crypto.randomInt(abc.length)]).join('');
  return `${part()}-${part()}-${part()}`;
}

export function checkPassword(pw, username) {
  if (typeof pw !== 'string' || pw.length < 10) throw new HttpError(400, 'Use at least 10 characters for the password.');
  if (pw.length > 200) throw new HttpError(400, 'That password is too long.');
  if (pw.toLowerCase().includes(username.toLowerCase()) || new Set(pw).size < 5) {
    throw new HttpError(400, 'That password is too easy to guess. Try three or four words together.');
  }
}

const hashToken = (t) => crypto.createHash('sha256').update(t).digest('base64url');

export function createAuth(db, config) {
  const cookieName = config.secureCookies ? '__Host-sid' : 'sid';
  const cookie = (value, maxAge) =>
    `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${config.secureCookies ? '; Secure' : ''}`;

  // Whole schools share one address, so this limit is generous. The per-account
  // lock below is what protects a six-digit PIN.
  const ipFails = new Map();
  const IP_WINDOW = 15 * 60e3, IP_MAX = 60;
  const ipBlocked = (ip) => {
    const e = ipFails.get(ip);
    if (e && Date.now() - e.start > IP_WINDOW) { ipFails.delete(ip); return false; }
    return !!e && e.n >= IP_MAX;
  };
  const ipFail = (ip) => {
    if (ipFails.size > 10000) ipFails.clear();
    const e = ipFails.get(ip);
    if (e) e.n++; else ipFails.set(ip, { n: 1, start: Date.now() });
  };

  let dummy; // Unknown usernames do the same work as known ones.
  const getDummy = () => (dummy ??= hashSecret('no-such-account'));

  return {
    cookieToken(req) {
      const m = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(cookieName + '='));
      return m ? m.slice(cookieName.length + 1) : null;
    },
    userFor(token) {
      if (!token) return null;
      return db.get(`SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
        WHERE s.token_hash=? AND s.expires_at>? AND u.active=1`, hashToken(token), Date.now()) ?? null;
    },
    startSession(user) {
      const token = crypto.randomBytes(32).toString('base64url');
      const now = Date.now(), ms = SESSION_MS[user.role];
      db.run('DELETE FROM sessions WHERE expires_at<?', now);
      db.run('INSERT INTO sessions VALUES (?,?,?,?)', hashToken(token), user.id, now, now + ms);
      return cookie(token, ms / 1000);
    },
    endSession(token) {
      if (token) db.run('DELETE FROM sessions WHERE token_hash=?', hashToken(token));
      return cookie('', 0);
    },
    endAllSessions: (userId) => db.run('DELETE FROM sessions WHERE user_id=?', userId),
    verify: verifySecret,

    async login(username, secret, ip) {
      if (ipBlocked(ip)) throw new HttpError(429, 'Too many tries from this network. Wait 15 minutes.');
      if (typeof username !== 'string' || typeof secret !== 'string' || !username || !secret || secret.length > 200) {
        throw new HttpError(400, 'Type your username and your PIN or password.');
      }
      const user = db.get('SELECT * FROM users WHERE username=?', username.trim());
      const now = Date.now();
      if (user && user.locked_until > now) {
        const min = Math.ceil((user.locked_until - now) / 60e3);
        throw new HttpError(429, `Too many tries. Wait ${min} ${min === 1 ? 'minute' : 'minutes'}, or ask your teacher for a new PIN.`);
      }
      // Count the try before the slow check, so parallel guesses cannot slip past the lock.
      if (user) {
        const { fails } = db.get('UPDATE users SET fails=fails+1 WHERE id=? RETURNING fails', user.id);
        if (fails >= MAX_FAILS) {
          const minutes = Math.min(15 * 2 ** (fails - MAX_FAILS), 24 * 60);
          db.run('UPDATE users SET locked_until=? WHERE id=?', now + minutes * 60e3, user.id);
        }
      }
      const ok = await verifySecret(secret, user ? user.secret : await getDummy());
      if (!user || !ok || !user.active) {
        ipFail(ip);
        db.audit(user?.id, 'login_failed', ip);
        throw new HttpError(401, 'That username and PIN or password do not match. Check them and try again.');
      }
      db.run('UPDATE users SET fails=0, locked_until=0 WHERE id=?', user.id);
      db.audit(user.id, 'login', ip);
      return user;
    },
  };
}
