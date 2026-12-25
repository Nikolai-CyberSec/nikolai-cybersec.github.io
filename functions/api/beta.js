import { androidProduct, betaActions } from '../../content/beta-products.mjs';

// Pages Function. Only the public widget key is returned to the browser.
const siteverify = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const maxBytes = 4096;

function reply(status, data) {
  return Response.json(data, { status, headers: {
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    ...(status === 405 ? { Allow: 'GET, POST' } : {}),
  } });
}

async function readInput(request) {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const bytes = new Uint8Array(maxBytes);
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.length > maxBytes) {
      await reader.cancel();
      return null;
    }
    bytes.set(value, length);
    length += value.length;
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length)));
}

function validEmail(email) {
  const [local, domain, extra] = email.split('@');
  if (!domain || extra !== undefined || !local || email.length > 254 || local.length > 64) return false;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local) || /^\.|\.\.|\.$/.test(local)) return false;
  const labels = domain.split('.');
  return labels.length > 1 && labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const unavailable = () => reply(503, { error: 'unavailable' });
  const denied = () => reply(403, { error: 'verification' });
  if (url.origin !== 'https://securitylabapps.com' && url.origin !== 'http://localhost:8788') return denied();
  if (!env.BETA_DB || !env.TURNSTILE_SITE_KEY || !env.TURNSTILE_SECRET) return unavailable();
  if (request.method === 'GET') return reply(200, { sitekey: env.TURNSTILE_SITE_KEY });
  if (request.method !== 'POST') return reply(405, { error: 'method' });
  if (request.headers.get('Origin') !== url.origin) return denied();
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return reply(415, { error: 'type' });
  }
  const input = await readInput(request).catch(() => null);
  if (!input || typeof input.email !== 'string' || !/^[\x20-\x7e]+$/.test(input.email)) {
    return reply(400, { error: 'email' });
  }
  const email = input.email.trim().toLowerCase();
  if (!validEmail(email)) return reply(400, { error: 'email' });
  const product = input.product === undefined ? androidProduct : input.product;
  if (typeof product !== 'string' || !Object.hasOwn(betaActions, product)) {
    return reply(400, { error: 'product' });
  }
  if (typeof input.token !== 'string' || !input.token.trim() || input.token.length > 2048) return denied();
  try {
    const response = await fetch(siteverify, {
      method: 'POST',
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: input.token }),
      signal: AbortSignal.timeout(8000),
      redirect: 'manual',
    });
    if (!response.ok) return unavailable();
    const check = await response.json();
    if (check.success !== true || check.action !== betaActions[product] || check.hostname !== url.hostname) return denied();
    const statement = product === androidProduct
      ? env.BETA_DB.prepare('INSERT INTO android_beta (email) VALUES (?) ON CONFLICT(email) DO NOTHING').bind(email)
      : env.BETA_DB.prepare(
        'INSERT INTO product_beta (product, email) VALUES (?, ?) ON CONFLICT(product, email) DO NOTHING'
      ).bind(product, email);
    const result = await statement.run();
    if (!result.success) return unavailable();
    // Never disclose whether this address has signed up before.
    return reply(200, { accepted: true });
  } catch {
    return unavailable();
  }
}
