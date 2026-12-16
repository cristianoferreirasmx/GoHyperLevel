import { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons';
import { api, dt } from '../api';
import { Badge, CodeBox, Field, Input, MergeHint, Select, Spinner, Textarea, act, confirmAsk, useLoad } from '../ui';
import { MoreFields, ProOnly } from '../areas/fields';
import { ChannelIcon, TemplatePreview, TemplateSlots } from './MetaInbox';
import { SignupLink } from '../referrals';

/** Einstellungen → Kanäle: WhatsApp Business, Facebook Messenger and Instagram Direct (Meta). */

type Result = { ok: boolean; info?: string; error?: string };
const EMPTY_FORM = { wa_phone_number_id: '', wa_business_account_id: '', wa_token: '', page_id: '', page_token: '', ig_account_id: '', app_secret: '', api_version: 'v21.0' };

function ResultLine({ r }: { r?: Result }) {
  if (!r) return null;
  return <div className={`meta-result ${r.ok ? 'ok' : 'err'}`}>{r.ok ? <><Icon name="ok" size={14} /> {r.info}</> : <><Icon name="fail" size={14} /> {r.error}</>}</div>;
}


/** Meta Embedded Signup v5: authorization happens in Meta's popup; tokens never reach the browser. */
function EmbeddedWhatsAppSignup() {
  const cfg = useLoad(() => api.get<{ enabled: boolean; app_id: string; config_id: string; api_version: string }>('/api/settings/meta/embedded-signup/config'), []);
  const [state, setState] = useState('');
  const codeRef = useRef('');
  const assetsRef = useRef<{ messaging_account_ids: string[]; phone_number_id: string } | null>(null);
  const completingRef = useRef(false);

  const complete = async () => {
    const assets = assetsRef.current;
    if (!codeRef.current || !assets?.messaging_account_ids.length || !assets.phone_number_id || completingRef.current) return;
    completingRef.current = true;
    setState('Validando a conta e ativando o WhatsApp…');
    const result = await act(() => api.post('/api/settings/meta/embedded-signup/complete', {
      code: codeRef.current, messaging_account_ids: assets.messaging_account_ids, phone_number_id: assets.phone_number_id ?? '',
    }), 'WhatsApp conectado');
    setState(result ? 'WhatsApp conectado.' : 'Não foi possível concluir. Reinicie a conexão pelo botão.');
    completingRef.current = false;
    codeRef.current = '';
    assetsRef.current = null;
  };

  useEffect(() => {
    if (!cfg.data?.enabled || !cfg.data.app_id) return;
    const w = window as any;
    const init = () => w.FB?.init({ appId: cfg.data!.app_id, cookie: true, xfbml: false, version: cfg.data!.api_version });
    if (w.FB) init();
    else {
      w.fbAsyncInit = init;
      if (!document.getElementById('facebook-jssdk')) {
        const script = document.createElement('script');
        script.id = 'facebook-jssdk'; script.async = true; script.defer = true;
        script.crossOrigin = 'anonymous';
        script.src = 'https://connect.facebook.net/en_US/sdk.js';
        document.head.appendChild(script);
      }
    }
    const onMessage = (event: MessageEvent) => {
      let host = '';
      try { host = new URL(event.origin).hostname; } catch { return; }
      if (host !== 'facebook.com' && !host.endsWith('.facebook.com')) return;
      let payload: any;
      try { payload = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch { return; }
      if (payload?.type !== 'WA_EMBEDDED_SIGNUP') return;
      if (payload.event === 'CANCEL') { setState('Conexão cancelada no Meta.'); return; }
      if (payload.event === 'ERROR') { setState('Meta informou um erro durante a autorização. Tente novamente.'); return; }
      if (payload.event === 'FINISH' || payload.event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING') {
        const data = payload.data ?? {};
        const messagingAccountIds = Array.isArray(data.messaging_account_ids) ? data.messaging_account_ids.map(String) : (data.waba_id ? [String(data.waba_id)] : []);
        if (messagingAccountIds.length && data.phone_number_id) assetsRef.current = { messaging_account_ids: messagingAccountIds, phone_number_id: String(data.phone_number_id) };
        void complete();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [cfg.data?.enabled, cfg.data?.app_id]);

  const connect = () => {
    const fb = (window as any).FB;
    if (!fb) { setState('O login seguro do Meta ainda está carregando. Tente novamente em alguns segundos.'); return; }
    codeRef.current = ''; assetsRef.current = null; completingRef.current = false;
    setState('Aguardando autorização do Meta…');
    fb.login((response: any) => {
      const code = response?.authResponse?.code;
      if (code) { codeRef.current = String(code); void complete(); }
      else if (response?.status !== 'connected') setState('Autorização não concluída. Você pode tentar novamente.');
    }, {
      config_id: cfg.data!.config_id, response_type: 'code', override_default_response_type: true,
      extras: { version: 'v5', setup: {}, features: [{ name: 'whatsapp_business_app_onboarding', enabled: false }] },
    });
  };

  if (cfg.loading) return <p className="muted small">Carregando conexão segura do WhatsApp…</p>;
  if (!cfg.data?.enabled) return <p className="muted small">Conexão automática indisponível: a agência precisa configurar as credenciais e a configuração v5 da Meta no servidor. A conexão manual permanece disponível.</p>;
  return <div className="card" style={{ marginBottom: 12 }}>
    <div className="row" style={{ alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <div><b>Conectar com a Meta</b><p className="muted small">Autorize sua conta e selecione o número sem copiar tokens ou IDs.</p></div>
      <button className="btn" onClick={connect}>Conectar WhatsApp</button>
    </div>
    {state && <p className="muted small" role="status">{state}</p>}
  </div>;
}

export function MetaSettings() {
  const s = useLoad(() => api.get('/api/settings/meta'), []);
  const [f, setF] = useState(EMPTY_FORM);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [busy, setBusy] = useState('');
  useEffect(() => {
    const d = s.data;
    if (!d) return;
    setF({ ...EMPTY_FORM, wa_phone_number_id: d.whatsapp.phone_number_id, wa_business_account_id: d.whatsapp.business_account_id, page_id: d.messenger.page_id, ig_account_id: d.instagram.account_id, api_version: d.api_version });
  }, [s.data]);
  if (!s.data) return s.error ? <p className="muted">{s.error}</p> : <Spinner />;
  const d = s.data;
  const set = (patch: Partial<typeof EMPTY_FORM>) => setF({ ...f, ...patch });

  const save = async (extra: Record<string, any> = {}, ok = 'Gespeichert') => {
    // Empty secret fields keep what is stored.
    const body: Record<string, any> = { ...f, ...extra };
    for (const k of ['wa_token', 'page_token', 'app_secret']) if (body[k] === '') delete body[k];
    const r = await act(() => api.put('/api/settings/meta', body), ok);
    if (r) {
      s.setData(r);
      setF((cur) => ({ ...cur, wa_token: '', page_token: '', app_secret: '' }));
    }
    return r;
  };
  const run = async (what: 'test' | 'subscribe') => {
    setBusy(what);
    if (await save({}, '')) {
      const r = await act(() => api.post(`/api/settings/meta/${what}`));
      if (r) {
        setResults(r.results);
        if (r.settings) s.setData(r.settings);
      }
    }
    setBusy('');
  };
  const disconnect = async (which: 'whatsapp' | 'page') => {
    if (!confirmAsk(which === 'whatsapp' ? 'WhatsApp trennen? Bisherige Nachrichten bleiben erhalten.' : 'Messenger und Instagram trennen? Bisherige Nachrichten bleiben erhalten.')) return;
    const patch = which === 'whatsapp' ? { wa_phone_number_id: '', wa_business_account_id: '', wa_token: null } : { page_id: '', ig_account_id: '', page_token: null };
    const r = await act(() => api.put('/api/settings/meta', patch), 'Getrennt');
    if (r) (s.setData(r), setResults({}));
  };
  const status = (on: boolean, label?: string) => (on ? <Badge tone="green">verbunden{label ? ` · ${label}` : ''}</Badge> : <Badge>nicht eingerichtet</Badge>);

  return (
    <div className="meta-settings">
      <div className="card" data-tour="meta-webhook">
        <h2>
          <Icon name="webhook" size={18} /> Webhook in der Meta-App
        </h2>
        <p className="muted small">
          In der App auf developers.facebook.com unter <b>WhatsApp → Konfiguration</b> bzw. <b>Messenger/Instagram → Webhooks</b> eintragen und das Feld <code>messages</code> abonnieren. Eine Schritt-für-Schritt-Anleitung steht in <code>docs/meta-channels.md</code>. <SignupLink id="meta" />
        </p>
        <MoreFields id="meta-webhook" label="Webhook-Angaben" values={[!d.last_webhook_at || !d.app_secret_set || !!d.last_error]}>
        <div className="grid2">
          <Field label="Rückruf-URL (Callback URL)">
            <CodeBox text={d.webhook_url} />
          </Field>
          <Field label="Verify-Token">
            <CodeBox text={d.verify_token} />
          </Field>
        </div>
        <div className="grid2">
          <Field label="App-Secret" hint="Meta-App → Einstellungen → Allgemein. Damit wird jede eingehende Nachricht geprüft – ohne Secret wird nichts angenommen.">
            <Input type="password" autoComplete="new-password" value={f.app_secret} onChange={(v) => set({ app_secret: v })} placeholder={d.app_secret_set ? '•••••• gespeichert – leer lassen zum Behalten' : 'App-Secret einfügen'} />
          </Field>
          <div className="meta-hook-state">
            {d.last_webhook_at ? <Badge tone="green">Letzter Eingang {dt(d.last_webhook_at)}</Badge> : <Badge>Noch nichts empfangen</Badge>}
            {d.last_error && <div className="meta-result err">{d.last_error}</div>}
            <button className="btn small secondary" onClick={() => confirmAsk('Neuen Verify-Token erzeugen? Danach muss er in der Meta-App neu eingetragen werden.') && save({ regenerate_verify_token: true }, 'Neuer Verify-Token')}>
              Neuen Verify-Token erzeugen
            </button>
          </div>
        </div>
        </MoreFields>
      </div>

      <div className="row" style={{ alignItems: 'stretch' }}>
        <div className="card" style={{ flex: '1 1 380px' }} data-tour="meta-whatsapp">
          <h2 className="row" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <span>
              <ChannelIcon channel="whatsapp" size={18} /> WhatsApp Business
            </span>
            {status(d.whatsapp.configured, d.whatsapp.display_phone || undefined)}
          </h2>
          <EmbeddedWhatsAppSignup />
          {d.whatsapp.verified_name && <p className="muted small">Anzeigename: {d.whatsapp.verified_name}</p>}
          <Field label="Telefonnummer-ID" hint="WhatsApp → API-Einrichtung: „Phone number ID“ (nicht die Telefonnummer selbst)">
            <Input value={f.wa_phone_number_id} onChange={(v) => set({ wa_phone_number_id: v })} placeholder="z. B. 106540352242922" inputMode="numeric" />
          </Field>
          <Field label="WhatsApp-Business-Konto-ID" hint="„WhatsApp Business Account ID“ – nötig für Vorlagen">
            <Input value={f.wa_business_account_id} onChange={(v) => set({ wa_business_account_id: v })} placeholder="z. B. 102290129340398" inputMode="numeric" />
          </Field>
          <Field label="Dauerhafter Zugriffstoken" hint="Von einem System-Benutzer im Business-Manager (läuft nicht ab), Rechte whatsapp_business_messaging + whatsapp_business_management">
            <Input type="password" autoComplete="new-password" value={f.wa_token} onChange={(v) => set({ wa_token: v })} placeholder={d.whatsapp.token_set ? '•••••• gespeichert – leer lassen zum Behalten' : 'EAAG…'} />
          </Field>
          <ResultLine r={results.whatsapp} />
          {(d.whatsapp.configured || d.whatsapp.phone_number_id) && (
            <button className="btn small secondary" onClick={() => disconnect('whatsapp')}>
              WhatsApp trennen
            </button>
          )}
        </div>

        <div className="card" style={{ flex: '1 1 380px' }} data-tour="meta-messenger">
          <h2 className="row" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <span>
              <ChannelIcon channel="messenger" size={18} /> Messenger <span className="muted">&amp;</span> <ChannelIcon channel="instagram" size={18} /> Instagram
            </span>
            {status(d.messenger.configured || d.instagram.configured)}
          </h2>
          <p className="muted small">
            {d.messenger.page_name ? <>Seite „{d.messenger.page_name}“</> : 'Facebook-Seite'}
            {d.instagram.username ? <> · Instagram @{d.instagram.username}</> : ''}
          </p>
          <Field label="Seiten-ID" hint="Facebook-Seite → Info → Seitentransparenz, oder Meta Business Suite">
            <Input value={f.page_id} onChange={(v) => set({ page_id: v })} placeholder="z. B. 112233445566778" inputMode="numeric" />
          </Field>
          <Field label="Seiten-Zugriffstoken" hint="Dauerhafter Token der Seite (System-Benutzer), Rechte pages_messaging (+ instagram_manage_messages für Instagram)">
            <Input type="password" autoComplete="new-password" value={f.page_token} onChange={(v) => set({ page_token: v })} placeholder={d.messenger.token_set ? '•••••• gespeichert – leer lassen zum Behalten' : 'EAAG…'} />
          </Field>
          <Field label="Instagram-Konto-ID (optional)" hint="ID des Instagram-Profi-Kontos, das mit der Seite verknüpft ist">
            <Input value={f.ig_account_id} onChange={(v) => set({ ig_account_id: v })} placeholder="z. B. 17841400000000000" inputMode="numeric" />
          </Field>
          <ResultLine r={results.messenger} />
          <ResultLine r={results.instagram} />
          {(d.messenger.configured || d.messenger.page_id) && (
            <button className="btn small secondary" onClick={() => disconnect('page')}>
              Messenger &amp; Instagram trennen
            </button>
          )}
        </div>
      </div>

      <div className="card" data-tour="meta-actions">
        <div className="actions" style={{ flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => save()}>
            Speichern
          </button>
          <button className="btn secondary" disabled={!!busy} onClick={() => run('test')}>
            {busy === 'test' ? 'Prüfe…' : 'Verbindung testen'}
          </button>
          <button className="btn secondary" disabled={!!busy} onClick={() => run('subscribe')} title="Abonniert die App für das WhatsApp-Konto (mit dieser Rückruf-URL) und für die Facebook-Seite">
            {busy === 'subscribe' ? 'Abonniere…' : 'Webhooks bei Meta abonnieren'}
          </button>
          <ProOnly>
            <label className="row" style={{ alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
              <span className="muted small">Graph-API</span>
              <span style={{ width: 90 }}>
                <Input value={f.api_version} onChange={(v) => set({ api_version: v })} />
              </span>
            </label>
          </ProOnly>
        </div>
        <ResultLine r={results.webhook} />
        <p className="muted small" style={{ marginBottom: 0 }}>
          <b>Kosten:</b> Antworten im 24-Stunden-Fenster sind kostenlos, WhatsApp-Vorlagen außerhalb kosten je Nachricht (Meta-Preisliste). Messenger und Instagram sind kostenlos.
        </p>
      </div>
    </div>
  );
}

/** Workflow step „WhatsApp senden“: text in the 24-hour window, otherwise (or always) a template. */
export function WhatsAppStep({ step, set }: { step: any; set: (p: any) => void }) {
  const mode = step.mode ?? 'auto';
  const tpls = useLoad(() => (mode === 'text' ? Promise.resolve([] as any[]) : api.get<any[]>('/api/messages/meta/templates')), [mode]);
  const chosen = (tpls.data ?? []).find((t) => t.name === step.template && (!step.language || t.language === step.language));
  return (
    <>
      <Field label="Senden als">
        <Select
          value={mode}
          onChange={(v) => set({ mode: v })}
          options={[
            ['auto', 'Text im 24-h-Fenster, sonst Vorlage'],
            ['text', 'Nur Text (klappt nur im 24-h-Fenster)'],
            ['template', 'Immer Vorlage'],
          ]}
        />
      </Field>
      {mode !== 'template' && (
        <Field label="Text">
          <Textarea value={step.body} onChange={(v) => set({ body: v })} rows={4} />
        </Field>
      )}
      {mode !== 'text' && (
        <>
          {tpls.loading && !tpls.data ? (
            <Spinner />
          ) : tpls.error ? (
            <p className="muted small">Vorlagen nicht geladen: {tpls.error}</p>
          ) : (
            <Field label={mode === 'auto' ? 'Vorlage (außerhalb des Fensters)' : 'Vorlage'}>
              <Select
                value={step.template ? `${step.template}|${step.language ?? ''}` : ''}
                onChange={(v) => {
                  const [name, language] = v.split('|');
                  set({ template: name || '', language: language || '', values: {} });
                }}
                placeholder="wählen…"
                options={(tpls.data ?? []).filter((t) => t.supported).map((t) => [`${t.name}|${t.language}`, `${t.name} (${t.language})`])}
              />
            </Field>
          )}
          {chosen && (
            <>
              <TemplatePreview t={chosen} values={step.values ?? {}} />
              <TemplateSlots t={chosen} values={step.values ?? {}} onChange={(values) => set({ values })} hint="Text oder {{contact.first_name}}" />
            </>
          )}
        </>
      )}
      <MergeHint />
    </>
  );
}
