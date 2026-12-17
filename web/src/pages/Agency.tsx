import { useState } from 'react';
import { ago, api, d, dt, euro } from '../api';
import { useSession, type Branding } from '../session';
import { useAppInfo } from '../demo';
import { LearnLink } from '../tour/learn';
import { AcademyWelcome } from '../tour/welcome';
// The default tab is in this chunk; every other tab loads when opened (web/src/lazy.tsx).
import { PageSuspense, lazyPages } from '../lazy';
const { AllTasks, ApiAndMcp, AuditLog, MailAccounts } = lazyPages(() => import('./AgencyPlatform'), 'AllTasks', 'ApiAndMcp', 'AuditLog', 'MailAccounts');
import { ProjectsOverview } from './Project';
const { AllContacts, AllDeals } = lazyPages(() => import('./AgencyLists'), 'AllContacts', 'AllDeals');
const { AgencyDocs } = lazyPages(() => import('./Docs'), 'AgencyDocs');
const { SupabaseMirror } = lazyPages(() => import('./SupabaseMirror'), 'SupabaseMirror');
const { SaasAdmin } = lazyPages(() => import('./Saas'), 'SaasAdmin');
const { CloudConsole } = lazyPages(() => import('./CloudConsole'), 'CloudConsole');
const { OAuthApps } = lazyPages(() => import('./OAuthConnect'), 'OAuthApps');
const { MailboxAgencyCard } = lazyPages(() => import('./Mailboxes'), 'MailboxAgencyCard');
const { LoginSettings } = lazyPages(() => import('./LoginSettings'), 'LoginSettings');
const { TodoistSync } = lazyPages(() => import('./TodoistSync'), 'TodoistSync');
const { OpenShortsSetup } = lazyPages(() => import('./VideoStudio'), 'OpenShortsSetup');
const { AgencyIntegrationsHub } = lazyPages(() => import('./Integrations'), 'AgencyIntegrationsHub');
const { AiTools } = lazyPages(() => import('./AiTools'), 'AiTools');
const { AiConnections } = lazyPages(() => import('./AiConnections'), 'AiConnections');
const { ComposioAgencySetup } = lazyPages(() => import('./Composio'), 'ComposioAgencySetup');
const { NangoAgencySetup } = lazyPages(() => import('./Nango'), 'NangoAgencySetup');
const { CogneeAgencySetup } = lazyPages(() => import('./CogneeAgency'), 'CogneeAgencySetup');
const { McpServers } = lazyPages(() => import('./McpServers'), 'McpServers');
const { PartnerLinks } = lazyPages(() => import('./PartnerLinks'), 'PartnerLinks');
const { BrandingLook, LogoPreview, LogoSet } = lazyPages(() => import('../theme/BrandingLook'), 'BrandingLook', 'LogoPreview', 'LogoSet');
import { SignupLink } from '../referrals';
import { Badge, Check, CodeBox, Empty, Field, Input, Modal, PageHead, Select, Spinner, Textarea, act, confirmAsk, navigate, toast, useLoad } from '../ui';
import { SnapshotTemplates } from './SnapshotTemplates';
import { Slot } from '../slots';
import { AgencyTabs } from '../areas/SettingsTabs';
import { MoreFields } from '../areas/fields';
import { DEFAULT_CLIENT_PERMS, PermissionPicker } from './PermissionPicker';
const { AgencyFeedback } = lazyPages(() => import('./FeedbackAdmin'), 'AgencyFeedback');
const { SystemHealth } = lazyPages(() => import('./SystemHealth'), 'SystemHealth');
const { UmzugAssistent } = lazyPages(() => import('./UmzugAssistent'), 'UmzugAssistent');


export function DomainBadge({ status }: { status?: { status: string; message?: string } }) {
  if (!status) return null;
  const map: Record<string, [string, any]> = {
    active: ['HTTPS ativo', 'green'],
    pending_dns: ['wartet auf DNS', 'yellow'],
    pending: ['wird eingerichtet', 'blue'],
    unverified: ['nicht bestätigt', 'yellow'],
    error: ['Erro', 'red'],
  };
  const [label, tone] = map[status.status] ?? [status.status, 'gray'];
  return (
    <span title={status.message}>
      <Badge tone={tone}>{label}</Badge>
    </span>
  );
}

function randomPassword() {
  const a = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint32Array(14)), (n) => a[n % a.length]).join('');
}


function NewClient({ snapshots, onClose, onDone }: { snapshots: any[]; onClose: () => void; onDone: (r: any) => void }) {
  const [f, setF] = useState<any>({ name: '', timezone: 'America/Sao_Paulo', email: '', phone: '', website: '', snapshot_id: '', activate_workflows: false });
  const [login, setLogin] = useState(false);
  const [u, setU] = useState<any>({ email: '', name: '', password: randomPassword(), permissions: DEFAULT_CLIENT_PERMS });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const r = await act(() => api.post('/api/agency/clients', { ...f, user: login ? u : undefined }));
    setBusy(false);
    if (r) onDone({ ...r, password: login ? u.password : undefined });
  };
  return (
    <Modal
      title="Novo cliente"
      onClose={onClose}
      wide
      footer={
        <button className="btn" disabled={!f.name || busy} onClick={save}>
          Kunde anlegen
        </button>
      }
    >
      <div className="grid2">
        <Field label="Nome da empresa *">
          <Input value={f.name} onChange={(v) => setF({ ...f, name: v })} autoFocus />
        </Field>
        <Field label="E-mail da empresa (recebe notificações)">
          <Input value={f.email} onChange={(v) => setF({ ...f, email: v })} />
        </Field>
      </div>
      <MoreFields id="agency-new-client" values={[f.website, f.timezone !== 'America/Sao_Paulo' && f.timezone]}>
        <div className="grid2">
          <Field label="Fuso horário">
            <Input value={f.timezone} onChange={(v) => setF({ ...f, timezone: v })} />
          </Field>
          <Field label="Site">
            <Input value={f.website} onChange={(v) => setF({ ...f, website: v })} />
          </Field>
        </div>
      </MoreFields>
      <Field label="Modelo inicial (snapshot)" hint="Copia sites (com blog), funis, formulários, calendários, automações, pipelines, modelos, cursos e grupos da comunidade — não copia contatos, participantes nem publicações.">
        <Select value={f.snapshot_id} onChange={(v) => setF({ ...f, snapshot_id: v })} placeholder="– começar vazio –" options={snapshots.map((s) => [s.id, `${s.name} (${s.summary.funnels} sites/funis, ${s.summary.workflows} Workflows)`])} />
      </Field>
      {f.snapshot_id && <Check checked={f.activate_workflows} onChange={(v) => setF({ ...f, activate_workflows: v })} label="Ativar automações agora (caso contrário, ficam como rascunho)" />}
      <hr />
      <Check checked={login} onChange={setLogin} label="Criar acesso para o cliente" />
      {login && (
        <>
          <div className="grid3">
            <Field label="E-mail">
              <Input value={u.email} onChange={(v) => setU({ ...u, email: v })} />
            </Field>
            <Field label="Nome">
              <Input value={u.name} onChange={(v) => setU({ ...u, name: v })} />
            </Field>
            <Field label="Senha">
              <Input value={u.password} onChange={(v) => setU({ ...u, password: v })} />
            </Field>
          </div>
          <MoreFields id="agency-new-client-perms" label="Restringir recursos">
            <Field label="Pode visualizar">
              <PermissionPicker value={u.permissions} onChange={(v) => setU({ ...u, permissions: v })} />
            </Field>
          </MoreFields>
        </>
      )}
    </Modal>
  );
}

function Clients() {
  const session = useSession();
  const overview = useLoad(() => api.get<any[]>('/api/agency/overview'), []);
  const snapshots = useLoad(() => api.get<any[]>('/api/snapshots'), []);
  const [modal, setModal] = useState(false);
  const [done, setDone] = useState<any>(null);
  const [brand, setBrand] = useState<any>(null);
  const open = (id: string) => session.switchLocation(id);
  if (!overview.data) return <Spinner />;
  const list = overview.data;
  return (
    <>
      <div className="row" style={{ marginBottom: 12, justifyContent: 'space-between' }}>
        <span className="muted">
          {list.length} clientes · {list.reduce((n, l) => n + l.contacts, 0)} contatos · {list.reduce((n, l) => n + l.funnels.length, 0)} sites/funis
        </span>
        <button className="btn" data-tour="clients-new" onClick={() => setModal(true)}>
          + Neuer Kunde
        </button>
      </div>
      <div className="table-wrap" data-tour="clients-list">
        <table className="t">
          <thead>
            <tr>
              <th>Cliente</th>
              <th>Contatos</th>
              <th>Leads (30 dias)</th>
              <th>Funil</th>
              <th>Agendamentos</th>
              <th>Sites e funis</th>
              <th>Acessos</th>
              <th>Ativo</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {list.map((l) => (
              <tr key={l.id}>
                <td>
                  <strong>{l.name}</strong>
                  {l.unread > 0 && (
                    <>
                      {' '}
                      <Badge tone="blue">{l.unread} ungelesen</Badge>
                    </>
                  )}
                  <div className="muted small">seit {d(l.created_at)}</div>
                </td>
                <td>{l.contacts}</td>
                <td>
                  {l.new_contacts} <span className="muted small">· {l.submissions} Formulare</span>
                </td>
                <td>{euro(l.open_value)}</td>
                <td>{l.appointments}</td>
                <td className="small">
                  {l.funnels.map((f: any) => (
                    <div key={f.id}>
                      <a href={f.url} target="_blank" rel="noreferrer">
                        {f.domain || f.name}
                      </a>{' '}
                      {f.domain && <DomainBadge status={f.domain_status} />}
                    </div>
                  ))}
                  {!l.funnels.length && <span className="muted">–</span>}
                </td>
                <td>{l.users}</td>
                <td className="muted small">{l.last_activity ? ago(l.last_activity) : '–'}</td>
                <td className="actions">
                  <button className="btn small" onClick={() => open(l.id)}>
                    Öffnen
                  </button>
                  <button
                    className="btn small secondary"
                    onClick={async () => {
                      const r = await act(() => api.post('/api/snapshots', { location_id: l.id, name: `${l.name} – Vorlage` }), 'Modelo inicial criado');
                      if (r) snapshots.reload();
                    }}
                  >
                    Als Vorlage
                  </button>
                  <button className="btn small secondary" onClick={() => setBrand(l)}>
                    Branding
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {brand && (
        <Modal title={`Branding: ${brand.name}`} onClose={() => setBrand(null)} wide>
          <BrandingSettings locationId={brand.id} onSaved={() => setBrand(null)} />
        </Modal>
      )}
      {modal && (
        <NewClient
          snapshots={snapshots.data ?? []}
          onClose={() => setModal(false)}
          onDone={(r) => {
            setModal(false);
            setDone(r);
            overview.reload();
            session.reload();
          }}
        />
      )}
      {done && (
        <Modal title={`${done.location.name} foi criada`} onClose={() => setDone(null)} footer={<button className="btn" onClick={() => (setDone(null), open(done.location.id))}>Abrir cliente</button>}>
          {done.created && (
            <p>
              Do modelo inicial: {done.created.funnels.length} sites/funis, {done.created.forms.length} Formulare, {done.created.calendars.length} Kalender, {done.created.workflows.length} Workflows.
            </p>
          )}
          {done.user && (
            <>
              <p>Acesso do cliente (anote agora; a senha não será exibida novamente):</p>
              <CodeBox text={`${location.origin}/app  ·  ${done.user.email}  ·  ${done.password}`} />
            </>
          )}
          <p className="muted">Próximo passo: acesse Funis e sites do cliente e configure o domínio.</p>
        </Modal>
      )}
    </>
  );
}

/** A snapshot made with "Levar conhecimento" (agents, notes, wiki, help centre, learnings – server/modules/knowledge-snapshot.ts). */
const hasKnowledge = (s: any) => !!(s?.summary?.agents || s?.summary?.memories || s?.summary?.wiki_pages || s?.summary?.kb_articles || s?.summary?.learnings);

function Snapshots() {
  const session = useSession();
  const list = useLoad(() => api.get<any[]>('/api/snapshots'), []);
  const [src, setSrc] = useState(session.locationId);
  const [nameV, setName] = useState('');
  const [apply, setApply] = useState<any>(null);
  const [target, setTarget] = useState('');
  const [activate, setActivate] = useState(false);
  const [knowledge, setKnowledge] = useState(false);
  const [lang, setLang] = useState('');
  const importFile = async (file: File) => {
    const text = await file.text();
    let name = file.name.replace(/\.json$/, '');
    try {
      name = JSON.parse(text).name || name;
    } catch {
      /* the server reports bad files */
    }
    const r = await act(() => api.post('/api/snapshots/import', { name, data: text }), 'Modelo inicial importado');
    if (r) list.reload();
  };
  return (
    <>
      <SnapshotTemplates />
      <p className="muted">Um modelo inicial é um pacote de partida: sites com artigos, funis, formulários, calendários, automações, pipelines, modelos, produtos, campos personalizados, cursos (módulos e aulas) e a estrutura dos grupos da comunidade de uma subconta — sem contatos, alunos ou publicações da comunidade. Assim você cria novas contas de clientes em segundos.</p>
      <p className="muted">
        <b>Levar conhecimento</b> também inclui o conhecimento acumulado: agentes de IA e suas instruções, memória e notas salvas, wiki, artigos de ajuda e uma página de aprendizados com seus indicadores (melhores assuntos, origens de leads e canais). Ideal para uma nova região ou marca — tudo pode ser traduzido ao aplicar o modelo. Esses modelos contêm conhecimento interno: não os compartilhe com clientes.
      </p>
      <div className="card row" style={{ alignItems: 'flex-end' }} data-tour="snapshots-create">
        <Field label="Da subconta">
          <Select value={src} onChange={setSrc} options={session.locations.map((l) => [l.id, l.name])} />
        </Field>
        <div className="grow">
          <Field label="Nome">
            <Input value={nameV} onChange={setName} placeholder="z. B. Handwerker-Website" />
          </Field>
        </div>
        <button className="btn" style={{ marginBottom: 12 }} onClick={() => act(() => api.post('/api/snapshots', { location_id: src, name: nameV, include_knowledge: knowledge }), 'Modelo inicial criado').then(() => (setName(''), list.reload()))}>
          Snapshot erstellen
        </button>
        <div style={{ marginBottom: 12 }}>
          <Check checked={knowledge} onChange={setKnowledge} label="Levar conhecimento" />
        </div>
        <label className="btn secondary" style={{ marginBottom: 12 }}>
          JSON importieren
          <input type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
        </label>
      </div>
      {list.data?.length ? (
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table className="t">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Conteúdo</th>
                <th>Criado em</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((s) => (
                <tr key={s.id}>
                  <td>
                    <strong>{s.name}</strong>
                    {s.description && <div className="muted small">{s.description}</div>}
                  </td>
                  <td className="small">
                    {s.summary.funnels} sites/funis ({s.summary.pages} Seiten) · {s.summary.forms} Formulare · {s.summary.calendars} Kalender · {s.summary.workflows} Workflows · {s.summary.pipelines} Pipelines · {s.summary.templates} Vorlagen
                    {s.summary.blog_posts ? ` · ${s.summary.blog_posts} Blog-Beiträge` : ''}
                    {s.summary.courses ? ` · ${s.summary.courses} Kurse (${s.summary.lessons} Lektionen)` : ''}
                    {s.summary.community_groups ? ` · ${s.summary.community_groups} Community-Gruppen` : ''}
                    {hasKnowledge(s) && (
                      <div className="muted">
                        Conhecimento: {s.summary.agents} KI-Agenten · {s.summary.memories} Notizen · {s.summary.wiki_pages} Wiki-Seiten · {s.summary.kb_articles} Hilfe-Artikel{s.summary.learnings ? ' · Learnings-Seite' : ''}
                      </div>
                    )}
                  </td>
                  <td className="muted">{dt(s.created_at)}</td>
                  <td className="actions">
                    <button className="btn small" onClick={() => (setApply(s), setTarget(''), setLang(''))}>
                      Anwenden
                    </button>
                    <a className="btn small secondary" href={`/api/snapshots/${s.id}/download`}>
                      Download
                    </a>
                    <button className="btn small ghost" onClick={() => confirmAsk('Excluir o modelo inicial?') && act(() => api.del(`/api/snapshots/${s.id}`)).then(list.reload)}>
                      Löschen
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>Nenhum modelo inicial ainda. Crie um cliente de exemplo com site e automações e salve-o como modelo.</Empty>
      )}
      {apply && (
        <Modal
          title={`„${apply.name}“ anwenden`}
          onClose={() => setApply(null)}
          footer={
            <button
              className="btn"
              disabled={!target}
              onClick={async () => {
                const r = await act(() => api.post(`/api/snapshots/${apply.id}/apply`, { location_id: target, activate_workflows: activate, translate_to: lang }));
                if (r) {
                  const k = hasKnowledge(apply) ? `, ${r.knowledge_agents ?? 0} KI-Agenten, ${r.knowledge_wiki ?? 0} Wiki-Seiten${r.translated ? `, ${r.translated} Texte übersetzt` : ''}` : '';
                  toast(`Copiado: ${r.funnels.length} sites/funis, ${r.forms.length} Formulare, ${r.workflows.length} Workflows${k}`);
                  setApply(null);
                }
              }}
            >
              Hinzufügen
            </button>
          }
        >
          <p className="muted">Adiciona tudo como cópia à subconta. O conteúdo existente permanece inalterado.</p>
          <Field label="Subconta de destino">
            <Select value={target} onChange={setTarget} placeholder="selecionar…" options={session.locations.map((l) => [l.id, l.name])} />
          </Field>
          <Check checked={activate} onChange={setActivate} label="Ativar automações imediatamente" />
          {hasKnowledge(apply) && (
            <Field label="Traduzir conhecimento para" hint="Instruções dos agentes, notas, wiki, artigos de ajuda e aprendizados — usando o assistente de IA da subconta de destino (consome créditos de IA). Em branco: importar sem traduzir.">
              <Select value={lang} onChange={setLang} options={[['', '– não traduzir –'], ['Inglês', 'Inglês'], ['Francês', 'Francês'], ['Espanhol', 'Espanhol'], ['Italiano', 'Italiano'], ['Holandês', 'Holandês'], ['Polonês', 'Polonês'], ['Alemão', 'Alemão']]} />
            </Field>
          )}
        </Modal>
      )}
    </>
  );
}

function Domains() {
  const data = useLoad(() => api.get('/api/agency/domains'), []);
  if (!data.data) return <Spinner />;
  const { server_ip, agent, domains } = data.data;
  return (
    <>
      <div className="card" data-tour="domains-howto">
        <h2>Como colocar o domínio do cliente no ar</h2>
        <ol>
          <li>No cliente, acesse Funis e sites → Configurações e domínio e informe o domínio (ex.:  <code>malerbetrieb-meier.de</code>).</li>
          <li>
            No provedor do domínio, crie um <strong>registro A</strong> apontando para <code>{server_ip || 'o IP do servidor'}</code> — para <code>@</code> e <code>www</code>.
          </li>
          <li>Pronto: em alguns minutos, o agente de domínio configura o nginx e o certificado SSL. O status aparecerá abaixo.</li>
        </ol>
        {!agent && <p style={{ color: 'var(--red)' }}>O agente de domínio não está configurado neste servidor (falta PGHL_AGENT_TOKEN). Nesse caso, os domínios precisam ser adicionados manualmente ao proxy.</p>}
      </div>
      <div className="table-wrap" style={{ marginTop: 12 }} data-tour="domains-list">
        <table className="t">
          <thead>
            <tr>
              <th>Domínio</th>
              <th>Tipo</th>
              <th>Cliente</th>
              <th>Status</th>
              <th>Verificado</th>
            </tr>
          </thead>
          <tbody>
            {domains.map((x: any) => (
              <tr key={x.domain}>
                <td>
                  <a href={`https://${x.domain}`} target="_blank" rel="noreferrer">
                    {x.domain}
                  </a>
                  {x.alias && <div className="muted small">+ {x.alias}</div>}
                </td>
                <td>{x.kind === 'app' ? 'Aplicativo da agência' : 'Site/funil'}</td>
                <td>{x.location ?? '–'}</td>
                <td>
                  <DomainBadge status={x} />
                  <div className="muted small">{x.message}</div>
                </td>
                <td className="muted">{x.checked_at ? ago(x.checked_at) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!domains.length && <Empty>Nenhum domínio próprio cadastrado.</Empty>}
      </div>
      <p>
        <button className="btn small secondary" onClick={() => data.reload()}>
          Aktualisieren
        </button>
      </p>
    </>
  );
}

function BrandingSettings({ locationId, onSaved }: { locationId?: string; onSaved?: () => void }) {
  const session = useSession();
  const url = locationId ? `/api/agency/locations/${locationId}/branding` : '/api/agency/branding';
  const b = useLoad(() => api.get(url), [url]);
  const agency = useLoad(() => (locationId ? api.get('/api/agency/branding') : Promise.resolve(null)), [locationId]);
  const info = useLoad(() => api.get('/api/agency/domains'), []);
  if (!b.data || (locationId && !agency.data)) return <Spinner />;
  const v = b.data;
  const fb = agency.data ?? {};
  const shown = { ...v, name: v.name || fb.name || '', color: v.color || fb.color || '#2563eb', logo_url: v.logo_url || fb.logo_url || '' };
  const set = (p: any) => b.setData({ ...v, ...p });
  // The client's own values over the agency's: what the logins actually see.
  const merged = (locationId ? { ...fb, ...Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '' && x !== undefined && x !== null)) } : v) as Branding;
  return (
    <>
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <div className="card" style={{ flex: '2 1 420px' }} data-tour="branding-form">
        <div className="grid2">
          <Field label={locationId ? 'Nome do aplicativo deste cliente' : 'Nome da sua agência/aplicativo'}>
            <Input value={v.name} onChange={(x) => set({ name: x })} placeholder={fb.name} />
          </Field>
          <Field label="Cor da marca">
            <input type="color" value={shown.color} onChange={(e) => set({ color: e.target.value })} />
            {locationId && v.color && (
              <button className="btn small secondary" onClick={() => set({ color: '' })}>
                Agentur-Farbe
              </button>
            )}
          </Field>
        </div>
        <h3 style={{ margin: '4px 0 8px' }}>Logos e favicon</h3>
        <LogoSet v={v as Branding} fb={fb} set={set} client={!!locationId} />
        <MoreFields id="agency-branding-login" label="Textos da página de acesso" values={[v.login_title, v.login_text, v.support_email]}>
          <Field label="Título da página de acesso">
            <Input value={v.login_title} onChange={(x) => set({ login_title: x })} placeholder={`Anmelden bei ${shown.name}`} />
          </Field>
          <Field label="Texto da página de acesso">
            <Textarea value={v.login_text} onChange={(x) => set({ login_text: x })} rows={2} placeholder="Boas-vindas ao seu portal do cliente." />
          </Field>
          <Field label="E-mail de suporte (na página de acesso)">
            <Input value={v.support_email} onChange={(x) => set({ support_email: x })} />
          </Field>
        </MoreFields>
        <Field
          tour="branding-domain"
          label={locationId ? 'Domínio de acesso do cliente (opcional)' : 'Domínio próprio do aplicativo'}
          hint={
            locationId ? (
              <>
                ex.: <code>crm.cliente.com.br</code> — registro A apontando para <code>{info.data?.server_ip || 'o IP do servidor'}</code>. A página de acesso exibirá a marca do cliente.
              </>
            ) : (
              <>
                ex.: <code>app.suaagencia.com.br</code> — registro A apontando para <code>{info.data?.server_ip || 'o IP do servidor'}</code>. Os clientes acessarão por esse endereço, e os links de e-mail (agendamentos e faturas) usarão esse domínio quando o HTTPS estiver ativo.
              </>
            )
          }
        >
          <Input value={v.app_domain} onChange={(x) => set({ app_domain: x })} />
        </Field>
        {v.app_domain && <DomainBadge status={v.app_domain_status} />}
        <p>
          <button
            className="btn"
            onClick={async () => {
              const r = await act(() => api.patch(url, v), 'Identidade visual salva');
              if (r) {
                b.setData(r);
                if (onSaved) onSaved();
                else session.reload();
              }
            }}
          >
            Speichern
          </button>
        </p>
      </div>
      <div className="card" style={{ flex: '1 1 260px' }} data-tour="branding-preview">
        <h2>Prévia</h2>
        <LogoPreview shown={{ ...merged, name: shown.name, color: shown.color }} />
        <p className="muted small">{locationId ? 'É isso que os clientes verão ao entrar. Campos vazios usam a identidade visual da sua agência.' : 'Depois disso, “HyperLevel” não aparecerá mais, inclusive nas páginas de acesso dos clientes.'}</p>
      </div>
    </div>
    <BrandingLook locationId={locationId} />
    </>
  );
}

function Integrations() {
  const s = useLoad(() => api.get<any>('/api/agency/social'), []);
  const locs = useLoad(() => api.get<any[]>('/api/agency/overview'), []);
  const [url, setUrl] = useState<string | null>(null);
  const [key, setKey] = useState('');
  if (!s.data || !locs.data) return <Spinner />;
  const v = s.data;
  return (
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <div className="card" style={{ flex: '1 1 340px' }} data-tour="integrations-postiz">
        <h2>Postiz (Social Planner) <SignupLink id="postiz" /></h2>
        <p className="muted small">O Postiz publica as postagens. Seus clientes programam pelo Planejador de redes sociais sem precisar acessar o Postiz.</p>
        <Field label="Endereço">
          <Input value={url ?? v.url} onChange={setUrl} placeholder="https://postiz.suaagencia.com.br" />
        </Field>
        <Field label="Chave de API" hint="Postiz → Configurações → API pública">
          <Input type="password" value={key} onChange={setKey} placeholder={v.key_set ? '•••••••• (gespeichert)' : ''} autoComplete="off" />
        </Field>
        <p>
          <button
            className="btn"
            onClick={async () => {
              const r = await act(() => api.patch('/api/agency/social', { url: url ?? v.url, ...(key ? { api_key: key } : {}) }), 'Conectado');
              if (r) (setKey(''), setUrl(null), s.reload());
            }}
          >
            Speichern & testen
          </button>{' '}
          {v.key_set && (v.connected ? <Badge tone="green">verbunden</Badge> : <Badge tone="red">{v.error || 'indisponível'}</Badge>)}
        </p>
      </div>
      {v.connected && (
        <div className="card" style={{ flex: '2 1 480px' }}>
          <h2>Canais → Projetos</h2>
          <p className="muted small">Um canal pode atender a vários projetos (por exemplo, sua conta do X para a agência e para um produto). Quando um cliente conecta um canal, ele é associado automaticamente.</p>
          {v.channels.length ? (
            <table className="t">
              <tbody>
                {v.channels.map((c: any) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.name}</strong> <span className="muted small">{c.identifier}{c.profile ? ` · ${c.profile}` : ''}</span>
                      {!c.supported && <div className="muted small">Agendamento disponível apenas no Postiz (vídeo/newsletter)</div>}
                    </td>
                    <td style={{ width: 280 }}>
                      <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                        {(c.location_ids ?? []).map((id: string) => (
                          <span key={id} className="social-chip" style={{ padding: '2px 8px' }}>
                            {locs.data!.find((l: any) => l.id === id)?.name ?? id}
                            <button
                              className="btn small ghost"
                              style={{ padding: '0 4px' }}
                              aria-label="Remover associação"
                              onClick={async () => (await act(() => api.put(`/api/agency/social/channels/${c.id}`, { location_ids: c.location_ids.filter((x: string) => x !== id) }), 'Removido')) && s.reload()}
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                      </div>
                      <Select
                        value=""
                        placeholder="+ Projekt zuordnen"
                        onChange={async (loc) => {
                          if (loc && (await act(() => api.put(`/api/agency/social/channels/${c.id}`, { location_ids: [...(c.location_ids ?? []), loc] }), 'Associado'))) s.reload();
                        }}
                        options={locs.data!.filter((l: any) => !(c.location_ids ?? []).includes(l.id)).map((l: any) => [l.id, l.name])}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>Ainda não há canais conectados ao Postiz.</Empty>
          )}
        </div>
      )}
    </div>
  );
}

export function Agency({ tab = 'projects' }: { tab?: string }) {
  const cloud = !!useAppInfo()?.cloud?.enabled;
  return (
    <>
      <PageHead title="Agência" sub="Todos os projetos e clientes, modelos, domínios, white-label, API e auditoria em um só lugar">
        <LearnLink label="learn" />
      </PageHead>
      {tab === 'projects' && <AcademyWelcome />}
      <AgencyTabs
        tabs={[
          ['projects', 'Projetos'],
          ['contacts', 'Contatos'],
          ['deals', 'Negócios'],
          ['tasks', 'Tarefas'],
          ['docs', 'Documentos'],
          ['clients', 'Clientes'],
          ['saas', 'SaaS'],
          ...(cloud ? ([['cloud', 'Cloud']] as [string, string][]) : []),
          ['snapshots', 'Modelos iniciais'],
          ['umzug', 'Migração'],
          ['domains', 'Domínios'],
          ['branding', 'White-Label'],
          ['login', 'Acesso'],
          ['integrations', 'Integrações'],
          ['partner-links', 'Links de parceiros'],
          ['api', 'API & MCP'],
          ['mcp-servers', 'Servidores MCP'],
          ['ai-tools', 'Ferramentas de IA'],
          ['ai-providers', 'Provedores de IA (BYOK)'],
          ['feedback', 'Erros e sugestões'],
          ['audit', 'Auditoria'],
          ['system', 'System'],
        ]}
        value={tab}
        onChange={(t) => navigate(`agency/${t}`)}
      />
      <PageSuspense key={tab}>
      {tab === 'projects' && <ProjectsOverview />}
      {tab === 'contacts' && <AllContacts />}
      {tab === 'deals' && <AllDeals />}
      {tab === 'tasks' && <AllTasks />}
      {tab === 'docs' && <AgencyDocs />}
      {tab === 'clients' && (
        <>
          <Clients />
          <Slot name="agency.clients" />
        </>
      )}
      {tab === 'saas' && <SaasAdmin />}
      {tab === 'cloud' && cloud && <CloudConsole />}
      {tab === 'snapshots' && <Snapshots />}
      {tab === 'umzug' && <UmzugAssistent embedded />}
      {tab === 'domains' && <Domains />}
      {tab === 'branding' && (
        <>
          <BrandingSettings />
          <Slot name="agency.branding" />
        </>
      )}
      {tab === 'login' && <LoginSettings />}
      {tab === 'integrations' && (
        <AgencyIntegrationsHub>
          <Integrations />
          <OAuthApps />
          <MailAccounts />
          <MailboxAgencyCard />
          <SupabaseMirror />
          <TodoistSync />
          <OpenShortsSetup />
          <ComposioAgencySetup />
          <NangoAgencySetup />
          <CogneeAgencySetup />
        </AgencyIntegrationsHub>
      )}
      {tab === 'partner-links' && <PartnerLinks />}
      {tab === 'api' && <ApiAndMcp />}
      {tab === 'mcp-servers' && <McpServers agency />}
      {tab === 'ai-tools' && <AiTools agency />}
      {tab === 'ai-providers' && <AiConnections agency />}
      {tab === 'feedback' && <AgencyFeedback />}
      {tab === 'audit' && <AuditLog />}
      {tab === 'system' && (
        <>
          <SystemHealth />
          <Slot name="agency.system" />
        </>
      )}
      </PageSuspense>
    </>
  );
}
