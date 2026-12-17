import { useState } from 'react';
import { ago, api, d, money } from '../api';
import { Icon } from '../icons';
import { Badge, Check, CodeBox, Copy, Empty, Field, Input, Modal, Select, Spinner, Stat, Tabs, Textarea, act, confirmAsk, useLoad } from '../ui';
import { MoreFields } from '../areas/fields';
import { SAAS_STATUS } from './SaasBilling';
import { SortableGrid } from '../sortable/Sortable';

/**
 * Agentur → SaaS: sell sub-accounts to your own customers. Overview (MRR, statuses, churn,
 * renewals), plans (areas, limits, prices synced to Stripe), customer accounts (assign/change
 * plans with or without Stripe) and settings (agency Stripe, signup page, rebilling).
 */

const LIMIT_LABELS: [string, string][] = [
  ['contacts', 'Contatos'],
  ['users', 'Usuários'],
  ['funnels', 'Funis e sites'],
  ['courses', 'Cursos'],
  ['emails', 'E-mails / mês'],
  ['sms', 'SMS / mês'],
  ['ai', 'Chamadas de IA / mês'],
];
const USAGE: [string, string][] = [
  ['emails', 'E-mails'],
  ['sms', 'SMS'],
  ['ai', 'Chamadas de IA'],
];
const EVENT_LABEL: Record<string, string> = {
  signup: 'Novo cadastro',
  subscribed: 'Assinatura iniciada',
  plan_assigned: 'Plano atribuído',
  plan_changed: 'Plano alterado',
  plan_removed: 'Plano removido',
  past_due: 'Pagamento pendente',
  paused: 'Pausado',
  reactivated: 'Reativado',
  active: 'Ativo',
  trialing: 'Período de teste',
  canceled: 'Encerrado',
  cancel_scheduled: 'Cancelamento ao fim do período',
  cancel_undone: 'Cancelamento desfeito',
  usage_billed: 'Excedente cobrado',
  checkout_link: 'Link de pagamento criado',
  invite_accepted: 'Acesso configurado',
  mail_failed: 'Falha no envio do e-mail',
  snapshot_failed: 'Falha ao criar o modelo inicial',
};

export function StatusBadge({ status }: { status?: string | null }) {
  if (!status) return <Badge>Sem plano</Badge>;
  const [label, tone] = SAAS_STATUS[status] ?? [status, 'gray'];
  return <Badge tone={tone}>{label}</Badge>;
}

const euros = (cents: number) => (cents ? String(cents / 100).replace('.', ',') : '');

// --- overview -------------------------------------------------------------------------

function Overview({ goSettings }: { goSettings: () => void }) {
  const o = useLoad(() => api.get('/api/saas/overview'), []);
  const x = o.data;
  if (!x) return <Spinner />;
  const cur = x.currency;
  const maxMrr = Math.max(1, ...x.plans.map((p: any) => p.mrr_cents));
  return (
    <>
      {!x.stripe_connected && (
        <div className="notice-warn">
          O Stripe da agência ainda não está conectado. Os planos só podem ser atribuídos manualmente.{' '}
          <a href="#" onClick={(e) => (e.preventDefault(), goSettings())}>
            Jetzt einrichten
          </a>
        </div>
      )}
      <SortableGrid id="saas.stats" className="stats">
        <Stat label="MRR" value={money(x.mrr_cents, cur)} sub={`ARR ${money(x.arr_cents, cur)}`} />
        <Stat label="Assinaturas ativas" value={x.counts.active} sub={`${x.new_30d} neu in 30 Tagen`} />
        <Stat label="Período de teste" value={x.counts.trialing} sub="noch ohne Umsatz" />
        <Stat label="Pagamento pendente" value={x.counts.past_due + x.counts.paused} sub={`${x.counts.paused} davon pausiert`} />
        <Stat label="Churn (30 Tage)" value={`${String(x.churn.rate_percent).replace('.', ',')} %`} sub={`${x.churn.lost_30d} beendet`} />
      </SortableGrid>
      <SortableGrid id="saas.cards" className="grid2 saas-grid">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Assinaturas por plano</h3>
          {x.plans.length ? (
            <table className="t saas-plan-table">
              <thead>
                <tr>
                  <th>Plano</th>
                  <th>Contas</th>
                  <th>MRR</th>
                </tr>
              </thead>
              <tbody>
                {x.plans.map((p: any) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td>
                      {p.count}
                      {p.trialing ? <span className="muted small"> ({p.trialing} Test)</span> : null}
                    </td>
                    <td style={{ width: '45%' }}>
                      <div className="saas-mrr" title={`${p.name}: ${money(p.mrr_cents, cur)} pro Monat`}>
                        <div className="saas-mrr-track">
                          <div className="saas-mrr-bar" style={{ width: `${Math.max(p.mrr_cents ? 3 : 0, Math.round((p.mrr_cents / maxMrr) * 100))}%` }} />
                        </div>
                        <span>{money(p.mrr_cents, cur)}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>Nenhum plano cadastrado.</Empty>
          )}
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Renovações previstas (30 dias)</h3>
          {x.renewals.length ? (
            <table className="t">
              <tbody>
                {x.renewals.map((r: any) => (
                  <tr key={r.location_id}>
                    <td className="nowrap">{d(r.date)}</td>
                    <td>
                      {r.name}
                      <div className="muted small">
                        {r.plan} · {r.interval === 'year' ? 'anual' : 'mensal'}
                      </div>
                    </td>
                    <td className="nowrap">{money(r.amount_cents, r.currency)}</td>
                    <td>{r.ends ? <Badge tone="yellow">endet</Badge> : <StatusBadge status={r.status} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>Nenhuma renovação prevista nos próximos 30 dias.</Empty>
          )}
        </div>
      </SortableGrid>
      <div className="card" style={{ marginTop: 14 }}>
        <h3 style={{ marginTop: 0 }}>Eventos recentes</h3>
        {x.events.length ? (
          <ul className="saas-events">
            {x.events.map((e: any) => (
              <li key={e.id}>
                <span className="muted small nowrap">{ago(e.at)}</span>
                <strong>{EVENT_LABEL[e.type] ?? e.type}</strong>
                <span>{e.location_name ?? '–'}</span>
                <span className="muted small">{e.detail}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Nenhum evento registrado.</Empty>
        )}
      </div>
    </>
  );
}

// --- plans ----------------------------------------------------------------------------

function PlanEditor({ plan, settings, onClose, onSaved }: { plan?: any; settings: any; onClose: () => void; onSaved: () => void }) {
  const perms = useLoad(() => api.get<Record<string, string>>('/api/permissions'), []);
  const snaps = useLoad(() => api.get<any[]>('/api/snapshots'), []);
  const [f, setF] = useState<any>(() => ({
    name: plan?.name ?? '',
    description: plan?.description ?? '',
    currency: plan?.currency ?? 'BRL',
    price_month: euros(plan?.price_month_cents ?? 0),
    price_year: euros(plan?.price_year_cents ?? 0),
    trial_days: String(plan?.trial_days ?? 14),
    snapshot_id: plan?.snapshot_id ?? '',
    public: plan ? !!plan.public : true,
    active: plan ? !!plan.active : true,
    sort: String(plan?.sort ?? 0),
    features: plan?.features ?? ['dashboard', 'conversations', 'calendars', 'contacts', 'opportunities', 'funnels', 'forms', 'settings'],
    limits: Object.fromEntries(LIMIT_LABELS.map(([k]) => [k, plan?.limits?.[k] ?? ''])),
    overage: { emails: 'block', sms: 'block', ai: 'block', ...(plan?.overage ?? {}) },
    markup_percent: plan?.markup_percent ?? '',
  }));
  const [busy, setBusy] = useState(false);
  const currencyCode = f.currency || 'BRL';
  const save = async () => {
    setBusy(true);
    const body = { ...f, trial_days: Number(f.trial_days || 0), sort: Number(f.sort || 0), markup_percent: f.markup_percent === '' ? null : Number(f.markup_percent) };
    const r = await act(() => (plan ? api.patch(`/api/saas/plans/${plan.id}`, body) : api.post('/api/saas/plans', body)), 'Plano salvo');
    setBusy(false);
    if (r) onSaved();
  };
  const markup = f.markup_percent === '' ? settings.markup_percent : Number(f.markup_percent);
  const resale = (k: string) => {
    const c = (settings.unit_cost?.[k] ?? 0) * (1 + markup / 100);
    return c >= 1 ? `${c.toFixed(2).replace('.', ',')} ct` : `${(c * 10).toFixed(2).replace('.', ',')} € je 1.000`;
  };
  return (
    <Modal
      title={plan ? `Plano “${plan.name}”` : 'Novo plano'}
      onClose={onClose}
      wide
      footer={
        <button className="btn" disabled={busy || !f.name} onClick={save}>
          Salvar{settings.connected ? ' e sincronizar com Stripe' : ''}
        </button>
      }
    >
      <Field label="Nome *">
        <Input value={f.name} onChange={(v) => setF({ ...f, name: v })} autoFocus placeholder="Ex.: Inicial" />
      </Field>
      <Field label="Descrição" hint="Aparece na página de cadastro abaixo do preço">
        <Textarea value={f.description} onChange={(v) => setF({ ...f, description: v })} rows={2} />
      </Field>
      <Field label="Moeda">
        <Select value={f.currency} onChange={(v) => setF({ ...f, currency: v })} options={[["BRL", "Real brasileiro (BRL)"], ["USD", "Dólar americano (USD)"], ["EUR", "Euro (EUR)"]]} />
      </Field>
      <div className="grid3">
        <Field label={`Preço por mês (${currencyCode})`} hint="vazio = sem cobrança mensal">
          <Input value={f.price_month} onChange={(v) => setF({ ...f, price_month: v })} inputMode="decimal" placeholder="49" />
        </Field>
        <Field label={`Preço por ano (${currencyCode})`} hint="vazio = sem cobrança anual">
          <Input value={f.price_year} onChange={(v) => setF({ ...f, price_year: v })} inputMode="decimal" placeholder="490" />
        </Field>
        <Field label="Período de teste (dias)" hint="0 = cobrança imediata">
          <Input type="number" min={0} max={365} value={f.trial_days} onChange={(v) => setF({ ...f, trial_days: v })} />
        </Field>
      </div>
      <div className="actions">
        <Check checked={f.public} onChange={(v) => setF({ ...f, public: v })} label="Exibir na página de cadastro (caso contrário, apenas pelo link ?plan=…)" />
        <Check checked={f.active} onChange={(v) => setF({ ...f, active: v })} label="Ativo (disponível para contratação)" />
      </div>

      <h4>Recursos incluídos no plano</h4>
      {perms.data ? (
        <div className="grid3">
          {Object.entries(perms.data).map(([k, label]) => (
            <Check key={k} checked={k === 'settings' || f.features.includes(k)} onChange={(on) => k !== 'settings' && setF({ ...f, features: on ? [...f.features, k] : f.features.filter((x: string) => x !== k) })} label={k === 'settings' ? `${label} (immer)` : label} />
          ))}
        </div>
      ) : (
        <Spinner />
      )}

      <MoreFields id="saas-plan-limits" label="Modelo inicial, limites e excedentes" values={[f.snapshot_id, Object.values(f.limits).some((x) => x !== '' && x != null), Object.values(f.overage).includes('bill'), f.markup_percent]}>
      <Field label="Modelo inicial para novas contas" hint="Pacote inicial (sites, formulários, automações…); vazio = padrão das configurações">
        <Select value={f.snapshot_id} onChange={(v) => setF({ ...f, snapshot_id: v })} options={(snaps.data ?? []).map((s) => [s.id, s.name] as [string, string])} placeholder="Padrão" />
      </Field>
      <h4>Limites</h4>
      <p className="muted small" style={{ marginTop: 0 }}>
        Vazio = ilimitado. Contatos, usuários, funis e cursos são verificados na criação; e-mails, SMS e chamadas de IA contam por mês-calendário.
      </p>
      <div className="grid3">
        {LIMIT_LABELS.map(([k, label]) => (
          <Field key={k} label={label}>
            <Input type="number" min={0} value={f.limits[k]} onChange={(v) => setF({ ...f, limits: { ...f.limits, [k]: v } })} placeholder="ilimitado" />
          </Field>
        ))}
      </div>

      <h4>Excedentes (e-mails, SMS e IA)</h4>
      <div className="grid3">
        {USAGE.map(([k, label]) => (
          <Field key={k} label={`${label} über dem Limit`} hint={f.overage[k] === 'bill' ? `Cliente paga ${resale(k)} por unidade` : undefined}>
            <Select value={f.overage[k]} onChange={(v) => setF({ ...f, overage: { ...f.overage, [k]: v } })} options={[['block', 'bloquear'], ['bill', 'cobrar excedente (Stripe)']]} />
          </Field>
        ))}
      </div>
      <Field label="Margem sobre seu custo (%)" hint={`vazio = padrão (${settings.markup_percent}%). Seus custos por unidade ficam em Configurações.`}>
        <Input type="number" min={0} value={f.markup_percent} onChange={(v) => setF({ ...f, markup_percent: v })} placeholder={String(settings.markup_percent)} />
      </Field>
      </MoreFields>
    </Modal>
  );
}

function Plans({ settings }: { settings: any }) {
  const plans = useLoad(() => api.get<any[]>('/api/saas/plans'), []);
  const [edit, setEdit] = useState<any>(null);
  if (!plans.data) return <Spinner />;
  return (
    <>
      <div className="actions" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <p className="muted" style={{ margin: 0 }}>
          Os planos definem quais recursos cada conta de cliente pode acessar e seus limites de uso. Os preços são sincronizados como produto e preços na sua conta Stripe.
        </p>
        <button className="btn" onClick={() => setEdit({})}>
          + Novo plano
        </button>
      </div>
      {plans.data.length ? (
        <div className="saas-plans">
          {plans.data.map((p) => (
            <div key={p.id} className={`card saas-plan-card${p.active ? '' : ' off'}`}>
              <div className="saas-plan-top">
                <h3>{p.name}</h3>
                <span>
                  {!p.active && <Badge>inativo</Badge>} {!p.public && <Badge tone="purple">oculto</Badge>}
                </span>
              </div>
              <div className="saas-price">
                {p.free ? 'Gratuito' : p.price_month_cents ? money(p.price_month_cents, p.currency) : money(p.price_year_cents, p.currency)}
                {!p.free && <span className="muted"> / {p.price_month_cents ? 'Mês' : 'Ano'}</span>}
              </div>
              <div className="muted small">
                {p.price_month_cents && p.price_year_cents ? `ou ${money(p.price_year_cents, p.currency)} / ano · ` : ''}
                {p.trial_days ? `${p.trial_days} dias de teste` : 'sem período de teste'}
              </div>
              <ul className="saas-limits">
                {LIMIT_LABELS.filter(([k]) => p.limits?.[k] !== undefined && p.limits?.[k] !== null).map(([k, label]) => (
                  <li key={k}>
                    {Number(p.limits[k]).toLocaleString('pt-BR')} {label}
                    {USAGE.some(([u]) => u === k) && p.overage?.[k] === 'bill' ? ' (+ Mehrverbrauch)' : ''}
                  </li>
                ))}
                <li>{p.features.length - 1} Bereiche</li>
              </ul>
              <div className="saas-plan-foot">
                <span className="muted small">
                  {p.subscribers} {p.subscribers === 1 ? 'Conta' : 'Contas'} ·{' '}
                  {p.sync_error ? (
                    <span title={p.sync_error} style={{ color: 'var(--red)' }}>
                      Erro do Stripe
                    </span>
                  ) : p.stripe_product_id ? (
                    'sincronizado com Stripe'
                  ) : settings.connected ? (
                    'ainda não sincronizado'
                  ) : (
                    'sem Stripe'
                  )}
                </span>
                <span className="actions">
                  {settings.connected && (
                    <button className="btn small ghost" title="Sincronizar com Stripe" onClick={() => act(() => api.post(`/api/saas/plans/${p.id}/sync`), 'Sincronizado').then(() => plans.reload())}>
                      <Icon name="refresh" size={14} />
                    </button>
                  )}
                  <button className="btn small secondary" onClick={() => setEdit(p)}>
                    Bearbeiten
                  </button>
                  {!p.subscribers && (
                    <button className="btn small ghost" title="Excluir" onClick={() => confirmAsk(`Excluir o plano “${p.name}”?`) && act(() => api.del(`/api/saas/plans/${p.id}`), 'Excluído').then(() => plans.reload())}>
                      <Icon name="trash" size={14} />
                    </button>
                  )}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty action={<button className="btn" onClick={() => setEdit({})}>Criar o primeiro plano</button>}>Nenhum plano cadastrado.</Empty>
      )}
      {edit && (
        <PlanEditor
          plan={edit.id ? edit : undefined}
          settings={settings}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            void plans.reload();
          }}
        />
      )}
    </>
  );
}

// --- accounts ---------------------------------------------------------------------------

function AccountEditor({ row, plans, onClose, onSaved }: { row: any; plans: any[]; onClose: () => void; onSaved: () => void }) {
  const sub = row.subscription;
  const stripeLive = sub?.billing === 'stripe' && sub.stripe_subscription && sub.status !== 'canceled';
  const [f, setF] = useState({ plan_id: sub?.plan_id ?? plans[0]?.id ?? '', interval: sub?.interval ?? 'month', status: sub?.billing === 'manual' ? sub.status : 'active', mode: 'manual', email: '' });
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<any>, ok: string, close = true) => {
    setBusy(true);
    const r = await act(fn, ok);
    setBusy(false);
    if (r && close) onSaved();
    return r;
  };
  const plan = plans.find((p) => p.id === f.plan_id);
  const intervals: string[] = plan?.intervals ?? ['month'];
  const iv = intervals.includes(f.interval) ? f.interval : intervals[0];
  return (
    <Modal title={`Tarif – ${row.name}`} onClose={onClose}>
      {sub && (
        <p>
          Atual: <strong>{row.plan?.name}</strong> <StatusBadge status={sub.status} /> {sub.billing === 'stripe' ? <Badge tone="blue">Stripe</Badge> : <Badge>sem Stripe</Badge>}
          {sub.cancel_at_period_end ? <Badge tone="yellow">endet {d(sub.current_period_end)}</Badge> : null}
        </p>
      )}
      <div className="grid2">
        <Field label="Plano">
          <Select value={f.plan_id} onChange={(v) => setF({ ...f, plan_id: v })} options={plans.map((p) => [p.id, p.name] as [string, string])} />
        </Field>
        <Field label="Cobrança">
          <Select value={iv} onChange={(v) => setF({ ...f, interval: v })} options={intervals.map((i) => [i, i === 'year' ? 'anual' : 'mensal'] as [string, string])} />
        </Field>
      </div>
      {stripeLive ? (
        <>
          <p className="muted small">Gerenciado pelo Stripe: alterar o plano atualiza a assinatura no Stripe (com cobrança proporcional). O status é informado pelo Stripe.</p>
          <div className="actions">
            <button className="btn" disabled={busy} onClick={() => run(() => api.put(`/api/saas/locations/${row.location_id}`, { plan_id: f.plan_id, interval: iv }), 'Plano alterado')}>
              Alterar plano
            </button>
            {sub.cancel_at_period_end ? (
              <button className="btn secondary" disabled={busy} onClick={() => run(() => api.post(`/api/saas/locations/${row.location_id}/cancel`, { undo: true }), 'Cancelamento desfeito')}>
                Desfazer cancelamento
              </button>
            ) : (
              <button className="btn secondary" disabled={busy} onClick={() => confirmAsk('Cancelar ao fim do período?') && run(() => api.post(`/api/saas/locations/${row.location_id}/cancel`, {}), 'Cancelado')}>
                Cancelar ao fim do período
              </button>
            )}
            <button className="btn ghost" disabled={busy} onClick={() => confirmAsk('Encerrar a assinatura agora? A conta ficará somente para leitura.') && run(() => api.post(`/api/saas/locations/${row.location_id}/cancel`, { now: true }), 'Encerrado')}>
              Sofort beenden
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="actions" style={{ margin: '4px 0 10px' }}>
            <label className="check">
              <input type="radio" checked={f.mode === 'manual'} onChange={() => setF({ ...f, mode: 'manual' })} /> Atribuir manualmente (sem Stripe)
            </label>
            <label className="check">
              <input type="radio" checked={f.mode === 'stripe'} onChange={() => setF({ ...f, mode: 'stripe' })} /> Enviar link de pagamento do Stripe ao cliente
            </label>
          </div>
          {f.mode === 'manual' ? (
            <>
              <Field label="Status" hint="por exemplo, “pausado” bloqueia a conta para acesso somente de leitura">
                <Select value={f.status} onChange={(v) => setF({ ...f, status: v })} options={Object.entries(SAAS_STATUS).map(([k, [l]]) => [k, l] as [string, string])} />
              </Field>
              <div className="actions">
                <button className="btn" disabled={busy || !f.plan_id} onClick={() => run(() => api.put(`/api/saas/locations/${row.location_id}`, { plan_id: f.plan_id, interval: iv, status: f.status }), 'Plano salvo')}>
                  Salvar
                </button>
                {sub && (
                  <button className="btn ghost" disabled={busy} onClick={() => confirmAsk('Remover o plano? A conta ficará sem limites.') && run(() => api.del(`/api/saas/locations/${row.location_id}`), 'Plano removido')}>
                    Remover plano
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <Field label="E-mail do cliente" hint="preenche o checkout do Stripe">
                <Input type="email" value={f.email} onChange={(v) => setF({ ...f, email: v })} placeholder="cliente@empresa.com.br" />
              </Field>
              <button
                className="btn"
                disabled={busy || !f.plan_id}
                onClick={async () => {
                  const r = await run(() => api.post(`/api/saas/locations/${row.location_id}/checkout`, { plan_id: f.plan_id, interval: iv, email: f.email }), 'Link criado', false);
                  if (r?.url) setLink(r.url);
                }}
              >
                Bezahllink erstellen
              </button>
              {link && (
                <div style={{ marginTop: 10 }}>
                  <CodeBox text={link} />
                  <p className="muted small">Envie o link ao cliente. Após o pagamento, a assinatura será registrada no Stripe e aparecerá aqui.</p>
                </div>
              )}
            </>
          )}
        </>
      )}
    </Modal>
  );
}

function Accounts() {
  const rows = useLoad(() => api.get<any[]>('/api/saas/locations'), []);
  const plans = useLoad(() => api.get<any[]>('/api/saas/plans'), []);
  const signups = useLoad(() => api.get<any[]>('/api/saas/signups'), []);
  const [edit, setEdit] = useState<any>(null);
  const [q, setQ] = useState('');
  if (!rows.data || !plans.data) return <Spinner />;
  const list = rows.data.filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <div className="actions" style={{ marginBottom: 12 }}>
        <Input value={q} onChange={setQ} placeholder="Buscar subconta…" style={{ maxWidth: 280 }} />
        <span className="muted small">Consumo: mês atual</span>
      </div>
      <div className="table-wrap">
        <table className="t">
          <thead>
            <tr>
              <th>Subconta</th>
              <th>Plano</th>
              <th>Status</th>
              <th>Renovação</th>
              <th>E-mails</th>
              <th>SMS</th>
              <th>KI</th>
              <th>MRR</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((r) => {
              const lim = (k: string) => (r.limits?.[k] === null || r.limits?.[k] === undefined ? '' : ` / ${Number(r.limits[k]).toLocaleString('pt-BR')}`);
              return (
                <tr key={r.location_id}>
                  <td>{r.name}</td>
                  <td>
                    {r.plan?.name ?? <span className="muted">–</span>}
                    {r.subscription && <div className="muted small">{r.subscription.billing === 'stripe' ? 'Stripe' : 'sem Stripe'} · {r.subscription.interval === 'year' ? 'anual' : 'mensal'}</div>}
                  </td>
                  <td>
                    {r.subscription ? <StatusBadge status={r.subscription.status} /> : <span className="muted">–</span>} {r.subscription?.cancel_at_period_end ? <Badge tone="yellow">cancelado</Badge> : null}
                  </td>
                  <td className="nowrap">{r.subscription?.current_period_end ? d(r.subscription.current_period_end) : '–'}</td>
                  {['emails', 'sms', 'ai'].map((k) => (
                    <td key={k} className="nowrap small">
                      {(r.usage?.[k] ?? 0).toLocaleString('pt-BR')}
                      <span className="muted">{lim(k)}</span>
                    </td>
                  ))}
                  <td className="nowrap">{r.mrr_cents ? money(r.mrr_cents) : '–'}</td>
                  <td>
                    <button className="btn small secondary" disabled={!plans.data!.length} onClick={() => setEdit(r)}>
                      Plano
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {signups.data && signups.data.length > 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <h3 style={{ marginTop: 0 }}>Cadastros pela página de inscrição</h3>
          <table className="t">
            <tbody>
              {signups.data.slice(0, 20).map((s) => (
                <tr key={s.id}>
                  <td className="nowrap muted small">{d(s.created_at)}</td>
                  <td>
                    {s.company}
                    <div className="muted small">{s.email}</div>
                  </td>
                  <td>{s.plan_name}</td>
                  <td>
                    <Badge tone={s.status === 'done' ? 'green' : s.status === 'failed' ? 'red' : 'gray'}>{s.status === 'done' ? 'criado' : s.status === 'failed' ? 'Erro' : 'aguardando pagamento'}</Badge>
                    {s.error && <div className="muted small">{s.error}</div>}
                  </td>
                  <td>
                    {s.status === 'done' && (
                      <button
                        className="btn small ghost"
                        onClick={async () => {
                          const r = await act(() => api.post(`/api/saas/signups/${s.id}/invite`), 'Novo convite criado');
                          if (r?.url) window.prompt('Einladungslink (7 Tage gültig):', r.url);
                        }}
                      >
                        Einladung neu
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && (
        <AccountEditor
          row={edit}
          plans={plans.data}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            void rows.reload();
          }}
        />
      )}
    </>
  );
}

// --- settings ---------------------------------------------------------------------------

const HOOK_EVENTS = ['checkout.session.completed', 'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted', 'invoice.paid', 'invoice.payment_failed'];

function Settings({ data, onChange }: { data: any; onChange: (s: any) => void }) {
  const snaps = useLoad(() => api.get<any[]>('/api/snapshots'), []);
  const locs = useLoad(() => api.get<any[]>('/api/saas/locations'), []);
  const [keys, setKeys] = useState({ secret_key: '', webhook_secret: '' });
  const [f, setF] = useState<any>(() => ({ ...data, unit_cost: { ...data.unit_cost } }));
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<any>(null);
  const save = async (body: any, ok = 'Salvo') => {
    setBusy(true);
    const r = await act(() => api.put('/api/saas/settings', body), ok);
    setBusy(false);
    if (r) {
      onChange(r);
      setF({ ...r, unit_cost: { ...r.unit_cost } });
    }
    return r;
  };
  return (
    <>
      <div className="card" style={{ maxWidth: 820 }}>
        <h2 style={{ marginTop: 0 }}>
          <Icon name="card" /> Agentur-Stripe {data.connected ? <Badge tone="green">conectado</Badge> : <Badge>não conectado</Badge>} {data.connected && <Badge tone={data.live ? 'blue' : 'yellow'}>{data.live ? 'Live' : 'Modo de teste'}</Badge>}
        </h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Sua conta Stripe para cobrar as assinaturas dos clientes — separada da conta Stripe que cada subconta eventualmente usa para suas próprias cobranças.
        </p>
        {data.account && (
          <p>
            Konto: <strong>{data.account.name}</strong> <span className="muted small">{data.account.id} · {data.key_hint}</span>
          </p>
        )}
        <Field label="Chave secreta" hint="Painel Stripe → Desenvolvedores → Chaves de API (para testes, sk_test_…)">
          <Input type="password" value={keys.secret_key} onChange={(v) => setKeys({ ...keys, secret_key: v.trim() })} placeholder={data.key_set ? `salvo (${data.key_hint}) — deixe vazio para manter` : 'sk_live_… ou sk_test_…'} autoComplete="off" />
        </Field>
        <h3>Webhook {data.webhook_set ? <Badge tone="green">configurado</Badge> : <Badge tone="yellow">ausente</Badge>}</h3>
        <MoreFields id="saas-webhook" label="Configurar webhook" values={[data.key_set && !data.webhook_set]}>
        <ol className="steps small">
          <li>Stripe → Desenvolvedores → Webhooks → “Adicionar endpoint”</li>
          <li>
            URL: <CodeBox text={data.webhook_url} />
          </li>
          <li>
            Ereignisse:{' '}
            {HOOK_EVENTS.map((e, i) => (
              <span key={e}>
                {i ? ', ' : ''}
                <code>{e}</code>
              </span>
            ))}
          </li>
          <li>Informe aqui o segredo de assinatura (whsec_…)</li>
        </ol>
        <Field label="Segredo de assinatura do webhook">
          <Input type="password" value={keys.webhook_secret} onChange={(v) => setKeys({ ...keys, webhook_secret: v.trim() })} placeholder={data.webhook_set ? 'salvo — deixe vazio para manter' : 'whsec_…'} autoComplete="off" />
        </Field>
        </MoreFields>
        <div className="actions">
          <button className="btn" disabled={busy || (!keys.secret_key && !keys.webhook_secret)} onClick={() => save(keys).then((r) => r && setKeys({ secret_key: '', webhook_secret: '' }))}>
            Salvar
          </button>
          <button className="btn secondary" disabled={busy || (!data.key_set && !keys.secret_key)} onClick={async () => setCheck(await act(() => api.post('/api/saas/settings/test', keys.secret_key ? { secret_key: keys.secret_key } : {})))}>
            Verbindung testen
          </button>
          {data.connected && (
            <button className="btn ghost" onClick={() => confirmAsk('Desconectar o Stripe da agência? Novas assinaturas e links de pagamento deixarão de funcionar.') && act(() => api.del('/api/saas/settings/stripe'), 'Desconectado').then((r) => r && onChange(r))}>
              Trennen
            </button>
          )}
        </div>
        {check && (
          <p className="small">
            <Badge tone="green">✓ Verbindung klappt</Badge> {check.account.name} ({check.live ? 'Live' : 'Modo de teste'})
          </p>
        )}
      </div>

      <div className="card" style={{ maxWidth: 820 }}>
        <h2 style={{ marginTop: 0 }}>Página de cadastro</h2>
        <Check checked={!!f.signup_enabled} onChange={(v) => setF({ ...f, signup_enabled: v })} label="Ativar página de cadastro — clientes escolhem um plano por conta própria" />
        <Field label="Endereço" hint="também funciona no domínio personalizado do aplicativo">
          <div className="actions">
            <CodeBox text={data.signup_url} />
            <a className="btn small secondary" href="/signup" target="_blank" rel="noopener">
              Abrir
            </a>
          </div>
        </Field>
        <Field label="Título">
          <Input value={f.signup_title} onChange={(v) => setF({ ...f, signup_title: v })} placeholder="Comece agora" />
        </Field>
        <Field label="Texto abaixo do título">
          <Textarea value={f.signup_text} onChange={(v) => setF({ ...f, signup_text: v })} rows={2} />
        </Field>
        <MoreFields id="saas-signup" values={[f.terms_url, f.default_snapshot_id, f.mail_location_id, f.activate_workflows]}>
        <Field label="Link para seus termos e condições" hint="o cliente precisará aceitá-los">
          <Input value={f.terms_url} onChange={(v) => setF({ ...f, terms_url: v })} placeholder="https://…" />
        </Field>
        <div className="grid2">
          <Field label="Modelo inicial padrão para novas contas" hint="se o plano não tiver um próprio">
            <Select value={f.default_snapshot_id} onChange={(v) => setF({ ...f, default_snapshot_id: v })} options={(snaps.data ?? []).map((s) => [s.id, s.name] as [string, string])} placeholder="nenhum (conta vazia)" />
          </Field>
          <Field label="Enviar convites por e-mail usando" hint="as configurações de e-mail (SMTP) dessa conta serão usadas">
            <Select value={f.mail_location_id} onChange={(v) => setF({ ...f, mail_location_id: v })} options={(locs.data ?? []).map((l) => [l.location_id, l.name] as [string, string])} placeholder="a nova subconta" />
          </Field>
        </div>
        <Check checked={!!f.activate_workflows} onChange={(v) => setF({ ...f, activate_workflows: v })} label="Ativar as automações do modelo inicial agora (caso contrário, ficam como rascunho)" />
        </MoreFields>
      </div>

      <div className="card" style={{ maxWidth: 820 }}>
        <h2 style={{ marginTop: 0 }}>Atraso de pagamento e cobrança de excedentes</h2>
        <div className="grid2">
          <Field label="Prazo de tolerância para pagamento pendente (dias)" hint="depois disso, a conta será pausada (somente leitura)">
            <Input type="number" min={0} max={60} value={f.grace_days} onChange={(v) => setF({ ...f, grace_days: v })} />
          </Field>
        </div>
        <MoreFields id="saas-costs" label="Margem e seus custos">
        <div className="grid2">
          <Field label="Margem padrão (%)" hint="aplicada ao custo de excedentes">
            <Input type="number" min={0} value={f.markup_percent} onChange={(v) => setF({ ...f, markup_percent: v })} />
          </Field>
        </div>
        <div className="grid3">
          {USAGE.map(([k, label]) => (
            <Field key={k} label={`Deine Kosten je ${label === 'E-mails' ? 'E-mail' : label === 'Chamadas de IA' ? 'chamada de IA' : 'SMS'} (Cent)`}>
              <Input value={String(f.unit_cost?.[k] ?? '').replace('.', ',')} onChange={(v) => setF({ ...f, unit_cost: { ...f.unit_cost, [k]: v } })} inputMode="decimal" />
            </Field>
          ))}
        </div>
        <p className="muted small">Os excedentes do mês são adicionados à próxima fatura Stripe do cliente após o fechamento do mês.</p>
        </MoreFields>
        <button
          className="btn"
          disabled={busy}
          onClick={() =>
            save({
              signup_enabled: f.signup_enabled,
              signup_title: f.signup_title,
              signup_text: f.signup_text,
              terms_url: f.terms_url,
              default_snapshot_id: f.default_snapshot_id,
              mail_location_id: f.mail_location_id,
              activate_workflows: f.activate_workflows,
              grace_days: Number(f.grace_days),
              markup_percent: Number(f.markup_percent),
              unit_cost: Object.fromEntries(USAGE.map(([k]) => [k, String(f.unit_cost?.[k] ?? 0).replace(',', '.')])),
            })
          }
        >
          Salvar configurações
        </button>
      </div>
    </>
  );
}

export function SaasAdmin() {
  const [tab, setTab] = useState('overview');
  const settings = useLoad(() => api.get('/api/saas/settings'), []);
  if (!settings.data) return <Spinner />;
  return (
    <>
      <div className="saas-subtabs" data-tour="saas-tabs">
        <Tabs
          tabs={[
            ['overview', 'Visão geral'],
            ['plans', 'Planos'],
            ['accounts', 'Assinaturas dos clientes'],
            ['settings', 'Configurações'],
          ]}
          value={tab}
          onChange={setTab}
        />
        {settings.data.signup_enabled && <Copy text={settings.data.signup_url} label="Copiar link de cadastro" />}
      </div>
      {tab === 'overview' && <Overview goSettings={() => setTab('settings')} />}
      {tab === 'plans' && <Plans settings={settings.data} />}
      {tab === 'accounts' && <Accounts />}
      {tab === 'settings' && <Settings data={settings.data} onChange={settings.setData} />}
    </>
  );
}
