# Implantação 6.1 Cloud — GitHub Pages + Supabase

## 1. GitHub Pages
- Crie um repositório em sua conta, por exemplo megasena-lab, vazio e sem dados privados. Extraia o ZIP e envie os arquivos da raiz para a branch main (incluindo a pasta oculta .github/workflows). Use GitHub Desktop ou Git se o upload pelo navegador não preservar a pasta oculta.
- Vá a Settings → Pages → Build and deployment → Source → GitHub Actions. Habilite Actions quando necessário. A publicação depende de sua conta, permissões e regras de branch. O repositório contém apenas dados públicos e código, nunca o backup dos usuários.
- O workflow .github/workflows/pages.yml executa o motor Expert, gera HTML e publica os arquivos estáticos. A execução diária/manual consulta os concursos oficiais, valida integridade e registra atualizações no repositório. Uma falha da CAIXA interrompe a atualização (o site anterior continua publicado). Proteção de branch pode exigir commit manual ou liberação da automação.
- Após execução bem-sucedida, copie a URL fornecida por Settings → Pages; exemplo ilustrativo: https://SEU_USUARIO.github.io/megasena-lab/ . Compartilhe no WhatsApp.
- Opção simples: publique a branch com index.html e arquivos PWA; assim não terá o workflow automático de atualização. O app continua com consulta direta e importação oficial.
- PWA: HTTPS, manifest.webmanifest, ícones, sw.js com rede primeiro e cache do HTML para uso offline; se offline, confira novamente o último concurso ao voltar à internet. Nenhum token de login armazenado no cache do service worker.

Documentação: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

## 2. Banco Supabase
- Na 6.1, para que os usuários vejam apenas a etapa de login, crie o arquivo **supabase/public-config.json** (URL HTTPS do projeto e chave sb_publishable_ pública) e execute python build.py. Modelo: `{"url":"https://SEU-PROJETO.supabase.co","key":"sb_publishable_SUA_CHAVE_PUBLICA"}`. Substitua os exemplos por valores reais. O build rejeita chaves não-públicas. A configuração já salva localmente pelo usuário tem prioridade. Não coloque senha de banco, senha de usuário, chave secreta ou service_role no código público. Sem esse arquivo, o app continua em modo local com configuração opcional.
- Para migrar carteiras de um HTML local ou aparelho diferente: abra Meus palpites na origem → Backup JSON; depois na página publicada → Restaurar backup.
- Crie um projeto na sua conta. Não há projeto/hospedagem real provisionado nesta entrega.
- No SQL Editor, execute supabase/schema.sql (tabela privada lab5_portfolios, RLS) e **depois** supabase/migration_6.sql (lab6_groups, lab6_group_members, função de verificação e RLS). Se já executou a 5.0, basta aplicar migration_6.sql; schema.sql é idempotente para a estrutura original. Não apaga os dados 5.0.
- Em Authentication → Users, crie duas ou três contas de teste. Use login e-mail/senha configurado no projeto. Não publique credenciais do administrador.
- Em Configurações da MegaSena Lab, informe a URL do projeto HTTPS (*.supabase.co) e chave pública publishable ou JWT anon. **Nunca service_role, chaves secretas ou senha do banco**. Salve configuração e entre. Senha e token não ficam persistidos.
- Carteiras privadas: envio/recebimento manual, conflito não sobrescrito. A origem web anterior e a origem do GitHub Pages têm armazenamentos diferentes; faça backup JSON na 5.0 e restaure na 6.0.
- Bolão compartilhado: selecione carteira com participantes, publique snapshot após consentimento. Cada participante entra na própria conta, informa ao proprietário seu identificador UUID (mostrado em Gestão de bolões). Proprietário autoriza leitura pelo UUID. Participante consulta os grupos. Proprietário revoga ou elimina grupo; membro pode retirar seu acesso. Snapshot não inclui controles locais de valores declarados e não é aposta registrada.
- Teste em projeto real antes de usar informações de terceiros: A cria carteira privada e grupo; B não vê até ser autorizado; C nunca vê; B não pode convidar, apagar grupo, alterar snapshot ou ler carteira privada de A; A revoga B (B perde leitura). Sem login (anon), ambos os recursos são negados. Essas regras passaram num PostgreSQL local com estrutura de auth simulada, mas ainda precisam de teste em seu projeto Supabase real.
- Se necessário, configure rate limit, monitoramento, retenção e backups conforme limites escolhidos. Nunca compartilhe a conta proprietária.
Documentação: https://supabase.com/docs/guides/database/postgres/row-level-security e https://supabase.com/docs/guides/getting-started/api-keys

## 3. Atualizar resultados
- Consulta manual no painel: endpoint público da CAIXA, validação do último registro, sequência, data e dezenas; incorpora somente resultados novos, até 30 por consulta (arquivos privados continuam no browser).
- Automação GitHub: python scripts/update_results.py, até 60 faltantes. Edição especial identificada manualmente após resultado oficial: python scripts/update_results.py --virada ANO:CONCURSO, depois python build.py. Na execução manual do workflow, informe virada=ANO:CONCURSO e atualizar=true.
- A fonte pública pode mudar, bloquear ou ficar indisponível. Não há persistência central de rateios completos da série; o módulo de cotas consulta rateio somente do alvo e permite entrada manual se a consulta falhar.

## 4. Checklist antes de compartilhar
- [ ] GitHub Pages público testado por link no celular.
- [ ] Último concurso comparado com o portal CAIXA.
- [ ] Migrações Supabase executadas.
- [ ] A/B/C e anon testados no projeto real.
- [ ] Cópia de segurança JSON exportada e restaurada.
- [ ] Compartilhamento de teste no WhatsApp.
