import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  return {
    port: Number(env.PORT || 3000),
    host: env.HOST || '0.0.0.0',
    dataDir: path.resolve(env.DATA_DIR || path.join(ROOT, 'data')),
    dev: env.DEV === '1',
    // Cookies are HTTPS-only in production. A school server on a closed local
    // network without HTTPS must opt out on purpose with ALLOW_HTTP=1.
    secureCookies: production && env.ALLOW_HTTP !== '1',
    // Only trust X-Forwarded-For when a reverse proxy we control sets it.
    trustProxy: env.TRUST_PROXY === '1',
    schoolQuotaBytes: Number(env.SCHOOL_QUOTA_MB || 2048) * 1024 * 1024,
  };
}
