# MegaSena Lab 8.7.0

## Central de notificações

O menu **Notificações** reúne avisos dos bolões e comunicados administrativos. A busca por “Comunicados e alertas” também leva a esse menu.

- Em **Recebidas**, o número ao lado do nome mostra quantas mensagens estão pendentes na conta. Os três cartões contam as mensagens no escopo do grupo escolhido. Categoria e situação filtram a lista. A ordem é da mais recente para a mais antiga, em páginas de 25.
- Com **Todos os meus grupos**, a lista inclui os comunicados ativos destinados à conta. O servidor entrega os comunicados sem identificar o grupo do destinatário. Por isso, ao escolher um grupo específico, a lista passa a exibir os eventos daquele grupo. A categoria **Comunicados** volta à visão de todos os grupos.
- **Marcar todas como lidas** abrange o escopo indicado na confirmação, inclusive outras páginas e itens fora dos filtros de situação e categoria. As marcações pertencem à conta conectada. Se uma das consultas falhar, a parte disponível permanece visível com um aviso e a ação em massa fica desabilitada.
- Ao selecionar um grupo, quem possui permissão de auditoria ou financeira pode acompanhar avisos. Os lembretes de pagamento continuam limitados aos grupos ativos e aos responsáveis financeiros autorizados.

## Para o administrador central

1. Abra **Notificações** e clique em **Nova mensagem**. Escreva o título e o texto ou escolha um modelo.
2. Selecione os destinatários. Confira a prioridade e a expiração. Para publicar imediatamente, deixe o início em branco. Para agendar, indique data e hora.
3. Clique em **Revisar destinatários**. Confira o público e o texto, clique em **Confirmar publicação** e confirme a operação.
4. Consulte **Enviadas** e **Agendadas** para conferir o histórico, o número de marcações de leitura e os avisos que ainda podem ser cancelados. Um agendamento cancelado passa ao histórico em **Enviadas**. A leitura indica uma marcação manual.

Ao trocar de aba na Central, o texto permanece em memória. Sair da Central ou encerrar a sessão descarta o rascunho. O envio é interno ao aplicativo. A Central consulta as duas fontes enquanto a aba está visível. Os avisos automáticos dos grupos continuam seguindo os eventos já configurados no banco.

## Instalação e testes

Atualização de interface para ambientes com as migrações 8.2, 8.6 e 8.6.1 já instaladas. Usa as consultas existentes, sem nova migração, sem duplicar registros e sem alterar o histórico ou as permissões do Supabase.

Use `npm run build` para gerar os arquivos estáticos. Execute `npm run typecheck`, `npm test`, `npm run test:rls:820`, `npm run test:rls:860`, `npm run test:browser:840` e `npm run test:browser:860`. O último inclui a regressão 8.6.1 e a integração 8.7.0. Para rodar apenas a nova suíte com respostas simuladas no Chromium, use `npm run test:browser:870`.
