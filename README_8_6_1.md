# MegaSena Lab 8.6.1

## Criar um alerta personalizado

1. Entre como administrador central e abra **Administração do sistema → Comunicados e alertas**.
2. Em **Modelo**, selecione **Alerta personalizado**. Preencha o título e a mensagem. Para adaptar um modelo pronto, escolha o modelo e clique em **Personalizar este modelo**.
3. Use a prévia para conferir o texto e a prioridade. Selecione contas, um grupo ou todos os usuários ativos. A seleção inicial está vazia.
4. Deixe **Início** em branco para publicar imediatamente ou escolha uma data e hora. Confira a expiração, inicialmente definida para daqui a sete dias, e o fuso do dispositivo.
5. Clique em **Revisar destinatários**, confira o público e o texto e clique em **Confirmar publicação**. Alterar o aviso após a revisão exige uma nova conferência.

O histórico permite consultar a mensagem e cancelar avisos ativos ou agendados. A contagem indica quem marcou o aviso como lido. O cancelamento retira a mensagem da caixa na atualização seguinte.

## Onde o aviso aparece

- O painel destaca comunicados pendentes. A página **Notificações** mostra a mensagem e a opção de marcar como lida.
- Com sessão ativa e aba visível, o aplicativo consulta o banco a cada minuto e ao voltar para a aba. Nos demais módulos, fora da tela de composição, aparece um aviso discreto com o título de um alerta personalizado não lido da primeira página da caixa. Fechá-lo dispensa esse destaque durante a sessão e mantém a mensagem na caixa.
- A pessoa que estava desconectada pode consultar o aviso ao entrar durante a vigência. Não há som, push, e-mail nem WhatsApp. Um alerta muito curto pode expirar entre consultas.
- A lista de destinatários é definida na publicação. Uma conta incluída depois não recebe o alerta retroativamente. Acesso a um aviso de grupo exige vínculo ativo e grupo disponível.
- Os limites são de 100 para o título e 1.000 para a mensagem. O editor usa os contadores nativos do navegador, que podem contar um emoji como duas posições. O texto é exibido literalmente, sem interpretar HTML.
- Cada administrador pode publicar até 20 comunicados por hora, somando modelos e avisos personalizados. O início pode ser programado até 90 dias à frente e a duração máxima é de 90 dias.

## Instalar sobre a versão 8.6.0

Aplique `migration_8_6_1.sql` no projeto Supabase já atualizado para 8.6.0. Publique a versão gerada por `npm run build`. O banco continua aceitando os cinco modelos anteriores. As contas comuns não podem criar comunicados nem consultar o histórico administrativo. As mensagens só ficam disponíveis aos destinatários elegíveis e à administração central.

Execute `npm run test:rls:861` e `npm run test:browser:861` para testar com dados fictícios. Os comandos de teste da 8.6.0 também chamam os novos testes por meio de scripts posttest.
