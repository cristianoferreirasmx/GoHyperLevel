import type { App, Module } from '../core/app.js';
import { HttpError, type Ctx } from '../core/http.js';
import { hashPasswordAsync, now, safeEqual, sha256 } from '../core/util.js';

const TOKEN_TTL_MS = 30 * 60_000;
const attempts = new Map<string, { count: number; until: number }>();

/**
 * One-time, environment-gated recovery for a self-hosted agency admin.
 * It is inert unless PGHL_ADMIN_RECOVERY_TOKEN (32+ chars) is explicitly configured.
 * The token is only accepted once, expires 30 minutes after the latest service start, and is never
 * written in plaintext to the database or returned by an API.
 */
export const adminRecoveryModule: Module = {
  name: 'admin-recovery',
  migrations: [
    [
      '001-init',
      `
      CREATE TABLE admin_recovery_tokens (
        token_hash TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        used_at TEXT
      );
      `,
    ],
  ],
  register(app: App) {
    const { db, router } = app;
    const configuredToken = String(process.env.PGHL_ADMIN_RECOVERY_TOKEN ?? '').trim();
    const configuredHash = configuredToken.length >= 32 ? sha256(configuredToken) : '';
    if (configuredHash) {
      const issuedAt = now();
      const expiresAt = new Date(Date.now() + TOKEN_TTL_MS).toISOString();
      db.run(
        `INSERT INTO admin_recovery_tokens (token_hash, created_at, expires_at)
         VALUES (?, ?, ?)
         ON CONFLICT(token_hash) DO UPDATE SET expires_at = excluded.expires_at
         WHERE admin_recovery_tokens.used_at IS NULL`,
        configuredHash,
        issuedAt,
        expiresAt,
      );
    }

    router.get('/admin-recovery', 'public', () => ({
      __raw: true,
      status: 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store, no-cache, must-revalidate',
        'referrer-policy': 'no-referrer',
        'x-robots-tag': 'noindex, nofollow',
        'x-frame-options': 'DENY',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      },
      body: `<!doctype html>
<html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Recuperação administrativa · POLCRM IA</title>
<body style="font:16px system-ui,sans-serif;max-width:440px;margin:48px auto;padding:20px;color:#20242a">
<h1>Recuperar acesso administrativo</h1>
<p>Defina uma nova senha para a conta administradora desta instalação.</p>
<form id="recovery">
<label for="password">Nova senha</label><br>
<input id="password" type="password" minlength="8" maxlength="1024" autocomplete="new-password" required style="box-sizing:border-box;width:100%;padding:12px;margin:8px 0 16px">
<label for="confirm">Confirme a nova senha</label><br>
<input id="confirm" type="password" minlength="8" maxlength="1024" autocomplete="new-password" required style="box-sizing:border-box;width:100%;padding:12px;margin:8px 0 16px">
<button id="submit" type="submit" style="width:100%;padding:13px;background:#b4232e;color:white;border:0;border-radius:6px;font-weight:600">Atualizar senha</button>
</form>
<p id="status" role="status" aria-live="polite"></p>
<script>
(() => {
  const token = location.hash.slice(1);
  history.replaceState(null, '', location.pathname);
  const form = document.getElementById('recovery');
  const status = document.getElementById('status');
  const button = document.getElementById('submit');
  if (!token) {
    status.textContent = 'Link ausente. Solicite um novo link de recuperação.';
    button.disabled = true;
    return;
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const password = document.getElementById('password').value;
    const confirm = document.getElementById('confirm').value;
    if (password !== confirm) {
      status.textContent = 'As senhas não coincidem.';
      return;
    }
    button.disabled = true;
    status.textContent = 'Atualizando…';
    try {
      const response = await fetch('/api/admin/recovery', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, password })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Não foi possível recuperar o acesso.');
      form.hidden = true;
      status.textContent = 'Senha atualizada. Entre em /app usando seu e-mail e a nova senha.';
    } catch (error) {
      status.textContent = error.message || 'Não foi possível recuperar o acesso.';
      button.disabled = false;
    }
  });
})();
</script>
</body></html>`,
    }));

    router.post('/api/admin/recovery', 'public', async (ctx: Ctx) => {
      const ip = ctx.ip || 'unknown';
      const t = Date.now();
      const current = attempts.get(ip);
      if (current && current.until > t && current.count >= 5) throw new HttpError(429, 'Muitas tentativas. Aguarde alguns minutos.');
      const next = current && current.until > t ? { count: current.count + 1, until: current.until } : { count: 1, until: t + 10 * 60_000 };
      attempts.set(ip, next);
      if (attempts.size > 20_000) attempts.clear();

      const supplied = String(ctx.body?.token ?? '');
      if (!configuredHash || !supplied || !safeEqual(sha256(supplied), configuredHash)) {
        throw new HttpError(404, 'Link de recuperação inválido ou indisponível.');
      }
      const row = db.get<{ token_hash: string; expires_at: string; used_at: string | null }>(
        'SELECT token_hash, expires_at, used_at FROM admin_recovery_tokens WHERE token_hash = ?',
        configuredHash,
      );
      if (!row || row.used_at || row.expires_at <= now()) throw new HttpError(410, 'Link de recuperação expirado ou já utilizado.');

      const admins = db.all<{ id: string; email: string }>(
        "SELECT id, email FROM users WHERE role = 'admin' ORDER BY created_at",
      );
      if (admins.length !== 1) throw new HttpError(409, 'A recuperação automática exige exatamente uma conta administradora. Nenhuma senha foi alterada.');

      const password = String(ctx.body?.password ?? '');
      if (password.length < 8 || password.length > 1024) throw new HttpError(400, 'A senha deve ter entre 8 e 1024 caracteres.');
      const passwordHash = await hashPasswordAsync(password);
      const admin = admins[0];
      const claimed = db.tx(() => {
        const currentAdmins = db.all<{ id: string; email: string }>(
          "SELECT id, email FROM users WHERE role = 'admin' ORDER BY created_at",
        );
        if (currentAdmins.length !== 1 || currentAdmins[0].id !== admin.id) {
          throw new HttpError(409, 'A conta administradora mudou durante a recuperação. Nenhuma senha foi alterada.');
        }
        const used = db.run(
          'UPDATE admin_recovery_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?',
          now(),
          configuredHash,
          now(),
        ).changes;
        if (!used) return false;
        const changed = db.run("UPDATE users SET password_hash = ? WHERE id = ? AND role = 'admin'", passwordHash, admin.id).changes;
        if (!changed) throw new HttpError(409, 'A conta administradora não foi encontrada. Nenhuma senha foi alterada.');
        db.run('DELETE FROM sessions WHERE user_id = ?', admin.id);
        return true;
      });
      if (!claimed) throw new HttpError(410, 'Link de recuperação expirado ou já utilizado.');

      app.services.resetAuthFailures?.(admin.email, admin.id);
      app.services.audit?.({ ctx, action: 'admin.password.recovery', summary: 'Senha administrativa redefinida', userId: admin.id });
      attempts.delete(ip);
      return { ok: true };
    });
  },
};
