# MegaSena Lab 7.0 MultiGroup
Site: https://wloiolanet.github.io/Mega/

## Implantação
1. Preserva os dados 5/6.2. Execute migration_7.sql via SQL Editor do projeto Supabase, em uma única transação. Cria seis tabelas e o bucket privado lab7-pix-private; RLS e RPCs restritas.
2. Opcionalmente execute audit_7.sql em SQL Editor (somente registros artificiais, transação revertida; teste de metadados, não upload real).
3. Execute python build.py para gerar index.html e MegaSena_Lab.html. A URL e chave publishable públicas estão em public-config.json; não armazene chaves secretas ou credenciais no código.
4. Compartilhe o site. Cada conta precisa ser criada e confirmada via Authentication. Para cadastro autônomo de e-mails externos, configure SMTP próprio (Supabase limita o serviço padrão aos membros da organização); alternativa: administrador cria contas confirmadas no painel Auth, cada pessoa usa sua senha exclusiva.
5. Para atualização do browser: Ctrl+F5. PWA preservada; grupos e recibos não são salvos offline.

## Operação
- Configurações: entrar ou criar conta. Sessão somente em memória; não reutiliza senha.
- Meus grupos: Criar grupo privado; gerar convite individual utilizável uma vez por até sete dias, enviar pelo WhatsApp. Membro entra com código e nome de exibição.
- Administrador publica jogos, atribui cotas e valor total em reais por usuário. Cotas com pagamentos não são alteráveis, exceto se todos os envios forem cancelados antes de conferência.
- Integrante registra Pix anteriormente realizado, escolhe PDF/JPG/PNG de até 5 MB. O arquivo fica no bucket privado e os metadados/valor/status no PostgreSQL; não há link público. O administrador confere manualmente o crédito na conta recebedora antes de confirmar ou recusar.
- Pagamento não é iniciado, enviado ou validado automaticamente; não armazena dados de cartão, chave bancária ou senha. Evite dados não necessários no arquivo.
- Revogar acesso impede leituras posteriores do grupo e seus documentos. Cópias anteriormente baixadas não são revogáveis. Cotas e pagamentos históricos são preservados para auditoria; arquivos de tentativas canceladas permanecem privados e requerem rotina futura de retenção/limpeza.
- Bolões locais/legados preservados; dados locais de dispositivo não são isolados por usuário. Use Meus grupos para compartilhar com controle autenticado.

## Testes
- npm test (motor anterior)
- PGLITE_MODULE=/caminho/pglite/dist/index.js node test_v7_rls.mjs (PostgreSQL local simula Auth/Storage).
- CHROMIUM_PATH=/caminho/chromium node test_v7_browser.cjs (Playwright + respostas HTTP simuladas, cenário desktop/celular).
- Homologação final: contas reais, convite, upload e download autenticados, conferência manual e revogação; sem comprovantes reais até verificar.
