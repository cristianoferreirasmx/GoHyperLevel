# POLCRM IA — homologação da base GoHyperLevel

Este repositório é o fork de trabalho do GoHyperLevel, adotado como base oficial do POLCRM IA. O produto permanece POLCRM IA; GoHyperLevel é a base upstream.

## Ambientes e isolamento

- **Legado:** aplicação atual em Vercel + Supabase. Permanece ativa, sem alterações nesta migração.
- **Homologação:** serviço Docker separado em um host Linux com volume persistente montado em `/data`; a produção atual continua isolada.
- **Produção futura:** somente após aprovação dos gates de aceitação e uma operação de cutover separada.

Nunca conecte o banco Supabase de produção à instância GoHyperLevel. Não copie dados reais de clientes para homologação. Não altere DNS ou domínios atuais durante os testes.

## Criar a homologação

1. Disponibilize um host Linux com Docker Engine e Docker Compose, um único processo/instância e disco persistente para `/data`.
2. Aponte um subdomínio exclusivo de homologação para o host; não reutilize `app.polcrmia.com.br` nem `portal.polcrmia.com.br` nesta etapa.
3. Clone a branch de homologação e configure `.env` a partir de `.env.example`. Defina `PGHL_BASE_URL`, `PGHL_DOMAIN`, `PGHL_SECRET` forte e exclusivo, `PGHL_COMPANY_NAME=SMX` e `PGHL_DATA_DIR=/data`.
4. Configure o proxy HTTPS (Caddy) e execute `docker compose --profile caddy up -d`. O serviço principal deve permanecer com uma única réplica porque o banco é SQLite.
5. Valide `/healthz`, crie o administrador inicial no setup e habilite 2FA. Nunca coloque senhas ou tokens no Git ou neste chat.
6. Não habilite pagamentos reais, WhatsApp/SMS/e-mail transacional, telefonia ou chaves de IA pagas antes dos testes de segurança e dos limites de custo.

**Estado atual da homologação (16/12/2026):** serviço `polcrm-gohyperlevel` ativo no Railway, ambiente `homologacao`, domínio `https://homologacao.polcrmia.com.br`, volume persistente de 500 MB montado em `/data`, uma réplica e banco SQLite. O endpoint `/healthz?strict=1` responde `ok`. O deployment ativo ainda é anterior aos commits mais recentes da branch; os novos commits só devem ser promovidos depois de CI aprovado e testes de aceitação. A homologação não é produção e não deve receber dados reais de clientes.

## Identidade e localização

- Marca do produto: **POLCRM IA**.
- Assistente: **Lyon** (configuração de agente e identidade visual, sem remover atribuições upstream).
- Localidade: pt-BR; fuso America/Sao_Paulo; moeda BRL onde o módulo suportar.
- Cores e logotipo devem ser configurados pelo módulo oficial de Appearance/White-Label, mantendo créditos, avisos e link de código-fonte da licença AGPL.
- A interface upstream tem alemão e inglês. O pt-BR já cobre `core`, `login`, `shell`, `dashboard`, `contacts`, `deals`, `inbox` e `calendar`. Os demais módulos e mensagens públicas/servidor ainda precisam de tradução. Testar módulo por módulo e não declarar localização completa antes do `i18n:check` e revisão humana.

## Persistência, backup e rollback

- SQLite exige exatamente uma instância. Não escale horizontalmente.
- O disco persistente em `/data` é obrigatório; não usar filesystem efêmero.
- Backups locais diários estão habilitados com retenção de 14 cópias. Isso não substitui backup externo criptografado.
- Antes de cada atualização: snapshot/backup, registro do commit e plano de restauração.
- Fazer teste de restauração em volume limpo antes de importar qualquer dado.
- O rollback da homologação consiste em reverter para o commit anterior e restaurar o backup consistente. O legado permanece o caminho de contingência para o futuro cutover.

## Licença e distribuição

O upstream declara AGPL-3.0-only. Preservar `LICENSE`, `NOTICE`, cabeçalhos e avisos. Como a instância será disponibilizada como serviço de rede, disponibilizar aos usuários o código-fonte correspondente da versão modificada nos termos da seção 13 da AGPL. Não remover atribuição nem sugerir endosso pelo upstream. Revisar contratos SaaS, white-label e revenda com assessoria jurídica antes da comercialização.

## Critérios mínimos antes de qualquer cutover

- Build, typecheck, testes automatizados, verificações de licença, OSS e i18n aprovados.
- Setup, login, logout, recuperação de senha, convite, 2FA e RBAC testados.
- Isolamento entre subcontas/tenants validado por testes negativos.
- CRUD de contatos, negócios, pipelines, tarefas, inbox, calendários e automações testado.
- Scheduler e execução de workflows testados após reinício.
- Backup restaurado em ambiente limpo.
- Chaves e integrações externas isoladas por ambiente e com limites de gastos.
- Auditoria AGPL e fonte correspondente publicadas.
- Plano de migração de dados com reconciliação e rollback ensaiado.
- Aprovação específica de cutover em produção.

## Situação atual

O fork foi confirmado em `cristianoferreirasmx/GoHyperLevel`, derivado de `BAISESYSTEMS/GoHyperLevel`, versão upstream observada 1.0.77. A branch atual de homologação é `fix/sqlite-ci-process-isolation` (PR #3 aberta, ainda não aprovada). A imagem Docker passou no smoke test de CI; a suíte completa ainda está em execução. O host persistente ainda precisa ser disponibilizado e configurado.
