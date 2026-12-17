# Primeira venda do POLCRM IA — ativação manual

Este procedimento usa o GoHyperLevel como infraestrutura do POLCRM IA e mantém o checkout público desativado. A cobrança é recebida externamente (por exemplo, no Asaas); a ativação é feita por um administrador dentro do POLCRM IA. Não exige Stripe nem integração de checkout.

> **Estado:** procedimento técnico baseado nas rotas e testes existentes. Só considerar liberado depois que o CI estiver verde e o fluxo for validado na homologação.

## 1. Confirmar o pagamento

1. Confirme no Asaas que o pagamento foi efetivamente compensado.
2. Registre o cliente, o plano contratado, o período e a data de início.
3. Não conceda acesso com base apenas em comprovante enviado pelo cliente.

## 2. Criar a conta do cliente

1. Entre na área **Agência**.
2. Abra **Clientes** e escolha **Novo cliente**.
3. Informe o nome da empresa e os dados do usuário administrador do cliente.
4. Defina uma senha inicial forte e única.
5. Use o fuso horário **America/Sao_Paulo**.
6. Escolha um snapshot somente se houver um modelo já revisado; caso contrário, comece com a conta vazia.
7. Crie a conta e guarde o endereço de acesso.

A criação da conta e o login com o usuário e senha próprios são cobertos por teste de integração.

## 3. Atribuir o plano sem Stripe

1. Abra **Agência → SaaS**.
2. Localize a subconta recém-criada.
3. Escolha **Atribuir plano manual**.
4. Selecione o plano e os limites contratados.
5. Confirme que a cobrança está marcada como manual e que o estado da conta está ativo.

O endpoint de administração aceita cobrança manual (billing: "manual"). O teste do módulo SaaS valida a atribuição de plano sem depender do Stripe.

## 4. Entregar o acesso ao cliente

1. Envie o endereço do portal e o usuário por um canal privado.
2. Entregue a senha inicial por um canal seguro separado, se possível.
3. Oriente o cliente a trocar a senha após o primeiro acesso.
4. Nunca registre senhas em planilhas abertas, tickets públicos ou mensagens de grupo.

Se o SMTP da instalação ainda não estiver configurado, não prometa e-mail automático de convite ou recuperação.

## 5. Alterar ou recuperar senha de um cliente

Um administrador pode editar o usuário em **Configurações → Equipe** e preencher o campo **Nova senha**. Deixar o campo vazio mantém a senha atual. A alteração administrativa invalida as sessões anteriores do usuário.

Para recuperar o acesso do administrador principal da instalação, use o procedimento de recuperação temporária protegido por token, disponível apenas durante a janela de recuperação. Remova a variável de ambiente de recuperação depois do uso.

## 6. Cobrança e suspensão

Como a cobrança é manual, a equipe deve conferir o pagamento no Asaas e atualizar a situação da conta no POLCRM IA. Não existe confirmação automática do Asaas neste fluxo. Se o pagamento não for renovado, suspenda o acesso manualmente conforme o contrato.

## Limites deste fluxo

- Não habilita cadastro público automático.
- Não envia e-mails sem SMTP configurado.
- Não integra pagamentos do Asaas por webhook.
- Não configura Meta, WhatsApp, Instagram, Postiz ou telefonia automaticamente.
- Não substitui a validação de isolamento entre subcontas, backups e restauração antes de produção.
