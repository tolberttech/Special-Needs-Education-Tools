// Drives the real app in Chromium. Needs Playwright (npx playwright install chromium).
// Run: npm run test:e2e
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { loadConfig, ROOT } from '../server/config.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'learn-e2e-'));
execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'server/cli.js'), 'demo'], { env: { ...process.env, NODE_ENV: '', DATA_DIR: dir } });
const app = createApp({ ...loadConfig({}), dataDir: dir });
await new Promise((r) => app.server.listen(0, r));
const B = `http://localhost:${app.server.address().port}`;
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });

// Headless Chromium has no voices, so a stand-in speaks one word every 20 ms.
const voice = () => {
  window.spoken = []; let live = 0;
  const synth = { getVoices: () => [{ lang: 'en-US', localService: true, name: 'Test' }], addEventListener() {}, cancel() { live++; },
    speak(u) { const me = ++live; window.spoken.push(u.text); const words = [...u.text.matchAll(/\S+/g)]; const step = (i) => { if (me !== live) return; if (i >= words.length) return u.onend?.({}); u.onboundary?.({ name: 'word', charIndex: words[i].index, charLength: words[i][0].length }); setTimeout(step, 20, i + 1); }; setTimeout(step, 10, 0); } };
  Object.defineProperty(window, 'speechSynthesis', { value: synth }); window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
};
const problems = [];
async function open({ user, secret = 'try-the-demo', keepLocal, ...opt } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ...opt });
  await ctx.addInitScript(voice);
  if (keepLocal) await ctx.route('**/api/me/prefs', (r) => r.fulfill({ json: { ok: true } }));
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => problems.push(`${page.url()} ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`${page.url()} ${m.text()}`); });
  if (user) {
    await page.goto(B + '/signin');
    await page.getByLabel('Username').fill(user); await page.getByLabel('PIN or password').fill(secret);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForFunction(() => location.pathname !== '/signin');
  }
  return { ctx, page };
}
const visit = async (page, p) => { await page.goto(B + p); await page.locator('main h1').waitFor(); };
const ready = (page) => page.evaluate(() => navigator.serviceWorker.ready.then(() => navigator.serviceWorker.controller || new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r)))).then(() => {});

const tests = {
  async 'the app, lessons, tools and saved audio work with no internet'() {
    const { ctx, page } = await open();
    await visit(page, '/lesson/goat-story'); await ready(page);
    await page.getByRole('button', { name: 'Save to this phone' }).click();
    await page.getByRole('button', { name: 'Saved. Remove from phone' }).waitFor();
    await ctx.setOffline(true);
    await visit(page, '/lesson/goat-story');
    const ok = await page.evaluate(async () => { const a = document.querySelector('audio'); a.preload = 'auto'; a.load(); await new Promise((r, j) => { a.oncanplay = r; a.onerror = () => j(new Error('audio')); }); return a.duration; });
    assert.ok(ok > 30);
    for (const p of ['/learn', '/tools/braille', '/tools/signs', '/tools/talk', '/tools/timer', '/me']) await visit(page, p);
    assert.match(await page.locator('#banner').textContent(), /offline/);
    await ctx.close();
  },
  async 'progress made offline reaches the teacher after reconnecting'() {
    const { ctx, page } = await open({ user: 'demo-saah', secret: '123456' });
    await visit(page, '/lesson/fair-sharing'); await ready(page);
    await ctx.setOffline(true);
    await page.reload(); await page.locator('main h1').waitFor();
    for (const a of ['5', '3']) await page.getByRole('button', { name: a, exact: true }).click();
    await page.getByRole('button', { name: 'I finished this lesson' }).click();
    await page.getByText('You answered 2 of 2').waitFor();
    const count = () => app.db.get("SELECT COUNT(*) AS n FROM events WHERE type='done' AND ref='fair-sharing' AND user_id=(SELECT id FROM users WHERE username='demo-saah')").n;
    assert.equal(count(), 0);
    await ctx.setOffline(false);
    for (let i = 0; i < 40 && !count(); i++) await page.waitForTimeout(100);
    assert.equal(count(), 1);
    await ctx.close();
  },
  async 'signing in during a slow first download still brings the lessons'() {
    const { ctx, page } = await open();
    let held = 0;
    await ctx.route('**/api/lessons*', async (r) => { if (!held++) await new Promise((ok) => setTimeout(ok, 2500)); await r.continue().catch(() => {}); });
    await page.goto(B + '/signin');
    await page.getByLabel('Username').fill('demo-princess'); await page.getByLabel('PIN or password').fill('123456');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.locator('.lesson').first().waitFor({ timeout: 2000 });
    await ctx.close();
  },
  async 'read aloud speaks every sentence, marks the word, and starts where you tap'() {
    const { ctx, page } = await open();
    await visit(page, '/lesson/goat-story');
    await page.getByRole('button', { name: 'Read to me' }).click();
    await page.locator('.reading mark').first().waitFor();
    await page.waitForFunction(() => window.spoken.some((s) => s.startsWith('Picture: A small brown goat')));
    await page.getByRole('button', { name: 'Pause' }).click();
    await page.locator('.s', { hasText: 'She hears the river.' }).click();
    await page.waitForFunction(() => window.spoken.includes('She hears the wind in the palm trees.'));
    await page.locator('#player').getByRole('button', { name: 'Stop' }).click();
    assert.equal(await page.locator('main mark').count(), 0);
    assert.ok(await page.getByText('Hawa cannot see far, so she stands still and listens.').isVisible(), 'the text is put back exactly');
    const said = await page.evaluate(() => window.spoken);
    assert.equal(said[0], 'Hawa has a small brown goat.');
    await ctx.close();
  },
  async 'a choice on the start page changes the whole app and stays'() {
    const { ctx, page } = await open();
    await visit(page, '/');
    await page.getByRole('button', { name: /big, clear letters/ }).click();
    await page.getByRole('button', { name: /small steps/ }).click();
    await visit(page, '/lesson/wash-hands');
    assert.deepEqual(await page.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.dataset.size]), ['contrast', '1.5']);
    await page.getByText('Part 1 of').waitFor();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByText('Part 2 of').waitFor();
    await ctx.close();
  },
  async 'a teacher makes a lesson: checks, photo, voice recording, publish, learner sees it'() {
    const { ctx, page } = await open({ user: 'demo-teacher', permissions: ['microphone', 'camera'] });
    await visit(page, '/teach/edit/new');
    await page.getByRole('button', { name: 'Publish' }).click();
    await page.getByText('things need fixing').waitFor();
    await page.getByLabel('Lesson title').fill('Our school garden'); await page.getByLabel('What will the learner do?').fill('Learn what plants need.');
    await page.locator('[data-part="0"] textarea').fill('Plants need water. Plants need sun.');
    await page.getByRole('button', { name: 'Picture', exact: true }).click();
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: 60, height: 60 } });
    await page.locator('[data-part="1"] input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png });
    await page.locator('[data-part="1"] img').waitFor();
    await page.getByText('Part 2: describe the picture').waitFor();
    await page.reload(); await page.locator('main h1').waitFor();
    assert.equal(await page.getByLabel('Lesson title').inputValue(), 'Our school garden', 'work survives a restart');
    await page.getByLabel('Describe the picture').fill('Green plants in a row.');
    await page.getByRole('button', { name: 'Record your voice' }).click();
    await page.waitForTimeout(1300);
    await page.getByRole('button', { name: 'Stop recording' }).click();
    await page.locator('audio.thumb').waitFor();
    await page.getByRole('button', { name: 'Publish' }).click();
    await page.getByRole('link', { name: 'Our school garden' }).waitFor();
    const kid = await open({ user: 'demo-abu', secret: '123456' });
    await visit(kid.page, '/learn'); await kid.page.getByRole('link', { name: 'Our school garden' }).click();
    await kid.page.getByRole('img', { name: 'Green plants in a row.' }).waitFor();
    assert.ok(await kid.page.evaluate(() => document.querySelector('figure img').decode().then(() => true)));
    await kid.ctx.close(); await ctx.close();
  },
  async 'a teacher records a sign and learners find it'() {
    const { ctx, page } = await open({ user: 'demo-teacher', permissions: ['microphone', 'camera'] });
    await visit(page, '/teach/signs');
    await page.getByLabel('Word', { exact: true }).fill('Harvest'); await page.getByLabel('How to make the sign').fill('One hand cuts across the other.');
    await page.getByRole('button', { name: 'Record a video' }).click(); await page.waitForTimeout(1300);
    await page.getByRole('button', { name: 'Stop recording' }).click(); await page.locator('video.thumb').waitFor();
    await page.getByRole('button', { name: 'Save sign' }).click(); await page.getByRole('heading', { name: 'Harvest' }).waitFor();
    await visit(page, '/lesson/rice-farm'); await page.getByRole('button', { name: 'See the sign' }).click();
    await page.getByRole('dialog').getByText('One hand cuts across').waitFor();
    await ctx.close();
  },
  async 'adding learners shows each PIN once, and it works'() {
    const { ctx, page } = await open({ user: 'demo-teacher' });
    await visit(page, '/teach');
    await page.getByRole('button', { name: 'Add learners' }).click(); await page.getByLabel('Names').fill('Kumba\nFlomo');
    await page.getByRole('dialog').getByRole('button', { name: 'Add learners' }).click();
    const slip = page.locator('.slip', { hasText: 'Kumba' }); await slip.waitFor();
    const [u, pin] = await slip.locator('b').allTextContents();
    const kid = await open({ user: u, secret: pin }); await kid.page.getByText('Hello, Kumba').waitFor();
    await kid.ctx.close(); await ctx.close();
  },
  async 'signing out on a shared phone, even offline, removes private data'() {
    const { ctx, page } = await open({ user: 'demo-martha', secret: '123456' });
    await visit(page, '/me'); await ready(page); await page.getByText('Demo Inclusive School').waitFor();
    await ctx.setOffline(true);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByRole('link', { name: 'Sign in' }).waitFor();
    assert.doesNotMatch(await page.evaluate(() => JSON.stringify(localStorage)), /martha/i);
    await ctx.setOffline(false);
    let me; for (let i = 0; i < 30; i++) { me = await page.evaluate(() => fetch('/api/me').then((r) => r.json())); if (!me.user) break; await page.waitForTimeout(100); }
    assert.equal(me.user, null, 'the server session ends once back online');
    await ctx.close();
  },
  async 'every screen passes the WCAG 2.2 AA audit and fits a small phone, in every theme'() {
    const jobs = [];
    const guest = ['/', '/learn', '/lesson/market-math', '/lesson/rice-farm', '/tools', '/me', '/signin', '/nothing-here', ...['listen', 'magnifier', 'large-print', 'braille', 'captions', 'signs', 'talk', 'reader', 'numbers', 'timer'].map((t) => `/tools/${t}`)];
    const themes = [{ theme: 'light' }, { theme: 'soft', spacing: true }, { theme: 'dark', signs: true }, { theme: 'contrast', size: 2 }];
    for (const t of themes) jobs.push([null, t, guest]);
    for (const t of [themes[0], themes[3]]) jobs.push(['demo-teacher', t, ['/teach', '/teach/lessons', '/teach/signs', '/teach/edit/new', '/teach/learner/4', '/password']], ['demo-admin', t, ['/admin']]);
    const found = [];
    await Promise.all(jobs.map(async ([user, prefs, paths]) => {
      // Two themes share one account here, so keep each one's settings on its own device.
      if (user) app.db.run("UPDATE users SET prefs='{}' WHERE username=?", user);
      const { ctx, page } = await open({ user, keepLocal: true, viewport: { width: 340, height: 700 }, bypassCSP: true, serviceWorkers: 'block' });
      await ctx.addInitScript((p) => localStorage.setItem('prefs', JSON.stringify(p)), prefs);
      for (const p of paths) {
        await visit(page, p); await page.waitForTimeout(150);
        // The tab bar floats over content that can be scrolled clear of it; axe only sees one moment.
        await page.evaluate(() => { document.getElementById('tabs').style.position = 'static'; });
        await page.evaluate(axe);
        const r = await page.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }));
        assert.equal(await page.evaluate(() => document.documentElement.dataset.size), String(prefs.size || 1));
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (wide > 1) found.push(`${p} ${JSON.stringify(prefs)} is ${wide}px too wide: ${await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.table')).slice(-2).map((e) => e.outerHTML.slice(0, 90)).join(' | '))}`);
        const split = await page.evaluate(() => [...document.querySelectorAll('.btn > span, h1, h2, h3')].filter((el) => {
          const t = el.firstChild; if (t?.nodeType !== 3 || !el.offsetParent) return false;
          return [...t.data.matchAll(/[^\s-]+/g)].some((m) => { const g = document.createRange(); g.setStart(t, m.index); g.setEnd(t, m.index + m[0].length); return new Set([...g.getClientRects()].map((q) => Math.round(q.top))).size > 1; });
        }).map((el) => el.textContent));
        if (split.length) found.push(`${p} ${JSON.stringify(prefs)} breaks a word: ${split}`);
        for (const v of r.violations) found.push(`${p} ${prefs.theme}: ${v.id} ${v.nodes.slice(0, 2).map((n) => n.html.slice(0, 120) + ' ' + (n.any[0]?.message || '')).join(' | ')}`);
      }
      await ctx.close();
    }));
    assert.deepEqual([...new Set(found)], []);
  },
};

const only = process.argv[2];
const queue = Object.entries(tests).filter(([n]) => !only || n.includes(only));
let failed = 0;
await Promise.all([1, 2, 3].map(async () => {
  for (let t; (t = queue.shift());) {
    const t0 = Date.now();
    try { await t[1](); console.log(`ok    ${t[0]} (${Date.now() - t0} ms)`); } catch (e) { failed++; console.log(`FAIL  ${t[0]}\n${e.message.slice(0, 5000)}`); }
  }
}));
if (problems.length) { failed++; console.log('Browser errors:\n' + [...new Set(problems)].join('\n')); }
await browser.close(); app.server.closeAllConnections(); app.server.close(); app.db.close(); fs.rmSync(dir, { recursive: true });
process.exit(failed ? 1 : 0);
