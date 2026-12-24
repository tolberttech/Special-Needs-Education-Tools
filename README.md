# Learn Together Liberia

Learning tools and lessons for children with disabilities in Liberia. It runs in the browser on low-cost phones, works without internet after the first visit, and needs no account to start learning.

## Try it

You need [Node.js](https://nodejs.org) 22.13 or newer. There is nothing to install or build.

```
npm run demo      # made-up school, http://localhost:3000
```

| Account | Username | Password or PIN |
|---|---|---|
| Learner | `demo-martha` | `123456` |
| Teacher | `demo-teacher` | `try-the-demo` |
| Administrator | `demo-admin` | `try-the-demo` |

## What is in it

- **Start page:** learners choose how they like to learn (listening, large letters, signs, small steps) and the whole app changes. The app never asks for or stores a disability.
- **Blind and low vision:** read aloud with word highlighting, recorded audio lessons, camera magnifier, large print, braille translator and practice, four color themes, letters up to double size, full keyboard and screen reader use.
- **Deaf and hard of hearing:** speech to text, finger spelling for any word, sign videos recorded by teachers, required transcripts on every recording.
- **Reading and learning difficulties:** one step at a time, one sentence at a time, reading ruler, wider spacing, hints, number pictures, focus timer, talk cards.
- **Teachers:** lesson maker with a live accessibility check that blocks publishing until every learner can use the lesson, voice and video recording, classes, PINs, reports, spreadsheet download.
- **Administrators:** schools, teachers, approval of anything shared nationally, totals per school without learner names.

## Run it for real

```
npm run admin                      # create the first administrator
NODE_ENV=production npm start
```

Put it behind a reverse proxy with HTTPS (Caddy or nginx). **HTTPS is required** for offline use, the camera and the microphone; browsers switch these off on plain HTTP.

| Setting | Default | Meaning |
|---|---|---|
| `PORT`, `HOST` | `3000`, `0.0.0.0` | Where to listen |
| `DATA_DIR` | `./data` | Database and uploaded files |
| `NODE_ENV=production` | off | HTTPS-only cookies |
| `TRUST_PROXY=1` | off | Set this only behind your own proxy, so sign-in limits see real addresses |
| `ALLOW_HTTP=1` | off | School server on a closed network with no HTTPS. Offline use, camera and microphone will not work |
| `SCHOOL_QUOTA_MB` | `2048` | Upload space for each school |

`npm run backup` makes a safe copy while the server runs. Schedule it daily and keep a copy elsewhere.

## How it is built

| Part | Choice | Why |
|---|---|---|
| Server | Node.js with built-in SQLite, no dependencies | One process, one file to back up, runs on a Raspberry Pi |
| App | Plain JavaScript modules, no framework or build | Under 150 KB in total, enforced by a test |
| Offline | Service worker for the app, IndexedDB for lessons and unsent progress | Opens with no network; progress is sent once when back online |

`server/` is the API, `public/js/views/` the screens, `public/js/tools/` one file per tool, `public/js/shared/check.js` the accessibility check used by both sides, and `content/lessons.json` the built-in lessons. After changing a built-in lesson, run `node scripts/make-audio.mjs` to remake its recording.

**Security:** scrypt-hashed PINs and passwords, account lock after 5 wrong tries, hashed session tokens in HttpOnly cookies, strict content security policy, cross-site request protection, uploads identified by content, an audit log, and school files private to the school.

## Tests

```
npm test                       # API, permissions, content, braille, size budget
npm install && npm run test:e2e   # real browser: offline, sync, WCAG 2.2 AA audit. Needs Playwright
```

## Before children use it

- **Finger spelling drawings** are simple guides. Have a Deaf teacher check all 26, and record real sign videos to go with them.
- **Lessons** should be reviewed by teachers against the Liberian curriculum.
- **Test with learners** who use screen readers, sign, and need reading support. Automated audits find only part of the problems.
- **Speech to text** is done by the browser maker (Google, for Chrome) and usually needs internet. Tell schools before they use it with children.
- **Local languages:** lessons can be marked as Kpelle, Bassa and others, with the teacher's own recording. No phone can read these aloud yet, and the app itself is in English.

## Credits

Atkinson Hyperlegible font by the Braille Institute (SIL Open Font License, `public/fonts/OFL.txt`). Built-in recordings made with SVOX Pico.
