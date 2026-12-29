# MegaSena Lab 7.7.1 — e-mail transacional e administração central

## Atualização
1. Execute `migration_7_7_1.sql` no SQL Editor do projeto Supabase que já utiliza 7.7.0 (incluindo ciclo de vida dos grupos da 7.6.5). É transacional e não remove dados de grupos, cotas ou pagamentos.
2. Substitua a Edge Function existente `send-group-invite` pelo conteúdo de `supabase/functions/send-group-invite/index.ts` (cópia idêntica em `send-group-invite.ts`). A função valida os tokens na RPC e limita a origem à hospedagem atual. Não retire as validações.
3. Compile com `npm run build` e publique `index.html`, `MegaSena_Lab.html`, `sw.js`, `manifest.webmanifest` e fontes alterados no GitHub Pages.
4. A função não envia nada automaticamente na instalação. Convites são enviados quando o administrador os cria ou solicita o envio. Avisos de publicação e comprovantes exigem ação do administrador autorizado e confirmação.

## Gmail (padrão, sem credencial configurada automaticamente)
Recomenda-se conta exclusiva do aplicativo com verificação em duas etapas. Em https://myaccount.google.com/apppasswords crie uma senha de app, se a conta oferecer a opção. Nunca compartilhe a senha no chat, GitHub, HTML ou Storage público.
No painel Supabase, Edge Functions → Secrets, crie:
- `MEGA_GMAIL_USER`: endereço completo da conta remetente.
- `MEGA_GMAIL_APP_PASSWORD`: senha de app gerada (não a senha normal).
Gmail usa SMTP TLS implícito, smtp.gmail.com, porta 465. Não desative a verificação TLS. A disponibilidade real de conexão a partir do ambiente hospedado e a autenticação precisam ser verificadas com o teste do aplicativo.

## Resend (alternativo)
Verifique o domínio de envio no Resend e crie uma chave destinada ao envio de e-mails. Cadastre nos Secrets do Supabase:
- `RESEND_API_KEY`: chave privada.
- `MEGA_INVITE_FROM`: remetente autorizado, exemplo: MegaSena Lab <avisos@seu-dominio.com>.
Na área Administração da plataforma → Configuração de e-mail, selecione o provedor e salve. O diagnóstico mostra se os segredos estão cadastrados, não se são válidos. Envie um teste para a própria conta administradora e confira a caixa de entrada e o spam.
Em caso de falha definitiva, aguarde pelo menos um minuto para repetir; no caso de resultado incerto, confira com o destinatário e não repita automaticamente. Convites continuam disponíveis por link individual/WhatsApp. O histórico mostra a aceitação pelo provedor, não a leitura ou a entrega efetiva.

## Confirmação de cadastro e recuperação de senha (Supabase Auth)
Essas mensagens são independentes da Edge Function. No painel Authentication, configure o SMTP personalizado com Gmail (host smtp.gmail.com, porta 465, usuário e senha de app) ou os dados SMTP do Resend. O endereço remetente deve ser autorizado pelo provedor. Mantenha a confirmação do e-mail ativa e a URL de site https://wloiolanet.github.io/Mega/ e URLs de redirecionamento autorizadas para o aplicativo existente. Após configurar, teste uma conta autorizada e o fluxo Esqueci minha senha. Não desative confirmações para contornar falhas de entrega.

## Controles
- Escolha do provedor e histórico restritos ao administrador central (RLS e RPC).
- Destinatário real resolvido somente no backend para convites e avisos; não pode ser escolhido por endereço arbitrário na função.
- Avisos de publicação individuais apenas a integrantes ativos com e-mail confirmado, e avisos de recebimento apenas ao titular do comprovante, abertos pelo administrador financeiro. Não incluem dados financeiros ou anexos.
- Limites de envio, proteção contra duplicidade, estado incerto em caso de falha ambígua. Histórico registra destino mascarado. Não é serviço de pagamento ou registro de apostas.
- Testes locais: npm test, test_v771_rls.mjs (PGlite), test_v771_browser.cjs (Chromium e backend simulado), test_v771_mail.cjs (SMTP e API simulados). Login, SMTP e entrega reais ainda dependem da configuração das credenciais no Supabase.
