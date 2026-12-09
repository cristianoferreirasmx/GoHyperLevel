# POLCRM IA — homologação da base GoHyperLevel

Este repositório é o fork de trabalho do GoHyperLevel, adotado como base oficial do POLCRM IA. O produto permanece POLCRM IA; GoHyperLevel é a base upstream.

## Ambientes e isolamento

- **Legado:** aplicação atual em Vercel + Supabase. Permanece ativa, sem alterações nesta migração.
- **Homologação:** serviço Docker separado, criado pelo Blueprint `render.yaml`, com SQLite em disco persistente `/data`.
- **Produção futura:** somente após aprovação dos gates de aceitação e uma operação de cutover separada.

Nunca conecte o banco Supabase de produção à instância GoHyperLevel. Não copie dados reais de clientes para homologação. Não altere DNS ou domínios atuais durante os testes.

## Criar a homologação

1. No Render, selecione **New → Blueprint** e conecte este repositório.
2. Revise o serviço `polcrm-ia-staging`; confirme uma única instância e disco persistente de 10 GB montado em `/data`.
3. Defina `PGHL_BASE_URL` para a URL HTTPS gerada pelo Render.
4. Defina `PGHL_ADMIN_EMAIL` e `PGHL_ADMIN_PASSWORD` como credenciais exclusivas da homologação. Use uma senha longa e única; não a envie por chat nem a grave no Git.
5. Confirme que `PGHL_SECRET` foi gerado pelo Render. Não o regenere após o primeiro boot: ele protege sessões e credenciais armazenadas.
6. Faça o primeiro deploy e valide `/healthz`. Crie o administrador inicial e ative TOTP/2FA.
7. Não configure gateways de pagamento em modo live, WhatsApp/SMS/e-mail transacional, telefonia, redes sociais ou chaves de IA pagas até os testes de segurança e custo estarem aprovados.

## Identidade e localização

- Marca do produto: **POLCRM IA**.
- Assistente: **Lyon** (configuração de agente e identidade visual, sem remover atribuições upstream).
- Localidade: pt-BR; fuso America/Sao_Paulo; moeda BRL onde o módulo suportar.
- Cores e logotipo devem ser configurados pelo módulo oficial de Appearance/White-Label, mantendo créditos, avisos e link de código-fonte da licença AGPL.
- A interface upstream é documentada em inglês/alemão; tradução pt-BR é um trabalho separado e deve ser testado módulo por módulo. Não declarar localização completa antes do i18n check e revisão humana.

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

O fork foi confirmado em `cristianoferreirasmx/GoHyperLevel`, derivado de `BAISESYSTEMS/GoHyperLevel`, versão upstream observada 1.0.77. A branch de customização é `feat/polcrm-ia-branding-staging`. O Blueprint de homologação foi ajustado neste branch; ainda é necessário criar o serviço no Render e fornecer os valores secretos diretamente no painel do provedor.
