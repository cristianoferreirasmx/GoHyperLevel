import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const agency = readFileSync(new URL('../web/src/pages/Agency.tsx', import.meta.url), 'utf8');
const saas = readFileSync(new URL('../web/src/pages/Saas.tsx', import.meta.url), 'utf8');
const billing = readFileSync(new URL('../web/src/pages/SaasBilling.tsx', import.meta.url), 'utf8');

describe('POLCRM IA Brazilian Portuguese sales UI', () => {
  it('keeps agency client creation and SaaS activation in pt-BR', () => {
    expect(agency).toContain('Novo cliente');
    expect(agency).toContain('Nome da empresa *');
    expect(agency).toContain('America/Sao_Paulo');
    expect(agency).not.toContain('Neuer Kunde');
    expect(saas).toContain('Atribuir manualmente (sem Stripe)');
    expect(saas).toContain('Plano');
    expect(saas).not.toContain('Ohne Stripe vergeben');
    expect(billing).toContain('Seu plano');
    expect(billing).not.toContain('Dein Tarif');
  });
});
