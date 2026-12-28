# MegaSena Lab 7.0.4 — comprovantes bancários privados

## Instalação
Aplique `migration_7_0_4.sql` **depois** da 7.0.3; depois publique os arquivos estáticos da versão. A migração mantém os registros anteriores, suas cotas, arquivos e políticas de acesso. Não realiza Pix, não movimenta valores, não registra apostas. A atualização cria campos de autoria e usa a identidade autenticada no banco. Nos registros anteriores, o participante era o único autorizado a anexar e finalizar; a autoria anterior é preservada conforme essa regra, sem inventar tamanho de arquivo histórico.

## Fluxo
1. Proprietário ou administrador delegado com permissão **finance**: Meus grupos → selecione o bolão → **Gerenciar cotas**, atribua cotas e valor real combinado.
2. Em **Anexar comprovante de um integrante**, selecione quem possui cota, saldo em aberto e não possui pagamento pendente. Informe o valor real já pago e selecione PDF, JPG ou PNG (até 5 MB).
3. Clique **Anexar comprovante** e confirme as informações. O arquivo vai ao bucket privado lab7-pix-private; o registro vincula grupo, bolão, pagador, valor, formato, autoria, datas e caminho do arquivo.
4. O estado passa a **Aguardando conferência**; nenhum pagamento é confirmado automaticamente. Após conferência do crédito real, clique em Confirmar manualmente ou Recusar. O mesmo administrador pode realizar as duas ações, que são separadas e auditadas.
5. Se o envio falhar, a administração financeira pode retomar, finalizar arquivo previamente enviado ou cancelar a tentativa. Não há substituição silenciosa de arquivo.
6. Visualizadores podem consultar/baixar apenas comprovantes finalizados próprios. Participantes autorizados também podem anexar o próprio comprovante; perfil de convidado não ganha automaticamente essa permissão.
7. **Visualizar comprovante** carrega uma cópia autorizada na memória do navegador: imagens têm prévia local e PDF abre no visualizador nativo pelo link na janela. **Baixar arquivo original** mantém formato e bytes originais. A prévia é descartada ao fechar, trocar grupo/bolão ou sair. Arquivos baixados permanecem no dispositivo.
8. Autoria: conta que iniciou, uploader informado pelo Storage (pode estar indisponível), conta que finalizou envio e conta que conferiu. O financeiro autorizado pode consultar os nomes dos integrantes. Log de auditoria registra ações e atores sem incluir conteúdo do comprovante.

## Validação
`node test_v704_rls.mjs` (PGlite, dados fictícios), `node test_v704_browser.cjs` (Playwright, API e autenticação simuladas), `npm test` (regressões). Os testes reais de login e de arquivo bancário devem ser feitos pelo usuário.
