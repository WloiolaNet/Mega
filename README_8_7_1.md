# MegaSena Lab 8.7.1

## Enviar para um grupo

Em **Notificações → Nova mensagem**, confira o nome em **Grupo de destino**. A Central sugere o grupo que você está usando. Se houver um grupo específico no filtro de **Recebidas**, a sugestão será esse grupo. O editor confirma o identificador no diretório de grupos ativos antes de selecionar o destino. Caso o grupo esteja indisponível, selecione outro grupo.

Use **Alterar** para procurar outro grupo já cadastrado. A troca vale apenas para a mensagem. O nome acompanha a prévia, a revisão dos destinatários e a confirmação. Para enviar a pessoas específicas ou à plataforma inteira, escolha a opção correspondente em **Destinatários** e revise o público indicado.

Um rascunho com título ou mensagem mantém o destino ao alternar entre as abas da Central. Sair do módulo descarta o rascunho.

## Receber e consultar

Os comunicados de grupo mostram o nome atual do grupo. O filtro de grupo em **Recebidas** reúne os comunicados e eventos do grupo escolhido. A marcação em massa abrange esse grupo, inclusive outras páginas e categorias. Os comunicados gerais ou diretos ficam em **Todos os meus grupos**.

A versão mantém as regras de destinatários e a exigência de vínculo ativo. Um envio anterior feito para usuários individuais permanece individual, mesmo que essas pessoas pertençam ao mesmo grupo.

## Atualização

Em um banco com a versão 8.6.1, aplicar uma vez o arquivo migration_8_7_1.sql antes de publicar a interface. A função lab86_inbox mantém a assinatura e os controles de acesso e passa a informar o escopo, o identificador e o nome do grupo. As tabelas, permissões e mensagens existentes são preservadas. O aplicativo anterior aceita os campos adicionais.

Executar npm run build, npm run test:rls:860 e npm run test:browser:860 para verificar a integração. As suítes incluem as novas verificações de grupo e de compatibilidade.
