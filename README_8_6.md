# MegaSena Lab 8.6.0 — Comunicados administrativos
- Menu Administração do sistema → Comunicados e alertas, somente administrador central confirmado e não suspenso.
- Modelos fechados para manutenção, restabelecimento, segurança, acesso e suporte. Não há HTML nem corpo de mensagem arbitrário.
- Destinatários: contas confirmadas e não suspensas, membros ativos de um grupo ativo, ou até 500 contas selecionadas (seleção inicial).
- Prévia com contagem e assinatura da lista de destinatários. Nova revisão obrigatória se a lista mudar; publicação transacional.
- Agendamento/expiração em horário local convertido para UTC; disponibilização na interface ao consultar/atualizar a central, não serviço de push ou e-mail.
- Painel com quantidade não lida, caixa privada, histórico administrativo agregado, cancelamento sem apagar histórico. Leitura é uma marcação manual, não prova de leitura integral.
- Grupos arquivados/revogados não têm seus comunicados de grupo acessíveis. Contas incluídas após a publicação não recebem retroativamente.
- Migração `migration_8_6.sql` cria duas tabelas com RLS e RPC restritas. Não modifica cotas, pagamentos, comprovantes ou bolões. Aplicar somente após autorização e validação.
- Testes: `npm run test:rls:860`, `TEST_ALERTS86=1 npm run test:rls:840`, `npm run test:browser:860`, mais regressões existentes.

Compatibilidade: a migração também funciona em bancos sem as colunas opcionais de arquivamento de grupos. Quando ausentes, a elegibilidade depende da existência do grupo e do vínculo ativo.
