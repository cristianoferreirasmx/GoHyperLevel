/**
 * Languages and translation namespaces of the app – the one list the runtime (./index.ts) and `npm run i18n:check`
 * (scripts/i18n-check.mjs) share. How to translate or add a language: docs/translating.md.
 *
 * German is the source language: texts in the code are German and double as message ids (`t('Speichern')`).
 * A catalog maps them to another language. Portuguese is the default POLCRM IA locale; missing Portuguese entries
 * use the English catalog as a temporary fallback, never the German source text.
 */
