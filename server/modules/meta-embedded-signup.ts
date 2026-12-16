import { createHmac } from 'node:crypto';
import type { Module } from '../core/app.js';
import { HttpError, bad, str } from '../core/http.js';
import { now, token } from '../core/util.js';
import { sealSecret } from '../core/secrets.js';
import { DEFAULT_GRAPH_VERSION } from '../services/meta.js';

/**
 * Meta WhatsApp Embedded Signup v5 server-side completion.
 * Browser supplies only the short-lived OAuth code and the WABA/phone IDs reported by Meta.
 * The server exchanges the code, verifies the phone belongs to the granted WABA, subscribes
 * the app, and only then stores encrypted credentials against the authenticated location.
 */
export const metaEmbeddedSignupModule: Module = {
  name: 'meta-embedded-signup',
  register(app) {
    const fetcher = () => app.services.metaFetch ?? ((url: string, init?: RequestInit) => fetch(url, init));
    const config = () => ({
      appId: process.env.PGHL_META_APP_ID?.trim() ?? '',
      configId: process.env.PGHL_META_EMBEDDED_SIGNUP_CONFIG_ID?.trim() ?? '',
      appSecret: process.env.PGHL_META_APP_SECRET?.trim() ?? '',
      apiVersion: process.env.PGHL_META_GRAPH_VERSION?.trim() || DEFAULT_GRAPH_VERSION,
    });
    const ready = () => {
      const c = config();
      return !!(c.appId && c.configId && c.appSecret && /^v\d{2}\.\d$/.test(c.apiVersion));
    };
    const json = async (url: string, init?: RequestInit) => {
      const response = await fetcher()(url, { ...init, signal: AbortSignal.timeout(15_000) });
      const body = await response.json().catch(() => ({})) as any;
      if (!response.ok || body?.error) {
        const message = String(body?.error?.message ?? `Meta respondeu HTTP ${response.status}`).slice(0, 300);
        throw new HttpError(502, message);
      }
      return body;
    };
    const graph = (version: string, path: string, accessToken: string, method = 'GET') => {
      const proof = createHmac('sha256', config().appSecret).update(accessToken).digest('hex');
      const url = new URL(`https://graph.facebook.com/${version}/${path}`);
      url.searchParams.set('appsecret_proof', proof);
      return json(url.toString(), { method, headers: { authorization: `Bearer ${accessToken}` } });
    };

    app.router.get('/api/settings/meta/embedded-signup/config', 'location', () => {
      const c = config();
      return { enabled: ready(), app_id: c.appId, config_id: c.configId, api_version: c.apiVersion };
    });

    app.router.post('/api/settings/meta/embedded-signup/complete', 'location', async (ctx) => {
      if (!ready()) throw new HttpError(503, 'Conexão Meta ainda não configurada pela agência');
      const c = config();
      const code = str(ctx.body.code, 'Código de autorização', { required: true, max: 4096 });
      const rawAccountIds = Array.isArray(ctx.body.messaging_account_ids) ? ctx.body.messaging_account_ids : [ctx.body.waba_id];
      const accountIds = [...new Set(rawAccountIds.map((value: unknown) => String(value ?? '').trim()).filter(Boolean))] as string[];
      let phoneId = str(ctx.body.phone_number_id, 'Phone Number ID', { max: 40 });
      if (!accountIds.length || accountIds.length > 10 || accountIds.some((value) => !/^\d{3,40}$/.test(value)) || (phoneId && !/^\d{3,40}$/.test(phoneId))) {
        throw bad('Identificadores Meta inválidos');
      }

      // OAuth codes are single-use and expire quickly. Exchange immediately; never send the app secret to the browser.
      const exchange = new URL(`https://graph.facebook.com/${c.apiVersion}/oauth/access_token`);
      exchange.searchParams.set('client_id', c.appId);
      exchange.searchParams.set('client_secret', c.appSecret);
      exchange.searchParams.set('code', code);
      const exchanged = await json(exchange.toString());
      const accessToken = String(exchanged?.access_token ?? '');
      if (accessToken.length < 30 || accessToken.length > 8192) throw new HttpError(502, 'Meta não retornou um token válido');

      // v5 may grant multiple messaging accounts. Verify the phone against every granted account;
      // never trust IDs supplied by postMessage without checking them with the exchanged token.
      const grantedNumbers: Array<{ accountId: string; phone: any }> = [];
      for (const accountId of accountIds) {
        const phoneList = await graph(c.apiVersion, `${accountId}/phone_numbers?fields=id,display_phone_number,verified_name`, accessToken);
        const numbers = Array.isArray(phoneList?.data) ? phoneList.data : [];
        for (const item of numbers) grantedNumbers.push({ accountId, phone: item });
      }
      if (!phoneId && grantedNumbers.length === 1) phoneId = String(grantedNumbers[0].phone?.id ?? '');
      const match = grantedNumbers.find((entry) => String(entry.phone?.id) === phoneId);
      if (!match) throw new HttpError(phoneId ? 403 : 409, phoneId ? 'O número informado não pertence a nenhuma conta WhatsApp autorizada' : 'A Meta não informou o número e as contas possuem vários números. Reconecte e selecione o número desejado.');
      const wabaId = match.accountId;
      const phone = match.phone;

      const existing = app.db.get<{ location_id: string }>('SELECT location_id FROM meta_accounts WHERE wa_phone_number_id = ? AND location_id != ?', phoneId, ctx.locationId);
      if (existing) throw new HttpError(409, 'Este número já está conectado a outra empresa');

      // Subscribe every granted account before persisting the selected phone connection.
      for (const accountId of accountIds) await graph(c.apiVersion, `${accountId}/subscribed_apps`, accessToken, 'POST');

      const current = app.db.get<any>('SELECT * FROM meta_accounts WHERE location_id = ?', ctx.locationId);
      const sealedToken = sealSecret(app, accessToken);
      const sealedAppSecret = sealSecret(app, c.appSecret);
      if (current) {
        app.db.run(
          'UPDATE meta_accounts SET wa_phone_number_id = ?, wa_business_account_id = ?, wa_token = ?, app_secret = ?, wa_display_phone = ?, wa_verified_name = ?, api_version = ?, last_error = NULL, updated_at = ? WHERE location_id = ?',
          phoneId, wabaId, sealedToken, sealedAppSecret, String(phone.display_phone_number ?? '').slice(0, 40),
          String(phone.verified_name ?? '').slice(0, 120), c.apiVersion, now(), ctx.locationId,
        );
      } else {
        app.db.insert('meta_accounts', {
          location_id: ctx.locationId, wa_phone_number_id: phoneId, wa_business_account_id: wabaId,
          wa_token: sealedToken, app_secret: sealedAppSecret, wa_display_phone: String(phone.display_phone_number ?? '').slice(0, 40),
          wa_verified_name: String(phone.verified_name ?? '').slice(0, 120), verify_token: token(18),
          api_version: c.apiVersion, created_at: now(), updated_at: now(),
        });
      }
      return { ok: true, connected: true, phone: String(phone.display_phone_number ?? ''), verified_name: String(phone.verified_name ?? '') };
    });
  },
};
