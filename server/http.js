import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json',
};
const COMPRESS = new Set(['.html', '.js', '.css', '.webmanifest', '.svg', '.txt', '.json']);

export const SECURITY_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' blob: data:",
    "media-src 'self' blob:", "font-src 'self'", "connect-src 'self'", "manifest-src 'self'", "worker-src 'self'",
    "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

// Loads the web app into memory, compressed once at start-up, and stamps the
// service worker with a version and file list so there is no build step.
export function loadAssets(dir) {
  const files = new Map();
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else files.set('/' + path.relative(dir, p).split(path.sep).join('/'), fs.readFileSync(p));
    }
  };
  walk(dir);

  const shell = [...files.keys()].filter((f) => !f.startsWith('/audio/') && f !== '/sw.js' && !f.endsWith('.txt')).sort();
  const h = crypto.createHash('sha256');
  for (const f of [...shell, '/sw.js']) h.update(f).update(files.get(f));
  const version = h.digest('hex').slice(0, 12);
  const list = shell.map((f) => (f === '/index.html' ? '/' : f));
  files.set('/sw.js', Buffer.from(files.get('/sw.js').toString()
    .replace("'__VERSION__'", JSON.stringify(version)).replace("'__SHELL__'", JSON.stringify(list))));

  const out = new Map();
  for (const [name, body] of files) {
    const ext = path.extname(name);
    const small = COMPRESS.has(ext);
    out.set(name, {
      type: TYPES[ext] || 'application/octet-stream',
      etag: `"${crypto.createHash('sha256').update(body).digest('base64url').slice(0, 20)}"`,
      cache: ext === '.woff2' || ext === '.mp3' ? 'public, max-age=2592000' : 'no-cache',
      body,
      br: small ? zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }) : null,
      gz: small ? zlib.gzipSync(body, { level: 9 }) : null,
    });
  }
  return out;
}

export function sendAsset(req, res, asset) {
  const headers = { 'Content-Type': asset.type, ETag: asset.etag, 'Cache-Control': asset.cache };
  if (req.headers['if-none-match'] === asset.etag) { res.writeHead(304, headers); return res.end(); }
  const accept = req.headers['accept-encoding'] || '';
  let body = asset.body;
  if (asset.br) {
    headers.Vary = 'Accept-Encoding';
    if (/\bbr\b/.test(accept)) { body = asset.br; headers['Content-Encoding'] = 'br'; }
    else if (/\bgzip\b/.test(accept)) { body = asset.gz; headers['Content-Encoding'] = 'gzip'; }
  } else {
    headers['Accept-Ranges'] = 'bytes';
    const r = parseRange(req.headers.range, body.length);
    if (r) {
      headers['Content-Range'] = `bytes ${r.start}-${r.end}/${body.length}`;
      headers['Content-Length'] = r.end - r.start + 1;
      res.writeHead(206, headers);
      return res.end(req.method === 'HEAD' ? undefined : body.subarray(r.start, r.end + 1));
    }
  }
  headers['Content-Length'] = body.length;
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
}

export function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header || '');
  if (!m || (!m[1] && !m[2])) return null;
  let start, end;
  if (m[1]) { start = +m[1]; end = m[2] ? Math.min(+m[2], size - 1) : size - 1; }
  else { start = Math.max(0, size - +m[2]); end = size - 1; }
  return start <= end ? { start, end } : null;
}

export async function readBody(req, limit) {
  const tooBig = () => new HttpError(413, `That file is too big. The limit is ${Math.floor(limit / 1048576) || 1} MB.`);
  if (Number(req.headers['content-length']) > limit) throw tooBig();
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw tooBig();
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

export function sendJson(req, res, status, data, headers = {}) {
  let body = Buffer.from(JSON.stringify(data));
  const out = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Accept-Encoding', ...headers };
  if (body.length > 1000 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    body = zlib.gzipSync(body); out['Content-Encoding'] = 'gzip';
  }
  out['Content-Length'] = body.length;
  res.writeHead(status, out);
  res.end(body);
}
