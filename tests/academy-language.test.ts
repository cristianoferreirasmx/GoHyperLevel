import { describe, expect, it } from 'vitest';
import { academyContentLanguage, handbookMarkdown, tourText } from '../web/src/tour/handbook.js';

describe('Academy language fallback', () => {
  it('uses the existing English companion for Brazilian Portuguese until pt-BR content is translated', () => {
    expect(academyContentLanguage('pt')).toBe('en');
    expect(tourText('Agentur & Betrieb', academyContentLanguage('pt'))).toBe('Agency & operations');
    const handbook = handbookMarkdown('POLCRM IA', academyContentLanguage('pt'));
    expect(handbook).toContain('Chapter 1:');
    expect(handbook).not.toContain('Kapitel 1:');
  });

  it('preserves explicit German and English choices', () => {
    expect(academyContentLanguage('de')).toBe('de');
    expect(academyContentLanguage('en')).toBe('en');
  });
});
