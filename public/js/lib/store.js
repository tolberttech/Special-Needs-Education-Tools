// Everything the app remembers on this device, and how it talks to the server.
// The rule: read from the phone first, use the network when there is one.

/* ---------- Small settings: localStorage ---------- */
export const local = {
  get(key, fallback = null) { try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } },
  del(key) { try { localStorage.removeItem(key); } catch { /* private mode */ } },
  keys() { try { return Object.keys(localStorage); } catch { return []; } },
};

/* ---------- Lessons and waiting progress: IndexedDB ---------- */
let dbp;
const openDb = () => (dbp ??= new Promise((resolve, reject) => {
  const q = indexedDB.open('learn', 1);
  q.onupgradeneeded = () => { q.result.createObjectStore('kv'); q.result.createObjectStore('queue', { keyPath: 'id' }); };
  q.onsuccess = () => resolve(q.result);
  q.onerror = () => reject(q.error);
}));
const memory = { kv: new Map(), queue: new Map() }; // When storage is blocked, the visit still works.
async function idb(store, mode, fn, fallback) {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode), req = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve(req?.result); tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } catch { return fallback(memory[store]); }
}
const kvGet = (k) => idb('kv', 'readonly', (s) => s.get(k), (m) => m.get(k));
const kvSet = (k, v) => idb('kv', 'readwrite', (s) => s.put(v, k), (m) => m.set(k, v));
const kvDel = (k) => idb('kv', 'readwrite', (s) => s.delete(k), (m) => m.delete(k));

/* ---------- Server ---------- */
export class ApiError extends Error { constructor(message, status, data) { super(message); this.status = status; this.data = data; } }
export const OFFLINE = 'You are offline. This needs the internet.';

export async function api(method, path, body, { raw, timeout = 20000 } = {}) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout);
  let res, data;
  try {
    res = await fetch('/api' + path, {
      method, signal: ctl.signal, credentials: 'same-origin',
      headers: { ...(method !== 'GET' && { 'X-Learn': '1' }), ...(body && !raw && { 'Content-Type': 'application/json' }) },
      body: raw ? body : body && JSON.stringify(body),
    });
    data = await res.json();
  } catch {
    throw new ApiError(navigator.onLine === false ? OFFLINE : 'The internet is too slow or has stopped. Try again.', 0);
  } finally { clearTimeout(timer); }
  if (!res.ok) {
    if (res.status === 401 && path !== '/login' && state.user) { forget(); emit('signedout'); }
    throw new ApiError(data.error || 'Something went wrong.', res.status, data);
  }
  return data;
}

/* ---------- Shared state ---------- */
const listeners = {};
export const on = (ev, fn) => (listeners[ev] ??= []).push(fn);
const emit = (ev, arg) => (listeners[ev] || []).forEach((f) => f(arg));

export const state = { user: local.get('user') };
const scope = () => (state.user ? `u${state.user.id}` : 'guest');

const DEFAULTS = { size: 1, theme: 'light', rate: 1, spacing: false, ruler: false, steps: false, calm: false, saveData: false, speakButtons: false, signs: false };
export const prefs = { ...DEFAULTS, ...local.get('prefs', {}) };
const net = navigator.connection;
if (local.get('prefs') === null && net && (net.saveData || /2g/.test(net.effectiveType || ''))) prefs.saveData = true;

let prefTimer;
export function setPrefs(change) {
  Object.assign(prefs, change);
  local.set('prefs', prefs);
  emit('prefs', prefs);
  if (state.user) {
    local.set('prefsUnsent', state.user.id);
    clearTimeout(prefTimer);
    prefTimer = setTimeout(sendPrefs, 1200);
  }
}
async function sendPrefs() {
  if (!state.user || state.user.mustChange || local.get('prefsUnsent') !== state.user.id) return;
  try { await api('PUT', '/me/prefs', prefs); local.del('prefsUnsent'); } catch { /* sent at the next sync */ }
}

/* ---------- Signing in and out ---------- */
function setUser(user, { usePrefs = true } = {}) {
  state.user = user;
  local.set('user', user);
  if (usePrefs && user && Object.keys(user.prefs).length) {
    Object.assign(prefs, DEFAULTS, user.prefs); local.set('prefs', prefs); emit('prefs', prefs);
  }
  emit('user', user);
}
// Phones are shared. Signing out removes everything private from this device,
// except progress that is still waiting to be sent.
function forget() {
  const s = scope();
  state.user = null;
  local.del('user'); local.del(`done:${s}`); local.del(`lessonsRev:${s}`); local.del('prefsUnsent');
  Object.assign(prefs, DEFAULTS); local.del('prefs'); emit('prefs', prefs);
  kvDel(`lessons:${s}`); kvDel(`signs:${s}`);
  lessonsLoaded = null;
  if (window.caches) caches.open('saved').then(async (c) => { for (const r of await c.keys()) if (new URL(r.url).pathname.startsWith('/media/')) c.delete(r); }).catch(() => {});
  emit('user', null);
}
export async function signIn(username, secret) {
  await finishLogout();
  const { user } = await api('POST', '/login', { username, secret });
  // Settings chosen before a first sign-in become the account's settings.
  const first = !Object.keys(user.prefs).length;
  setUser(user, { usePrefs: !first });
  if (first && !user.mustChange) setPrefs({});
  lessonsLoaded = null;
  sync();
  return user;
}
export async function changePassword(current, next) { setUser((await api('POST', '/password', { current, next })).user, { usePrefs: false }); sync(); }
export async function signOut() {
  if (navigator.onLine !== false) { await sendPrefs(); await sendEvents(); }
  local.set('logoutWaiting', true); // If offline, the server is told as soon as there is a network.
  forget();
  try { await finishLogout(); } catch { /* retried at the next sync */ }
}
async function finishLogout() {
  if (!local.get('logoutWaiting')) return;
  await api('POST', '/logout');
  local.del('logoutWaiting');
}

/* ---------- Lessons ---------- */
let lessonsLoaded = null; // Map of id -> lesson for the current person
export async function getLessons() {
  if (!lessonsLoaded) {
    const s = scope(), saved = await kvGet(`lessons:${s}`);
    if (s !== scope()) return getLessons();
    lessonsLoaded = new Map((saved || []).map((l) => [l.id, l]));
    if (!lessonsLoaded.size) await refreshLessons();
  }
  return [...(lessonsLoaded?.values() ?? [])];
}
export async function getLesson(id) {
  await getLessons();
  if (!lessonsLoaded?.has(id)) await refreshLessons();
  return lessonsLoaded?.get(id) ?? null;
}
const refreshing = new Map(); // One download per person, so signing in never waits on a visitor's.
export function refreshLessons() {
  const s = scope();
  if (!refreshing.has(s)) refreshing.set(s, (async () => {
    try {
      if (state.user?.mustChange) return;
      const have = lessonsLoaded ?? new Map(((await kvGet(`lessons:${s}`)) || []).map((l) => [l.id, l]));
      const data = await api('GET', `/lessons?since=${have.size ? local.get(`lessonsRev:${s}`, 0) : 0}`);
      if (s !== scope()) return;
      const fresh = new Map(data.lessons.map((l) => [l.id, l]));
      const next = new Map(data.ids.map((id) => [id, fresh.get(id) ?? have.get(id)]).filter(([, l]) => l));
      lessonsLoaded = next;
      await kvSet(`lessons:${s}`, [...next.values()]);
      // Only move the marker when nothing is missing, so a lost lesson is fetched again.
      local.set(`lessonsRev:${s}`, next.size === data.ids.length ? data.rev : 0);
      if (data.lessons.length || next.size !== have.size) emit('lessons');
    } catch { /* keep what we have */ } finally { refreshing.delete(s); }
  })());
  return refreshing.get(s);
}
export async function getSigns() {
  const s = scope();
  try { const { signs } = await api('GET', '/signs', null, { timeout: 8000 }); await kvSet(`signs:${s}`, signs); return signs; }
  catch { return (await kvGet(`signs:${s}`)) || []; }
}

/* ---------- Progress ---------- */
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));
export function track(type, ref, data = {}) {
  if (type === 'done') {
    const done = local.get(`done:${scope()}`, {}), old = done[ref];
    const score = data.total ? Math.round((100 * data.correct) / data.total) : null;
    done[ref] = { at: Date.now(), first: old?.first ?? Date.now(), best: Math.max(old?.best ?? -1, score ?? -1) };
    local.set(`done:${scope()}`, done);
  }
  if (state.user?.role !== 'learner') return; // Visitors' and teachers' use is never recorded.
  const e = { id: newId(), user: state.user.id, type, ref, at: Date.now(), ...data };
  idb('queue', 'readwrite', (s) => s.put(e), (m) => m.set(e.id, e)).then(() => { if (type === 'done') sendEvents(); });
}
export const finished = () => local.get(`done:${scope()}`, {});
const queued = () => idb('queue', 'readonly', (s) => s.getAll(), (m) => [...m.values()]).then((all) => (all || []).filter((e) => e.user === state.user?.id));
export const waitingCount = async () => (state.user ? (await queued()).length : 0);
let sending;
export function sendEvents() {
  return (sending ??= (async () => {
    try {
      while (state.user && !state.user.mustChange) {
        const batch = (await queued()).slice(0, 100);
        if (!batch.length) break;
        const { saved } = await api('POST', '/events', { events: batch });
        const ids = [...new Set([...saved, ...batch.map((e) => e.id)])];
        await idb('queue', 'readwrite', (s) => ids.forEach((id) => s.delete(id)), (m) => ids.forEach((id) => m.delete(id)));
      }
    } catch { /* stays in the queue */ } finally { sending = null; emit('sync'); }
  })());
}

/* ---------- Saving audio and video for offline ---------- */
export const lessonFiles = (l) => [l.audio, ...l.blocks.map((b) => b.media)].filter(Boolean).map(mediaUrl);
export const mediaUrl = (m) => (m.startsWith('/') ? m : `/media/${m}`);
export const canSave = 'caches' in window && 'serviceWorker' in navigator;
export async function isSaved(l) {
  const files = lessonFiles(l);
  if (!canSave || !files.length) return false;
  const c = await caches.open('saved');
  return (await Promise.all(files.map((f) => c.match(f)))).every(Boolean);
}
export async function saveLesson(l) {
  const c = await caches.open('saved');
  for (const f of lessonFiles(l)) {
    if (await c.match(f)) continue;
    const res = await fetch(f, { credentials: 'same-origin' });
    if (!res.ok || res.status !== 200) throw new Error('download');
    await c.put(f, res);
  }
  navigator.storage?.persist?.().catch?.(() => {});
}
export async function unsaveLesson(l) { const c = await caches.open('saved'); for (const f of lessonFiles(l)) await c.delete(f); }

/* ---------- Sync ---------- */
export async function sync() {
  if (navigator.onLine === false) return;
  try {
    await finishLogout();
    if (state.user) {
      const { user } = await api('GET', '/me');
      if (!user) { forget(); emit('signedout'); }
      else setUser(user, { usePrefs: local.get('prefsUnsent') !== user.id });
    }
    if (state.user && !state.user.mustChange) {
      await sendPrefs(); await sendEvents();
      if (state.user?.role === 'learner') {
        const p = await api('GET', '/me/progress'), key = `done:${scope()}`, done = local.get(key, {});
        for (const l of p.lessons) {
          const old = done[l.id];
          done[l.id] = { at: Math.max(l.last_at, old?.at ?? 0), first: old?.first ?? l.last_at, best: Math.max(old?.best ?? -1, l.best ?? -1) };
        }
        local.set(key, done);
      }
    }
  } catch { /* offline: carry on with what is on the phone */ }
  await refreshLessons();
  emit('sync');
}
window.addEventListener('online', sync);
