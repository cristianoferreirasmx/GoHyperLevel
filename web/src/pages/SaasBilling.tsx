import { api, d, money } from '../api';
import { Icon } from '../icons';
import { useSession } from '../session';
import { Badge, Link, Spinner, act, confirmAsk, useLoad } from '../ui';

/**
 * SaaS mode, sub-account side: the plan state the shell needs (hidden areas, billing banner)
 * and the "Assinatura e cobrança" settings tab with usage, limits and the Stripe customer portal.
 */

export interface SaasAccount {
  plan: null | { id: string; name: string; description: string; currency: string; price_cents: number; interval: 'month' | 'year'; features: string[]; limits: Record<string, number | null>; overage: Record<string, string> };
  status?: 'trialing' | 'active' | 'past_due' | 'paused' | 'canceled';
  status_label?: string;
  billing?: 'stripe' | 'manual';
  current_period_end?: string | null;
  trial_end?: string | null;
  cancel_at_period_end?: boolean;
  grace_until?: string | null;
  read_only?: boolean;
  usage?: Record<string, number>;
  counts?: Record<string, number>;
  disabled_areas?: { key: string; label: string }[];
  blocked: string[];
  banner: null | { tone: 'info' | 'warn' | 'error'; text: string; action?: 'portal' | 'undo_cancel' };
  portal?: boolean;
  support_email?: string;
}

/** The current sub-account's plan state (null when it can't be read). */
export async function loadSaasAccount(): Promise<SaasAccount | null> {
  try {
    return await api.get<SaasAccount>('/api/saas/account');
  } catch {
    return null;
  }
}

export const SAAS_STATUS: Record<string, [string, 'green' | 'blue' | 'yellow' | 'red' | 'gray']> = {
  active: ['Ativo', 'green'],
  trialing: ['Período de teste', 'blue'],
  past_due: ['Pagamento pendente', 'yellow'],
  paused: ['Pausado', 'red'],
  canceled: ['beendet', 'gray'],
};

async function openPortal() {
  const r = await act(() => api.post<{ url: string }>('/api/saas/account/portal'));
  if (r?.url) window.location.href = r.url;
}

/** Billing banner above every page of a sub-account (past due, paused, ending, trial ending). */
export function SaasBanner({ account, onChange }: { account?: SaasAccount | null; onChange?: () => void }) {
  const b = account?.banner;
  if (!b) return null;
  return (
    <div className={`saas-banner ${b.tone}`} role={b.tone === 'info' ? 'status' : 'alert'}>
      <Icon name={b.tone === 'info' ? 'pending' : b.tone === 'warn' ? 'card' : 'lock'} size={18} />
      <span className="grow">{b.text}</span>
      {b.action === 'portal' && (
        <button className="btn small" onClick={openPortal}>
          Atualizar pagamento
        </button>
      )}
      {b.action === 'undo_cancel' && (
        <button className="btn small secondary" onClick={() => act(() => api.post('/api/saas/account/cancel', { undo: true }), 'Assinatura mantida').then((r) => r && onChange?.())}>
          Desfazer cancelamento
        </button>
      )}
      {b.action !== 'portal' && b.tone !== 'info' && <Link to="settings/subscription">Assinatura e cobrança</Link>}
    </div>
  );
}

/** Shown instead of a page the plan doesn't include. */
export function PlanLocked() {
  return (
    <div className="card plan-locked">
      <Icon name="lock" size={28} />
      <h2>Não incluído no seu plano</h2>
      <p className="muted">Este recurso não está incluído no seu plano atual. Faça upgrade para liberá-lo.</p>
      <Link to="settings/subscription" className="btn">
        Ver planos
      </Link>
    </div>
  );
}

const METERS: [key: string, label: string, monthly: boolean][] = [
  ['contacts', 'Contatos', false],
  ['users', 'Usuários', false],
  ['funnels', 'Funis e sites', false],
  ['courses', 'Cursos', false],
  ['emails', 'E-mails neste mês', true],
  ['sms', 'SMS neste mês', true],
  ['ai', 'Chamadas de IA neste mês', true],
];

function Meter({ label, used, limit, billed }: { label: string; used: number; limit: number | null | undefined; billed: boolean }) {
  const unlimited = limit === null || limit === undefined;
  const pct = unlimited ? 0 : limit === 0 ? 100 : Math.min(100, Math.round((used / limit) * 100));
  const over = !unlimited && used >= (limit ?? 0);
  return (
    <div className="saas-meter">
      <div className="saas-meter-head">
        <span>{label}</span>
        <strong>
          {used.toLocaleString('pt-BR')}
          <span className="muted"> / {unlimited ? 'ilimitado' : limit!.toLocaleString('pt-BR')}</span>
        </strong>
      </div>
      {!unlimited && (
        <div className={`bar${over ? ' full' : pct >= 80 ? ' high' : ''}`} title={`${pct} %`}>
          <div style={{ width: `${pct}%` }} />
        </div>
      )}
      {over && <small className="muted">{billed ? 'O excedente será cobrado conforme o consumo.' : 'Limite atingido — altere seu plano para ampliar o limite.'}</small>}
    </div>
  );
}

/** Einstellungen → Abo & Rechnung. */
export function SubscriptionSettings() {
  const session = useSession();
  const acc = useLoad(() => api.get<SaasAccount>('/api/saas/account'), []);
  const a = acc.data;
  if (!a) return <Spinner />;
  if (!a.plan) return <p className="muted">Esta subconta não possui um plano atribuído.</p>;
  const refresh = async () => {
    acc.reload();
    await session.reload();
  };
  const [label, tone] = SAAS_STATUS[a.status ?? 'active'];
  const every = a.plan.interval === 'year' ? 'Ano' : 'Mês';
  const cancel = async () => {
    if (!confirmAsk(`Cancelar a assinatura “${a.plan!.name}” ao fim do período${a.current_period_end ? ` (${d(a.current_period_end)})` : ''}? Tudo continuará funcionando até lá.`)) return;
    if (await act(() => api.post('/api/saas/account/cancel'), 'Cancelado')) await refresh();
  };
  return (
    <div className="saas-billing">
      <div className="card">
        <div className="saas-plan-head">
          <div>
            <div className="muted small">Seu plano</div>
            <h2>
              {a.plan.name} <Badge tone={tone}>{label}</Badge> {a.cancel_at_period_end && <Badge tone="yellow">cancelado</Badge>}
            </h2>
            {a.plan.description && <p className="muted">{a.plan.description}</p>}
          </div>
          <div className="saas-price">
            {a.plan.price_cents ? (
              <>
                {money(a.plan.price_cents, a.plan.currency)}
                <span className="muted"> / {every}</span>
              </>
            ) : (
              'Gratuito'
            )}
          </div>
        </div>
        <ul className="saas-facts">
          {a.status === 'trialing' && a.trial_end && <li>Período de teste até {d(a.trial_end)}</li>}
          {a.current_period_end && <li>{a.cancel_at_period_end ? `Termina em ${d(a.current_period_end)}` : `Próxima renovação: ${d(a.current_period_end)}`}</li>}
          {a.status === 'past_due' && a.grace_until && <li>Efetue o pagamento até {d(a.grace_until)}; depois disso, a conta será pausada.</li>}
          {a.read_only && <li>A conta ficará somente para leitura até a confirmação do pagamento.</li>}
          <li>{a.billing === 'stripe' ? 'Cobrança pelo Stripe (cartão, SEPA…)' : 'Cobrança diretamente pela sua agência'}</li>
        </ul>
        <div className="actions">
          {a.portal ? (
            <>
              <button className="btn" onClick={openPortal}>
                <Icon name="card" /> Gerenciar pagamentos e faturas
              </button>
              {a.cancel_at_period_end ? (
                <button className="btn secondary" onClick={() => act(() => api.post('/api/saas/account/cancel', { undo: true }), 'Assinatura mantida').then((r) => r && refresh())}>
                  Desfazer cancelamento
                </button>
              ) : (
                a.status !== 'canceled' && (
                  <button className="btn ghost" onClick={cancel}>
                    Cancelar assinatura
                  </button>
                )
              )}
            </>
          ) : (
            <p className="muted small" style={{ margin: 0 }}>
              Dúvidas sobre o plano ou a fatura? {a.support_email ? <a href={`mailto:${a.support_email}`}>{a.support_email}</a> : 'Entre em contato com sua agência.'}
            </p>
          )}
        </div>
        {a.portal && <p className="muted small">No portal do cliente Stripe, você pode alterar a forma de pagamento e o endereço de cobrança e baixar todas as faturas.</p>}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Consumo e limites</h3>
        <div className="saas-meters">
          {METERS.filter(([k]) => (k === 'funnels' || k === 'courses' ? a.plan!.features.includes(k) : true)).map(([k, l, monthly]) => (
            <Meter key={k} label={l} used={(monthly ? a.usage?.[k] : a.counts?.[k]) ?? 0} limit={a.plan!.limits[k]} billed={a.plan!.overage[k] === 'bill'} />
          ))}
        </div>
      </div>

      {!!a.disabled_areas?.length && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Não incluído no seu plano</h3>
          <div className="saas-locked-list">
            {a.disabled_areas.map((x) => (
              <span key={x.key}>
                <Icon name="lock" size={14} /> {x.label}
              </span>
            ))}
          </div>
          <p className="muted small" style={{ marginBottom: 0 }}>
            Para estes recursos {a.support_email ? <a href={`mailto:${a.support_email}?subject=${encodeURIComponent('Upgrade de plano')}`}>solicite um plano superior</a> : 'solicite um plano superior à sua agência'}.
          </p>
        </div>
      )}
    </div>
  );
}
