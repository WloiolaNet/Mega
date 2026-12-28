# 7.6.0 — Portal da transparência
Abra Meus grupos, selecione o grupo e a aba Transparência. A visão consolidada soma os bolões ativos; selecione um bolão para consultar detalhes.

- Arrecadação confirmada: apenas pagamentos já conferidos manualmente; pendências são separadas. Não é validação bancária nem movimentação financeira.
- Custo por jogo: preço de referência informado pelo administrador multiplicado pelo número nominal de combinações de seis dezenas. Os bolões existentes começam sem preço de referência; não há estimativa automática com preço não cadastrado.
- Despesas: valor efetivamente declarado pelo responsável, com data, categoria, descrição pública ao grupo e anexo privado opcional. Não use dados pessoais na descrição. Saldo registrado = pagamentos confirmados menos despesas ativas; não é saldo bancário.
- Financeiro: proprietário ou delegado autorizado configura preço, lança/anula despesas e consulta valores por integrante. Todos os integrantes ativos veem os totais do próprio grupo, jogos, despesas resumidas e sua própria situação. Não veem dados privados de terceiros. O comprovante original é privado, acessível apenas aos autorizados de finanças do grupo.
- Despesa anulada fica registrada com motivo; não entra nos totais. Um upload interrompido pode ser retomado ou cancelado; arquivos privados eventualmente já enviados ficam inacessíveis e são limpos na exclusão do bolão. Listas mostram até 500 despesas recentes; pendências de upload têm prioridade na seleção administrativa. Totais abrangem todos os registros ativos.
- Simulação de rateio hipotética por cotas atribuídas; não constitui premiação ou promessa. Relatório PDF/impressão e compartilhamento de resumo não incluem nomes, comprovantes ou dados individuais.
- Exclusão definitiva: a rotina 7.5.1 passa a incluir despesas e seus anexos; não afeta outros bolões. Uploads pendentes devem ser finalizados/cancelados antes de excluir.
- Instalação: aplique migration_7_6.sql no Supabase após migration_7_5_1.sql; publique index.html, sw.js e manifest.webmanifest junto às fontes. Não substitua a configuração pública existente. Não publique credenciais secretas.
- Testes: test_v76_rls.mjs usa PostgreSQL local com usuários fictícios, test_v76_browser.cjs usa navegador e Supabase simulado; não cria registros de demonstração na produção.
