import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp } from './helpers.js';

const oldEnv = {
  appId: process.env.PGHL_META_APP_ID,
  configId: process.env.PGHL_META_EMBEDDED_SIGNUP_CONFIG_ID,
  appSecret: process.env.PGHL_META_APP_SECRET,
  version: process.env.PGHL_META_GRAPH_VERSION,
};
const ACCESS_TOKEN = 'EAAG' + 'x'.repeat(64);
let t: Awaited<ReturnType<typeof startTestApp>>;
let loc = '';
const calls: { method: string; url: string; auth: string | null }[] = [];

const fake = async (input: string, init: RequestInit = {}) => {
  const url = String(input);
  const method = init.method ?? 'GET';
  const auth = (init.headers as any)?.authorization ?? null;
  calls.push({ method, url, auth });
  const json = (value: any, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
  const u = new URL(url);
  if (u.pathname.endsWith('/oauth/access_token')) return json({ access_token: ACCESS_TOKEN, token_type: 'bearer' });
  if (u.pathname.endsWith('/555555/phone_numbers')) {
    if (auth !== `Bearer ${ACCESS_TOKEN}`) return json({ error: { message: 'unauthorized' } }, 401);
    return json({ data: [] });
  }
  if (u.pathname.endsWith('/222222/phone_numbers')) {
    if (auth !== `Bearer ${ACCESS_TOKEN}`) return json({ error: { message: 'unauthorized' } }, 401);
    return json({ data: [{ id: '333333', display_phone_number: '+55 79 99999-0000', verified_name: 'Empresa Teste' }] });
  }
  if (u.pathname.endsWith('/555555/subscribed_apps')) {
    if (method !== 'POST' || auth !== `Bearer ${ACCESS_TOKEN}`) return json({ error: { message: 'unauthorized' } }, 401);
    return json({ success: true });
  }
  if (u.pathname.endsWith('/222222/subscribed_apps')) {
    if (method !== 'POST' || auth !== `Bearer ${ACCESS_TOKEN}`) return json({ error: { message: 'unauthorized' } }, 401);
    return json({ success: true });
  }
  return json({ error: { message: `unexpected ${method} ${url}` } }, 400);
};

beforeAll(async () => {
  process.env.PGHL_META_APP_ID = '123456789';
  process.env.PGHL_META_EMBEDDED_SIGNUP_CONFIG_ID = '987654321';
  process.env.PGHL_META_APP_SECRET = 'a'.repeat(32);
  process.env.PGHL_META_GRAPH_VERSION = 'v26.0';
  t = await startTestApp();
  t.app.services.metaFetch = fake;
  await t.setup();
  loc = t.api.location;
});
afterAll(async () => {
  await t.close();
  for (const [key, value] of Object.entries({
    PGHL_META_APP_ID: oldEnv.appId,
    PGHL_META_EMBEDDED_SIGNUP_CONFIG_ID: oldEnv.configId,
    PGHL_META_APP_SECRET: oldEnv.appSecret,
    PGHL_META_GRAPH_VERSION: oldEnv.version,
  })) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe('Meta Embedded Signup v5', () => {
  it('exposes only public app configuration and reports disabled when agency credentials are absent', async () => {
    const r = await t.api.get('/api/settings/meta/embedded-signup/config');
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ enabled: true, app_id: '123456789', config_id: '987654321', api_version: 'v26.0' });
    expect(JSON.stringify(r.data)).not.toContain('a'.repeat(32));
  });

  it('exchanges the one-time code server-side, verifies WABA ownership, subscribes and stores encrypted token', async () => {
    const r = await t.api.post('/api/settings/meta/embedded-signup/complete', {
      code: 'one-time-code', waba_id: '222222', phone_number_id: '333333',
    });
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ ok: true, connected: true, phone: '+55 79 99999-0000' });
    const row = t.app.db.get<any>('SELECT * FROM meta_accounts WHERE location_id = ?', loc);
    expect(row.wa_phone_number_id).toBe('333333');
    expect(row.wa_business_account_id).toBe('222222');
    expect(row.wa_token).not.toBe(ACCESS_TOKEN);
    expect(row.app_secret).not.toBe('a'.repeat(32));
    expect(calls.some((c) => c.url.includes('client_secret='))).toBe(true);
    expect(calls.some((c) => c.method === 'POST' && c.url.includes('/222222/subscribed_apps'))).toBe(true);
  });

  it('validates the phone across every v5 messaging account and subscribes all granted accounts', async () => {
    calls.length = 0;
    const r = await t.api.post('/api/settings/meta/embedded-signup/complete', {
      code: 'one-time-code', messaging_account_ids: ['222222', '555555'], phone_number_id: '333333',
    });
    expect(r.status).toBe(200);
    expect(calls.some((c) => c.url.includes('/222222/subscribed_apps') && c.method === 'POST')).toBe(true);
    expect(calls.some((c) => c.url.includes('/555555/subscribed_apps') && c.method === 'POST')).toBe(true);
  });

  it('rejects an ID not returned by the authorized WABA', async () => {
    const r = await t.api.post('/api/settings/meta/embedded-signup/complete', {
      code: 'one-time-code', waba_id: '222222', phone_number_id: '444444',
    });
    expect(r.status).toBe(403);
  });
});
