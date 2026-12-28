# MegaSena Lab 7.5.1 — Exclusão de bolões publicados

## Operação
- Em **Meus grupos → Bolões**, selecione o bolão a excluir pelo nome, total de jogos e data de publicação.
- Somente o **proprietário do grupo** pode iniciar ou retomar uma exclusão. Administradores delegados e integrantes não recebem essa permissão.
- O diálogo apresenta quantidades de jogos, cotas, registros de pagamento, comprovantes no Storage, pagamentos confirmados e visualizações. Digite **EXCLUIR** para confirmar. A operação não apaga a carteira local, não exclui o grupo, não estorna Pix e não transfere valores ao novo bolão. Guarde comprovantes necessários antes de confirmar.
- Se houver envios incompletos, finalize ou cancele esses envios primeiro. Ao iniciar, o bolão deixa de ficar disponível aos integrantes e não aceita novas operações. Os arquivos de seu prefixo exato são removidos pela API do Storage; então o servidor verifica que nenhum arquivo daquele prefixo permanece e remove os registros relacionais em transação. Se ocorrer falha, use **Retomar exclusão**. A auditoria mínima registra o início e o término.
- Pagamentos e comprovantes pertencem ao identificador de cada bolão; não são reaproveitados automaticamente. Selecione o novo bolão e registre suas próprias cotas e comprovantes após conferência.

## Implantação
Executar `migration_7_5_1.sql` no Supabase previamente migrado para 7.5. A migração não inicia nenhuma exclusão e mantém as permissões anteriores dos demais bolões. Não utilizar SQL para apagar linhas da tabela `storage.objects` em produção; a remoção dos arquivos ocorre somente pelo endpoint oficial Storage.

## Validação
`npm test`, `npm run test:rls:751` (PGlite; simula a transação de metadados da API), `npm run test:browser:751` (API simulada; inclui falha e retomada). Não exclua registros reais para validar a funcionalidade; use bolão de teste.
