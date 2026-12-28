# MegaSena Lab 7.0.2 — acesso automático ao grupo
- Execute migration_7_0_2.sql após migration_7.sql no Supabase. Não apaga dados.
- Administrador: Meus grupos → selecione o grupo em que é proprietário → informe e-mail e nome de exibição → Convidar por e-mail. A plataforma grava convite individual direcionado, com prazo de sete dias. Compartilhe o link pelo WhatsApp se desejar (não envia e-mail automaticamente).
- Convidado: crie/confirme a conta, ou entre usando a conta existente com o endereço indicado. O servidor verifica o e-mail confirmado e aceita o convite automaticamente. Nenhuma outra conta poderá usar um convite direcionado.
- O login abre Meus grupos; em caso de novo convite, seleciona o grupo autorizado. Usuários sem vínculo não recebem acesso. Convites legados de código permanecem compatíveis.
- A revogação de um integrante também invalida convites por e-mail pendentes para aquela conta naquele grupo. O acesso só retorna após novo convite deliberado.
- Se login/cadastro por e-mail não funcionar, verifique SMTP e confirmação; o convite não substitui a autenticação.
