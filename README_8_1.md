# MegaSena Lab 8.1.0 — Gestão do ciclo de vida dos bolões

## Operação
- **Meus grupos → Novo bolão / rascunhos**: importe uma carteira, informe o concurso, revise os jogos e salve o rascunho. Rascunhos ficam no banco, acessíveis somente a membros ativos com permissão de publicação. Nenhum aviso é enviado nessa fase.
- **Publicar bolão privado**: salva o rascunho e publica a carteira validada em uma transação que cria o bolão e, se autorizada, salva a referência financeira. Uma mesma revisão de rascunho não cria bolões adicionais; jogos integralmente duplicados e carteira idêntica para o mesmo concurso no mesmo grupo são recusados pelo fluxo 8.1. A publicação aciona a notificação privada já existente.
- Atribua cotas, registre pagamentos já efetuados e confira comprovantes pela aba **Cotas e pagamentos** após publicar; o rascunho não recebe registros financeiros. Nenhum pagamento, aposta ou transferência é efetuado pelo aplicativo.
- **Bolões**: pesquisa por nome ou concurso, filtros por situação, histórico de encerrados/arquivados. "Resultado disponível" significa resultado encontrado na base; para encerrar com segurança, é necessário resultado central publicado.
- **Renomear** altera apenas o nome e registra auditoria. Jogos e concurso publicados são imutáveis neste fluxo. **Duplicar em rascunho** copia jogos, concurso e referência autorizada, não cotas, pagamentos, arquivos nem ciências.
- O proprietário pode **encerrar** após conferir a documentação: o servidor exige resultado central, cotas sem saldo, nenhum envio/conferência pendente e distribuição dos valores de premiação registrados quando aplicável. O fechamento não confirma prêmio, aposta ou dinheiro efetivo; permanece uma declaração administrativa. Para corrigir registros, reabra o bolão.
- **Arquivar** só após encerrar; **restaurar** retorna ao estado encerrado; **reabrir** permite alterações financeiras autorizadas novamente. As leituras continuam autorizadas. Arquivados continuam no histórico e nos totais financeiros que incluem os registros existentes.
- A exclusão definitiva existente permanece separada, com confirmação explícita, e requer reabertura se o bolão estiver encerrado. Grupos com rascunhos em aberto não podem ser excluídos até resolver esses rascunhos.
- Se a migração ainda não estiver instalada e o servidor retornar 404, a publicação direta legada continua disponível com aviso. Falha de conexão ambígua bloqueia a nova publicação até atualização.

## Instalação
Execute **migration_8_1.sql** no SQL Editor do projeto Supabase depois das migrações anteriores (8.0, 7.6, gestão de acessos). Instalação transacional e repetível; não cria/publica/encerra/exclui bolões preexistentes, nem altera valores financeiros. Compatível com ou sem migração 7.6.5. Se tabelas opcionais de resultado/premiação não existirem, a operação de encerramento exige a base central; a proteção financeira é instalada nas tabelas existentes. Não instalar futuramente tabelas de premiação sem reaplicar esta migração para instalar seus gatilhos.

## Testes
- npm test
- npm run typecheck
- npm run test:rls:810 (também WITH_LIFECYCLE=0)
- npm run test:browser:810 (Chromium/Playwright)
- npm run test:browser:800 e :778 (regressão)
- npm run build
