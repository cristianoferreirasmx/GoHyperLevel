import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp } from './helpers.js';

const recoveryToken = 'test-admin-recovery-token-0123456789-abcdef';
const previousToken = process.env.PGHL_ADMIN_RECOVERY_TOKEN;

describe('one-time admin recovery', () => {
  beforeAll(() => {
    process.env.PGHL_ADMIN_RECOVERY_TOKEN = recoveryToken;
  });

  afterAll(() => {
    if (previousToken === undefined) delete process.env.PGHL_ADMIN_RECOVERY_TOKEN;
    else process.env.PGHL_ADMIN_RECOVERY_TOKEN = previousToken;
  });

  it('resets the only agency admin once and invalidates existing sessions', async () => {
    const t = await startTestApp();
    try {
      const me = await t.setup();
      const adminId = me.user.id;

      const page = await t.api.raw('/admin-recovery');
      expect(page.status).toBe(200);
      expect(page.headers.get('cache-control')).toContain('no-store');
      expect(await page.text()).toContain('Recuperar acesso administrativo');

      const invalid = await t.api.post('/api/admin/recovery', { token: 'wrong-token', password: 'novaSenhaSegura123' });
      expect(invalid.status).toBe(404);

      const recovered = await t.api.post('/api/admin/recovery', { token: recoveryToken, password: 'novaSenhaSegura123' });
      expect(recovered.status).toBe(200);
      expect(recovered.data).toEqual({ ok: true });
      expect(t.app.db.get('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?', adminId)?.n).toBe(0);

      t.api.clearCookie();
      expect((await t.api.post('/api/auth/login', { email: 'chef@example.com', password: 'geheim123' })).status).toBe(401);
      expect((await t.api.post('/api/auth/login', { email: 'chef@example.com', password: 'novaSenhaSegura123' })).status).toBe(200);

      t.api.clearCookie();
      expect((await t.api.post('/api/admin/recovery', { token: recoveryToken, password: 'outraSenhaSegura123' })).status).toBe(410);
    } finally {
      await t.close();
    }
  });

  it('does not change a password when the installation has multiple admins', async () => {
    const t = await startTestApp();
    try {
      await t.setup();
      const added = await t.api.post('/api/users', {
        email: 'second-admin@example.com',
        name: 'Second admin',
        password: 'senhaSegura123',
        role: 'admin',
      });
      expect(added.status).toBe(200);

      const result = await t.api.post('/api/admin/recovery', { token: recoveryToken, password: 'novaSenhaSegura123' });
      expect(result.status).toBe(409);
      expect(t.app.db.get("SELECT used_at FROM admin_recovery_tokens WHERE token_hash = (SELECT token_hash FROM admin_recovery_tokens LIMIT 1)")?.used_at).toBeNull();
    } finally {
      await t.close();
    }
  });
});
