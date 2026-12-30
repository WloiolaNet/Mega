# MegaSena Lab 8.7.5

## Estabilidade e Confiabilidade

- **Bolão selecionado** — Dashboard, Bolões, Cotas e pagamentos e Transparência usam a mesma seleção. Ao mudar de bolão, os rascunhos de despesa, anexos e relatórios da seleção anterior são limpos. Confira o nome do bolão na confirmação da despesa.
- **Totais financeiros** — o aplicativo carrega as páginas de pagamentos e cotas antes de calcular o saldo. Se a consulta falhar ou detectar registros duplicados entre páginas, use Atualizar na aba para consultar novamente.
- **Mega da Virada 2026** — a Visão geral e a conferência dos bolões reconhecem o resultado do concurso 3100 também no histórico geral. A base central tem prioridade, seguida do histórico especial. As estatísticas continuam baseadas no histórico selecionado.
- **Notificações** — cada leitura tem limite de 10 segundos. Com uma fonte disponível, a caixa exibe os avisos recebidos e sinaliza que a consulta está parcial. Use Atualizar ou aguarde a atualização automática.
- **Convites** — quando falta a data de envio da confirmação, confira o endereço e o serviço de autenticação. O botão de reenvio depende da autorização do servidor.

## Recursos anteriores

- **Abertura dos grupos** — o painel libera a seleção de grupo enquanto carrega o resumo. Se a conexão demorar, use **Atualizar painel** para tentar novamente.

- [Mega da Virada na Visão geral](README_8_7_3.md) — próximo sorteio, prêmio estimado, contagem regressiva e último resultado.

- [Acompanhamento dos convites](README_8_7_2.md) — cadastro, confirmação do e-mail, entrada no grupo e reenvio manual.

- [Grupo de destino nas notificações](README_8_7_1.md) — seleção do grupo atual, troca de destinatários e filtro por grupo em Recebidas.

- [Central de notificações unificada](README_8_7.md) — mensagens administrativas e avisos de grupos em uma caixa, com envio e agendamento para a administração central.

- [Alertas personalizados 8.6.1](README_8_6_1.md) — texto livre, prévia e avisos automáticos dentro do aplicativo.

- [Comunicados e alertas administrativos 8.6.0](README_8_6.md) — destinatários autorizados, agendamento, expiração e leitura privada.
- [Correções de homologação 8.5.1](README_8_5_1.md) — versão consistente e estado das verificações de backup.
- [Laboratório estatístico 8.5](README_8_5.md) — validação cronológica comparativa, calibração, auditoria de cobertura e precisão Monte Carlo.
- [Central de segurança e monitoramento](README_8_4.md) — diagnóstico estrutural, acessos, auditoria e controle de verificações de backup.

- [Relatórios financeiros e conciliação](README_8_3.md) — saldos individuais, visão consolidada e extratos com exportação.
- [Central de notificações](README_8_2.md) — histórico privado, filtros, leitura e lembretes internos.

- [Novidades da versão 7.7.8](README_7_7_8.md) — critérios auditáveis de geração e comparação cronológica.
- [Novidades da versão 7.7.7](README_7_7_7.md) — interpretação automática, mapa interativo e leitura dos testes de inteligência estatística.
- [Novidades da versão 7.7.6](README_7_7_6.md) — interpretação e comparação pareada das simulações Monte Carlo.
- [Novidades da versão 7.7.5](README_7_7_5.md) — aba Cotas e pagamentos, gestão por integrante e filtros.
- Administração da plataforma > Configuração de e-mail > Credencial do Gmail: disponível no site oficial ao administrador central com e-mail confirmado correspondente a MEGA_GMAIL_USER.
- Utilize somente a senha de aplicativo do Google de 16 caracteres. O campo não é pré-preenchido nem persistido no dispositivo. O servidor recebe a senha por HTTPS, criptografa com AES-256-GCM e chave derivada via HKDF da credencial de serviço do backend. A tabela armazena somente ciphertext, nonce e metadados; nenhum usuário autenticado ou anônimo pode consultá-la ou alterá-la. O endpoint de gravação verifica o administrador, o remetente configurado e a origem, e a RPC verifica novamente a identidade e o perfil. A auditoria registra somente o evento.
- A senha cadastrada no aplicativo prevalece sobre a variável antiga MEGA_GMAIL_APP_PASSWORD. Se a chave de serviço for rotacionada, recadastre a senha no aplicativo. Mantenha a chave de serviço apenas no servidor.
- Confirmação de conta e recuperação de senha ainda usam o SMTP separado do Supabase Auth. Resend permanece configurado via segredos do servidor.
- Instalação: execute migration_7_7_2.sql; implante send-group-invite.ts na Edge Function existente; publique o HTML e os demais arquivos do site. O remetente precisa estar cadastrado em MEGA_GMAIL_USER. Faça teste real após o cadastro; a aceitação do provedor não comprova entrega.

## Administração central anterior
# MegaSena Lab 7.7.1 — Administração central e convites

## Atualização
- Frontend estático: `index.html`, `MegaSena_Lab.html`, `manifest.webmanifest` e `sw.js`.
- Execute `migration_7_7_0.sql` no SQL Editor do Supabase após as migrações 7.0–7.6.4 (7.6.5 e 7.6.3 não são dependências).
- A migração não nomeia administrador automaticamente. Em ambiente autorizado, confira a conta existente em Authentication → Users e execute, somente após autorização:
```sql
insert into public.lab770_admins(user_id)
select id from auth.users
where lower(email) = lower('EMAIL_CONFIRMADO_DO_ADMIN')
  and email_confirmed_at is not null
on conflict do nothing;
```
- A administração central não concede acesso a arquivos privados, nem muda a propriedade de grupos. Associação inicial como visualizador; permissões por grupo configuradas pelo proprietário. A suspensão bloqueia o acesso MultiGroup, não a autenticação do Supabase nem eventuais aplicativos legados. Proprietários e administradores centrais são protegidos. Não há exclusão global de contas.
- Diretório inclui contas sem grupo; pesquisa, paginação de contas e grupos, associação direta, revogação, criação de grupos e auditoria. Não altera cotas, pagamentos ou comprovantes.

## Envio de convites pelo Resend (configuração necessária)
1. Configure e verifique o domínio remetente na conta Resend. Crie uma chave API com autorização de envio. **Não coloque a chave no HTML, no GitHub, em public-config.json ou no chat.**
2. No Supabase → Edge Functions → Secrets, configure `RESEND_API_KEY` e `MEGA_INVITE_FROM` (exemplo ilustrativo: MegaSena Lab <convites@SEU-DOMINIO-VERIFICADO>).
3. Implante a Edge Function `send-group-invite` com o código em `supabase/functions/send-group-invite/index.ts` (no repositório Pages, a cópia `send-group-invite.ts` pode ser usada). A função consulta o RPC autenticado usando o JWT do usuário, e usa o service role somente no RPC que registra a resposta do provedor. Mantenha a verificação do JWT quando compatível com a configuração do projeto; se necessário, a validação do JWT ocorre também no RPC.
4. Faça um convite de teste a uma caixa de entrada autorizada. Confira o retorno no aplicativo e no painel do provedor. A indicação “Aceito pelo serviço de e-mail” não significa entrega confirmada. Quando o serviço faltar ou falhar, o convite continua registrado e pode ser copiado ou compartilhado pelo WhatsApp.
5. O reenvio de convites pendentes é limitado; o código de convite é vinculado ao e-mail, ao grupo e ao prazo. Não há envio em massa. O Resend recebe apenas o endereço, o nome do grupo e o link do convite.

Para uma conta recém-criada, a confirmação do endereço continua pelo Supabase Auth; configurar SMTP do Auth é uma etapa separada da entrega de convites MultiGroup.

## Testes locais
`PGLITE_MODULE=/caminho/pglite/dist/index.js node test_v770_rls.mjs`
`NODE_PATH=/caminho/playwright CHROMIUM_PATH=/caminho/chromium node test_v770_browser.cjs`

- [Novidades da versão 7.7.4](README_7_7_4.md) — situação financeira, recuperação administrativa e histórico.

## Versão 8.0
Consulte [README_8_0.md](README_8_0.md) para as mudanças, testes e migração de avisos privados.

## 8.1 — Ciclo de vida dos bolões
Consulte [README_8_1.md](README_8_1.md) para migração, operação e testes.
