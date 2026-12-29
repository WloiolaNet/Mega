# MegaSena Lab 7.7.4 — situação financeira e administração de contas

## Situação financeira por bolão
- O integrante vê um resumo antes dos jogos: sem cota atribuída, pagamento pendente, pagamento parcial, em conferência, envio incompleto, comprovante recusado ou pagamento confirmado.
- Saldo em aberto é o valor atribuído menos os pagamentos confirmados manualmente. Comprovantes em conferência são mostrados à parte e não abatem o saldo até a aprovação. Não há cobrança nem movimentação financeira.
- A gestão financeira do grupo recebe uma coluna Situação na lista de cotas, incluindo integrantes ativos que ainda não receberam cotas. O integrante comum continua vendo somente a sua situação e os comprovantes autorizados.

## Administração da plataforma
- Diretório > Gerenciar: enviar ou reenviar link de redefinição ao e-mail confirmado (não há senha temporária, link de recuperação retornado ao administrador ou mudança imediata de senha). A função Edge gera o link na Auth e envia pelo provedor configurado.
- Limites: 5 minutos entre solicitações para um destinatário, 10 por hora por administrador, limite geral existente; somente admin central; outra conta administrativa é protegida.
- Bloquear/desbloquear o acesso aos grupos utiliza a suspensão MultiGroup já existente; não exclui a conta Auth e não altera a senha nem os registros financeiros.
- Histórico: último login, até 50 eventos de autenticação disponíveis no banco, 20 solicitações de recuperação. Não exporta IP, token, metadados ou senhas. Não é prova de que o usuário visualizou jogos.
- Na tela de login, Esqueci minha senha continua utilizando o SMTP do Supabase Auth; configure-o separadamente.

## Instalação
1. Aplicar migration_7_7_3.sql se a correção ainda não estiver instalada; aplicar migration_7_7_4.sql.
2. Implantar o novo send-group-invite.ts em supabase/functions/send-group-invite/index.ts mantendo os segredos existentes e a URL oficial permitida para redirecionamento de recuperação.
3. Publicar os arquivos do frontend; build.py gera index.html e MegaSena_Lab.html.
4. Testar com uma conta confirmada de teste. O usuário deve verificar a chegada e utilizar seu link por conta própria. A aceitação SMTP não comprova entrega.

## Testes
- Banco PGlite: permissões, histórico sem dados sensíveis, reservas e limites, preservação de pagamentos/comprovantes.
- Navegador Playwright: administração restrita, recuperação simulada, estados financeiros e ações existentes.
- Transporte SMTP/Resend simulado: somente destinatário autorizado; URL válida da Auth; rejeita destino de recuperação externo e não devolve token.
