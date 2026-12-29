# MegaSena Lab 8.4.0 — Central de segurança e monitoramento

## Operação
- Menu **Segurança e monitoramento**: somente administrador central com e-mail confirmado e acesso não suspenso. O banco também verifica o perfil, independentemente da interface.
- Diagnóstico sob demanda: resposta da API (tempo de ida e volta), presença de RLS em tabelas selecionadas, bucket de comprovantes privado e presença das duas políticas restritivas esperadas. Não demonstra ausência de vulnerabilidades nem uptime.
- Inventário agregado de contas, grupos, bolões, cotas, pagamentos, despesas e objetos privados. Exportação JSON sem conteúdo dos registros, arquivos, caminhos, e-mails ou credenciais.
- Última execução pública da validação do GitHub Actions na branch main, consultada sem credencial; quando a API falha, apresenta indisponibilidade. Não confirma publicação do site.
- Histórico de e-mail de sete dias: aceito, falhou, incerto, em processamento. A aceitação pelo provedor não confirma entrega. Teste real na Administração da plataforma.
- Histórico de acessos: primeira observação autenticada pela aplicação por conta/dia (horário de São Paulo), a partir da instalação; consulta limitada aos últimos 90 dias. Não registra IP, dispositivo ou token e não representa todos os logins do provedor. Os registros são mantidos no banco; não há expurgo automático nesta versão.
- Auditoria central existente e histórico de verificações declaradas, paginados.
- Registro de verificação de uma cópia externa do banco, Storage, código/configuração e teste de restauração, com data de servidor e administrador responsável. Um registro por tipo/dia. Declaração manual, não garantia de integridade nem execução automática.
- Guia de recuperação com links oficiais do Supabase. O backup do banco não copia os arquivos do Storage; preserve esses arquivos e segredos de servidor separadamente, em armazenamento protegido. Teste em homologação antes de restaurar produção.

## Instalação
1. Aplicar migration_8_4.sql após as migrações anteriores; reexecutável. Cria duas tabelas privadas e RPCs, sem modificar registros existentes.
2. Publicar o código e HTML compilados. A atualização do service worker usa novo cache do aplicativo.
3. Testar como administrador central e usuário comum. Se o banco estiver indisponível ou a migração não instalada, o diagnóstico apresenta indisponibilidade e não falsifica indicadores.
4. Validar cópias reais conforme o plano de recuperação e a política de retenção definida pela administração.

## Testes
- npm run typecheck; npm run build; npm test
- npm run test:rls:840: banco isolado PGlite, regressão 8.0–8.3, idempotência, isolamento, suspensão, registros e inventário.
- npm run test:browser:840: Playwright, serviços simulados, controles, filtros, exportação, estados de erro e mobile.
- Testes locais não confirmam o estado real do ambiente de produção nem a existência de backups externos.
