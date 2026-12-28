# MegaSena Lab 7.5.0 — Resultados oficiais

- Novo módulo em **Análises → Resultados oficiais**. Restrito a administradores de resultados globalmente autorizados pelo servidor (tabela `lab75_result_editors`). O proprietário de um grupo não recebe automaticamente essa autorização.
- Execute `migration_7_5.sql` uma vez no SQL Editor do Supabase. Ela é transacional e não modifica bolões, cotas, usuários ou pagamentos existentes. A concessão é explícita no SQL Editor, inserindo o UUID da conta confirmada na tabela de editores. Não publique endereços de e-mail, credenciais ou IDs reais no repositório.
- Escolha modalidade, concurso, data, edição especial quando aplicável e seis dezenas. A consulta à CAIXA é feita no navegador, sujeita à disponibilidade e CORS. O administrador precisa confirmar antes de publicar, inclusive se a consulta tiver sucesso. Não é validação automática do servidor.
- Valores do rateio são opcionais, por combinação simples premiada. Não significam valores recebidos. Uma correção exige motivo e revisão atual; o histórico anterior é preservado.
- Todos os usuários autenticados podem consultar os resultados centrais; somente o editor autorizado pode publicar e consultar a auditoria. Os grupos continuam privados. Ao carregar o bolão, o sistema sincroniza e compara os jogos com o resultado central, que tem prioridade sobre a cópia local. A base histórica completa utilizada nas estatísticas permanece local e pode ser atualizada separadamente.
- A tabela central começa vazia. Nenhum resultado fictício ou de testes é inserido no banco de produção.
- Testes locais: `npm test`, `npm run test:rls:75`, `npm run test:browser:75` (Postgres/PGlite e API simulada, respectivamente).
