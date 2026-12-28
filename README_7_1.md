# MegaSena Lab 7.1.0 — Administração de acessos

## Utilização
1. Entre com a conta proprietária de um grupo privado.
2. Acesse Administração de acessos pelo menu lateral ou Meus grupos > Administrar acessos.
3. Selecione o grupo privado.
4. Em Grupos de permissões, crie, duplique ou edite um perfil. Marque somente os menus e ações necessários e salve.
5. Na aba Usuários, selecione o integrante ativo, o perfil e confirme a associação. Revogue o acesso quando necessário.

Perfis iniciais por grupo:
- User: consulta jogos e próprios registros autorizados; sem ações administrativas.
- Power User: consulta, ciência e envio do próprio comprovante.
- Admin: gestão delegada dos integrantes, publicação, cotas e conferência financeira, auditoria, recibos e módulos analíticos. Não pode administrar os perfis, alterar a propriedade ou habilitar criação de grupos privados na plataforma.

Os três perfis são editáveis. Perfis novos são personalizáveis. Alterar um perfil repercute em todos os seus integrantes vinculados; um perfil em uso não pode ser excluído. O proprietário mantém direitos implícitos e não pode ser alterado por essa tela.

## Implantação
- Preserve dados e backup do banco. Execute as migrações anteriores até 7.0.4.
- Execute migration_7_1.sql no SQL Editor do projeto Supabase. Publique os arquivos estáticos somente após a migração concluir.
- A migração não remove dados nem amplia poderes já concedidos. Vincula automaticamente somente perfis padrão equivalentes; acessos legados personalizados permanecem até associação explícita. Convites novos mantêm o acesso básico original até associação.
- O servidor mantém o isolamento entre grupos e valida ações mediante RLS/RPC. Menus analíticos locais ocultos são uma preferência do aplicativo, não controle de segurança de recursos públicos ou locais. A versão antiga pode alterar permissões individuais e desvincular o perfil; atualize todos os clientes.
- Os comprovantes permanecem sujeitos às políticas de acesso privado já existentes. Nenhum pagamento é processado pelo aplicativo.

## Testes
npm test
npm run test:rls:71
npm run test:browser:71
Os testes RLS usam PGlite com dados sintéticos; testes de navegador simulam a API e não alteram contas reais.
