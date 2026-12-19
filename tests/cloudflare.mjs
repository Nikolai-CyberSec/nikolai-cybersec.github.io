// Exercise the built Pages route and real local D1. All outbound requests are intercepted.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { betaActions, androidProduct } from '../content/beta-products.mjs';

const cli = realpathSync(execFileSync('which', ['wrangler'], { encoding: 'utf8' }).trim());
const { Miniflare, convertV4MiniflareOptions: adapt = options => options } = createRequire(cli)('miniflare');
const dir = mkdtempSync(join(tmpdir(), 'beta-pages-'));
const origin = 'https://securitylabapps.com';
const compatibilityDate = '2026-01-01';
const bindings = { TURNSTILE_SECRET: 'test-only', TURNSTILE_SITE_KEY: 'public-test' };
const checks = [];
let worker;
try {
  execFileSync('wrangler', ['pages', 'functions', 'build', 'functions', '--outdir', dir,
    '--compatibility-date', compatibilityDate, '--output-routes-path', join(dir, 'routes.json')],
    { env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'routes.json'))).include, ['/api/beta']);
  const options = {
    modules: true, script: readFileSync(join(dir, 'index.js'), 'utf8'), compatibilityDate,
    d1Databases: ['BETA_DB'],
    outboundService: async request => {
      const body = new URLSearchParams(await request.text());
      checks.push(request.url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
        && request.method === 'POST' && body.get('secret') === bindings.TURNSTILE_SECRET
        && [...body.keys()].sort().join() === 'response,secret' && !body.get('response').includes('@'));
      const proof = body.get('response');
      if (proof === 'redirect') return new Response('', { status: 302, headers: { Location: 'https://other.test/' } });
      if (proof === 'offline') return new Response('', { status: 502 });
      return Response.json({
        success: proof !== 'expired',
        hostname: proof === 'wrong-site' ? 'elsewhere.test' : 'securitylabapps.com',
        action: proof === 'wrong-action' ? 'other' : betaActions[proof.split(':')[0]] ?? betaActions[androidProduct],
      });
    },
  };
  const request = async (init, status, base = origin, path = '/api/beta') => {
    const response = await worker.dispatchFetch(base + path, init);
    const body = await response.text();
    assert.equal(response.status, status, 'Unexpected response for ' + (init.method || 'GET') + ': ' + response.status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert(!body.includes('@') && !body.includes(bindings.TURNSTILE_SECRET));
    return JSON.parse(body);
  };
  const post = (email, token, expected, headers = {}, product) => request({
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ email, token, product }),
  }, expected);
  worker = new Miniflare(adapt(options));
  await request({}, 503);
  await worker.setOptions(adapt({ ...options, bindings }));
  assert.deepEqual(await request({}, 200), { sitekey: bindings.TURNSTILE_SITE_KEY });
  await request({}, 403, 'https://preview.pages.dev');
  await request({ method: 'PUT' }, 405);
  const email = 'tester+android@example.test';
  await post(email, 'valid', 403, { Origin: 'https://other.test' });
  await post(email, 'valid', 415, { 'Content-Type': 'text/plain' });
  for (const bad of ['invalid', 'test@example', 'a..b@example.com', 'a@-example.org', 'x'.repeat(4200)]) {
    await post(bad, 'valid', 400);
  }
  for (const bad of [null, '', 'x'.repeat(2049)]) await post(email, bad, 403);
  assert.equal(checks.length, 0);
  await post(email, 'valid', 503); // D1 binding exists but the table is missing.
  const db = await worker.getD1Database('BETA_DB');
  await db.prepare(readFileSync('migrations/0001_beta.sql', 'utf8')).run();
  const legacyEmail = 'existing@example.test';
  const legacyDate = '2026-01-01 00:00:00';
  await db.prepare('INSERT INTO android_beta (email, created_at) VALUES (?, ?)').bind(legacyEmail, legacyDate).run();
  await db.prepare(readFileSync('migrations/0002_product_beta.sql', 'utf8')).run();
  for (const bad of ['expired', 'wrong-site', 'wrong-action']) await post(email, bad, 403);
  await post(email, 'offline', 503);
  await post(email, 'redirect', 503);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM android_beta').first()).n, 1);
  const accepted = await post('  ' + email.toUpperCase() + ' ', 'valid-1', 200);
  assert.deepEqual(accepted, { accepted: true });
  assert.deepEqual(await post(email, 'valid-2', 200), accepted);
  const { results } = await db.prepare('SELECT * FROM android_beta WHERE email = ?').bind(email).all();
  assert.equal(results.length, 1);
  assert.deepEqual(Object.keys(results[0]).sort(), ['created_at', 'email']);
  assert.equal(results[0].email, email);
  assert(results[0].created_at);
  assert.equal(checks.length, 8);
  for (const invalid of ['core-two-study', '__proto__', 'constructor', true, null]) {
    assert.deepEqual(await post(email, 'valid', 400, {}, invalid), { error: 'product' });
  }
  assert.equal(checks.length, 8);
  assert.deepEqual(await post(email, 'valid-explicit', 200, {}, androidProduct), accepted);
  const products = Object.keys(betaActions).filter(product => product !== androidProduct);
  for (const product of products) {
    await post(email, 'valid-android-token', 403, {}, product);
    await post(email, product + ':valid', 403, {}, androidProduct);
    assert.deepEqual(await post(email, product + ':valid-1', 200, {}, product), accepted);
    assert.deepEqual(await post(email.toUpperCase(), product + ':valid-2', 200, {}, product), accepted);
  }
  assert.deepEqual(await post(legacyEmail, 'repeat-legacy', 200), accepted);
  assert.equal((await db.prepare('SELECT created_at FROM android_beta WHERE email = ?').bind(legacyEmail).first()).created_at, legacyDate);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM android_beta').first()).n, 2);
  const { results: productRows } = await db.prepare('SELECT product, email, created_at FROM product_beta ORDER BY product').all();
  assert.deepEqual(productRows.map(row => row.product), products.sort());
  assert(productRows.every(row => row.email === email && row.created_at));
  assert.deepEqual(await request({}, 200, origin, '/api/beta?product=core-one-study&list=1'),
    { sitekey: bindings.TURNSTILE_SITE_KEY });
  await request({ method: 'DELETE' }, 405);
  assert.deepEqual(await request({}, 200, 'http://localhost:8788'), { sitekey: bindings.TURNSTILE_SITE_KEY });
  assert.equal(checks.length, 22);
  assert(checks.every(Boolean));
  console.log('PASS Pages route, isolated Siteverify, product attribution, local D1, errors, duplicates and no public reads.');
} finally {
  await worker?.dispose();
  rmSync(dir, { recursive: true, force: true });
}
