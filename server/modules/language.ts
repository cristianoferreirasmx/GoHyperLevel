import type { Module } from '../core/app.js';
import { bad } from '../core/http.js';

/**
 * Sprache der Oberfläche (i18n): die gespeicherte Benutzerauswahl; für neue Konten und nicht erkannte Browser-Sprachen
 * gilt Portugiesisch (Brasilien), passend zur Standardregion des POLCRM IA.
 *
 *   GET /api/language          public – { lang, locales }: Sprache aus Accept-Language
 *   GET /api/me/language       user   – { lang: gewählt oder null, auto: aus Accept-Language }
 *   PUT /api/me/language       user   – { lang: 'de' | 'en' | 'pt' | null } (null = Browser-Sprache folgen)
 *
 * GET /api/me trägt user.lang, damit die App ohne zweite Anfrage in der richtigen Sprache startet.
 */
export const UI_LOCALES = ['de', 'en', 'pt'] as const;
export type UiLocale = (typeof UI_LOCALES)[number];
/** POLCRM IA default: pt-BR. */
const DEFAULT: UiLocale = 'pt';
const isUiLocale = (v: unknown): v is UiLocale => typeof v === 'string' && (UI_LOCALES as readonly string[]).includes(v);

/** POLCRM IA is Brazil-first: new and anonymous sessions always start in Portuguese (Brasil).
 * A user can still explicitly choose English or German in their account settings. */
export function pickLocale(_header: string | string[] | undefined): UiLocale {
  return DEFAULT;
}

export const languageModule: Module = {
  name: 'language',
  migrations: [['001-user-lang', `ALTER TABLE users ADD COLUMN lang TEXT;`]],
  register(app) {
    const { router, db } = app;
    const saved = (userId: string): UiLocale | null => {
      const v = db.get<{ lang: string | null }>('SELECT lang FROM users WHERE id = ?', userId)?.lang;
      return isUiLocale(v) ? v : null;
    };

    // /api/me answers with the saved language, so the app starts in it without another request.
    app.services.meFields = [...(app.services.meFields ?? []), (user: { id: string }) => ({ lang: saved(user.id) })];

    router.get('/api/language', 'public', (ctx) => ({ lang: pickLocale(ctx.req.headers['accept-language']), locales: UI_LOCALES }));

    router.get('/api/me/language', 'user', (ctx) => ({ lang: saved(ctx.user!.id), auto: pickLocale(ctx.req.headers['accept-language']), locales: UI_LOCALES }));

    router.put('/api/me/language', 'user', (ctx) => {
      const lang = ctx.body?.lang ?? null;
      if (lang !== null && !isUiLocale(lang)) throw bad(`Unbekannte Sprache – erlaubt: ${UI_LOCALES.join(', ')}`);
      db.run('UPDATE users SET lang = ? WHERE id = ?', lang, ctx.user!.id);
      return { lang };
    });
  },
};
