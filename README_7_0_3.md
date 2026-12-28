# MegaSena Lab 7.0.3 — acesso por perfil, publicação e visualizações

## Banco e atualização
Aplique `migration_7_0_3.sql` depois das migrações 7.0 e 7.0.2. Preserva grupo, bolões, cotas, comprovantes, usuários e convites anteriores. Depois publique os arquivos da versão. A criação de novos grupos exige liberação explícita na tabela **lab7_creators** (acesso direto somente pela administração do Supabase). Proprietários existentes de grupos 7 e legados 6 são cadastrados automaticamente; novos convidados NÃO são liberados automaticamente. Um administrador da plataforma pode autorizar/revogar um usuário específico por UUID confirmado, via SQL Editor, usando a tabela e a coluna enabled. Não conceda service_role no cliente.

## Administração por grupo
- Proprietário: todas as ações no próprio grupo; único que configura o perfil dos outros integrantes.
- Visualizador: leitura do grupo, jogos, suas cotas e registros já existentes. Sem criação, aprovação, edição, cadastro, envio Pix ou confirmação manual.
- Participante: leitura + confirmação de ciência e envio de comprovante próprio referente a Pix já realizado.
- Administrador delegado: somente ações e menus marcados pelo proprietário. Sem alteração de perfis, revogação do proprietário/outro administrador ou criação global automática.
- Convidados existentes e futuros começam como visualizadores. Após revogação e novo convite retornam como visualizadores.
- Menus administrativos são ocultados para visitantes conectados. Ferramentas educativas locais continuam acessíveis sem login; menus são controles de navegação, não proteção do código cliente. Segurança dos dados e ações de grupo é garantida por RLS/RPC. Dados locais do navegador não são isolamento por usuário; use dispositivos/perfis separados para carteiras locais privadas.
- Perfil/aprovações atualizados ao recarregar grupo, e cada ação privada é validada pelo banco.

## Publicação e acompanhamento
Em Meus palpites, **Publicar no grupo** abre o formulário de publicação com a carteira selecionada. Confira o grupo e confirme. Alternativamente selecione uma carteira salva no formulário. Publicar a mesma carteira sem alterações no mesmo grupo retorna o bolão existente. Cotas e dados de terceiros da carteira local não são copiados; são configurados explicitamente dentro do bolão.
O registro de visualização começa ao abrir a lista de jogos na interface 7.0.3. Usuário e horários são definidos no servidor, e somente proprietário ou delegado com permissão de auditoria vê os registros dos outros integrantes. A ciência é declaração explícita, não prova de leitura; não retroage. O link WhatsApp não contém códigos de convite, nem concede acesso. O usuário deve entrar com conta autorizada.
Auditoria registra operações novas a partir da migração; não armazena conteúdo de comprovantes, emails ou códigos. Apenas o banco registra os eventos. Não realiza apostas nem pagamentos.

## Testes
`node test_v703_rls.mjs` (PGlite); `node test_v703_browser.cjs` (Playwright, autenticação e API simuladas); `npm test` para regressões.
