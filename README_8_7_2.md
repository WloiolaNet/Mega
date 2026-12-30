# MegaSena Lab 8.7.2 — Acompanhamento dos convites

Em **Meus grupos**, selecione um grupo e abra **Integrantes → Convites pendentes**. Use **Atualizar convites** para consultar os registros mais recentes sem enviar mensagens.

Apenas administradores da plataforma com permissão para gerenciar integrantes do grupo podem consultar as etapas de cadastro. Os demais responsáveis pelo grupo mantêm as opções de gestão dos convites. Convites por link sem destinatário não mostram dados de conta.

| Etapa | O que o painel mostra |
| --- | --- |
| Convite por e-mail | Situação do envio do convite pelo provedor. |
| Conta | Data em que a conta associada ao endereço foi criada. Ela pode ser anterior ao convite. |
| E-mail de confirmação | Último envio de confirmação registrado pelo serviço de autenticação. |
| Endereço de e-mail | Momento em que o endereço foi confirmado. |
| Entrada no grupo | Adesão pelo convite. Os aceites com vínculo ativo ficam em **Convites concluídos**. |

Um envio registrado não garante que a mensagem chegou à caixa de entrada. O primeiro acesso é o registro mais antigo disponível no aplicativo, que passou a acompanhar acessos na versão 8.4. O painel consulta separadamente até 100 convites pendentes e até 100 convites aceitos por e-mail, dando prioridade aos mais recentes.

## Reenvio

Quando uma conta por e-mail ainda aguarda confirmação, aguarde ao menos um minuto após o último envio e atualize a lista. Se a conta estiver apta, clique em **Reenviar e-mail de confirmação** e confira o endereço antes de confirmar. O sistema verifica novamente o convite e as permissões. O convite do grupo continua válido até o vencimento original.

Se o serviço não responder, confira o horário do último envio antes de tentar novamente. Os limites do serviço de autenticação também se aplicam.

## Instalação e testes

1. Partindo da versão 8.7.1, instale as dependências e gere os arquivos com `npm run build` com as bases em `dados/`. O fluxo de validação do repositório mostra como recuperá-las do HTML publicado.
2. Rode `npm run test:rls:872`, `LEGACY_GROUP_SCHEMA=1 npm run test:rls:872` e `npm run test:browser:872` com o Chromium do Playwright disponível. Os testes usam dados fictícios e simulam o envio de mensagens.
3. Aplique `migration_8_7_2.sql` no Supabase antes de publicar o site. As duas funções consultam os dados existentes. A migração não altera cadastros nem envia mensagens.
