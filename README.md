# Versão 7.6.5 — ciclo de vida dos grupos

Em Meus grupos → Configurações, o proprietário pode arquivar (somente consulta), restaurar e, quando não existe histórico financeiro, excluir definitivamente após exportar JSON e confirmar o nome. A migração 7.6.5 não arquiva nem exclui registros, só instala os recursos. Execute migration_7_6_5.sql após 7.6.4; a versão opcional 7.6.3 pode estar ausente. Grupos com cotas, pagamentos, despesas, premiações, arquivos ou eventos financeiros permanecem protegidos e devem ser arquivados. Envios pendentes e bolões em exclusão devem ser resolvidos antes do arquivamento. O backup JSON é uma exportação privada de consulta, sem tokens de convite e sem restauração automática. Uma auditoria mínima independente preserva a operação, mesmo quando o grupo é excluído; contas de login e demais grupos não são removidos.

Testes: npm run test:rls:765 e npm run test:browser:765 (PGlite e Chromium com dados sintéticos). A instalação em produção não testa exclusão de dados reais.

# MegaSena Lab 7.6.4 MultiGroup

**Novidades 7.6.4:** Na lista de integrantes, o proprietário pode excluir o vínculo quando não há cotas, pagamentos, visualizações ou registros de premiação; registros vinculados são preservados com revogação. A conta global nunca é excluída. Execute a migração independente `migration_7_6_4.sql` no Supabase.

**Novidades 7.6.3:** Consulta online de resultados encerrados e rateios oficiais por faixa, contabilização separada de prêmios efetivamente recebidos e distribuições realizadas, cotas congeladas no primeiro recebimento, comprovantes privados e estimativa provisória de custos. Requer migration_7_6_3.sql após 7.6.0. A consulta nunca usa o prêmio estimado do próximo concurso.

**Novidades 7.6.2:** Preço da carteira reaproveitado na publicação e preenchimento sugerido da despesa; confirmação explícita do pagamento real, alertas de custo e prevenção de sugestão duplicada. Nenhuma migração SQL adicional.

**Novidades 7.6.1:** Conferência histórica de todos os jogos gerados, com resumo por palpite, melhor concurso e dezenas coincidentes, distribuição de 4/5/6 acertos e detalhamento individual. Sem nova migração SQL.

**Novidades 7.6.0:** [Portal da transparência por grupo e bolão](README_7_6.md). Requer migration_7_6.sql após 7.5.1.

**Novidades 7.5.1:** [exclusão definitiva de bolões e comprovantes](README_7_5_1.md). Requer migration_7_5_1.sql.

**Novidades 7.5.0:** [publicação central de resultados](README_7_5.md). Requer executar migration_7_5.sql antes de usar.

**Novidades 7.4.0:** [sistema visual unificado](README_7_4.md). Sem nova migração SQL.

**Novidades 7.3.1:** [novo cadastro de comprovantes e seleção de arquivos](README_7_3_1.md). Sem migração SQL.

**Novidades 7.3.0:** [nova área de grupos, ícones Lucide e layout responsivo](README_7_3.md). Sem nova migração SQL.

**Novidades 7.2.0:** [interface modernizada e TypeScript](README_7_2.md). Não requer migração SQL adicional.

**Novidades 7.1.0:** [Administração de acessos e grupos de permissões](README_7_1.md). Aplicar migration_7_1.sql depois da migração 7.0.4 e antes de publicar o novo HTML.

**Novidades 7.0.5:** [login inicial e identificação da conta conectada](README_7_0_5.md). Sem nova migração SQL. Mantém a migração 7.0.4 para [anexo administrativo de comprovantes, autoria e visualização privada](README_7_0_4.md).

Veja [README_7_0_2.md](README_7_0_2.md): convites por e-mail confirmado e entrada automática.

Hotfix: mensagens de autenticação específicas e recuperação de senha por e-mail com formulário de confirmação. A entrega de e-mail depende da configuração do Supabase; nenhuma credencial de recuperação é persistida.

Veja [README_7.md](README_7.md) para a nova operação, migração e condições do cadastro de contas.
Aplicação de análise histórica e engenharia combinatória. Consolida as etapas 5.1 Cloud, 5.2 Analytics, 5.3 Intelligence, 5.4 Bolão Manager e 6.0 Expert. Não realiza apostas, não movimenta pagamentos e não prevê resultados.

## Revisão 6.2 (anterior) — Banco de dados

- Projeto Supabase provisionado com RLS; conexão pública incorporada ao site.
- Em Meus palpites, Salvar no banco envia uma carteira selecionada e Carregar carteiras do banco recupera os registros da conta conectada. Não há envio automático.
- Crie o usuário no painel Authentication → Users; utilize e-mail e senha no aplicativo.
- Não coloque segredos no repositório. O arquivo public-config.json contém somente URL e chave pública.

## Revisão 6.1
- Ajuste de espaçamento e largura em filtros e controles (desktop e celular).
- Gestão de bolões lista todas as carteiras locais e permite criar um bolão a partir de uma carteira sem participantes, preservando o original.
- Configurações indicam o estado da nuvem, disponibilizam restauração de backup e aceitam configuração pública de implantação.
- Site: https://wloiolanet.github.io/Mega/.
- Banco local usa o mesmo IndexedDB para preservar as carteiras na mesma origem. Migração de arquivo HTML/ outro dispositivo é feita via backup JSON.


## Iniciar / migrar
1. Abra **MegaSena_Lab.html** em Chrome/Edge/Firefox/Safari atualizado. INICIAR.cmd auxilia no Windows. Todo o motor e os resultados iniciais estão incluídos no HTML; não há backend obrigatório.
2. Se já utiliza 5.0, **exporte primeiro o Backup JSON em Meus palpites**. A 6.0 utiliza o mesmo IndexedDB da 5.0 quando publicada na mesma origem web, mas arquivos locais diferentes e dispositivos diferentes podem ter armazenamentos distintos. Restaure o backup v5 na nova versão; o formato de registros é compatível. A versão 6 preserva os registros e acrescenta metadados opcionais e controles locais de bolão. Não sobrescreve conflitos.
3. A base inicial inclui 3.099 concursos (nº 1–3099, de 11/03/1996 a 15/12/2026) e 17 edições especiais (2009–2025). Veja dados/FONTES_V5.md. A base geral foi obtida de ValorFinal (CC BY 4.0, fonte primária CAIXA), validada sem lacunas, cruzada com as 17 edições e conferida por amostragem direta de dez concursos. Na criação da 6.0, o endpoint CAIXA ainda retornava 3099. Não há resultado da edição 2026 incorporado. O histórico inicial não inclui todos os rateios de prêmios.
4. Confira a data do último resultado. Use **Painel de desempenho → Consultar CAIXA** para consultar a fonte pública e atualizar até 30 resultados pendentes após conferir o último registro e integridade. Se houver indisponibilidade, divergência de dados ou limite, preserve a base anterior e importe XLSX/CSV ou execute atualização do GitHub. Para uma edição da Virada, importe a identificação explícita após confirmação oficial; não inferimos a edição por data. A automação pode exigir ajustes futuros se o endpoint mudar.

## Módulos
- **Visão geral / Inteligência estatística:** frequência, atraso, pares, trincas, intervalos de confiança, indicadores exploratórios e testes do identificador do concurso.
- **Gerar palpites:** 6 a 20 dezenas, 1 a 200 jogos, escolha de filtros opcionais, máximo de repetidas do último resultado, otimização gulosa por grupos 4/5/6 e objetivo híbrido. Os filtros não alteram a probabilidade de uma combinação individual em sorteio justo.
- **Conferência:** cole jogos ou use a carteira gerada, confira todo o histórico ou período escolhido, exporte detalhes CSV e compartilhe texto/arquivo no WhatsApp. Coincidências históricas não comprovam mais chances futuras.
- **Meus palpites:** salve um alvo explícito (nº concurso ou ano da edição especial), jogos, identificação de estratégia quando disponível, declaração manual de aposta realizada (não comprovada) e cotas opcionais. O banco local é IndexedDB; exporte backups regularmente.
- **Cobertura e orçamento:** teto de referência, cobertura combinatória, simulação Monte Carlo e auditoria condicional de fechamento matemático do universo de 6–20 dezenas. Uma garantia condicional só vale se todas as seis dezenas sorteadas estiverem naquele universo.
- **Laboratório de cobertura:** auditoria exata da chance de haver pelo menos um jogo com 4, 5 ou 6 acertos, considerando todas as 50.063.860 combinações possíveis do sorteio de seis dentre 60. Cada resultado entra uma única vez; não soma probabilidades de jogos sobrepostos. A tabela de melhor acerto separa faixas exclusivas. A comparação exata entre referência e carteira selecionada usa a última busca evolutiva disponível, ou a busca gulosa (identificada no resultado); ambas de igual quantidade e tamanho. Uma melhoria na sena não implica melhoria simultânea em quadra ou quina.
- **Algoritmo genético:** usa parâmetros da aba Gerar palpites. População de carteiras, seleção por torneio, cruzamento, mutação com filtros, elitismo, semente reproduzível, comparação ao mesmo custo e exportação de trajetória. Limite de busca evolutiva: 40 jogos de 6 a 12 dezenas; para tamanhos maiores, use a busca gulosa. A referência inicial é preservada se não houver melhora segundo o objetivo. Não garante ótimo global ou ganho financeiro.
- **Laboratório de modelos:** mínimo 150 concursos. Seleciona os últimos 500, 1000, 2000 ou até 5000 registros do período ativo, reserva 20 sorteios para aquecimento, divide o restante em 60% treino, 20% validação, 20% teste final. Compara uniforme (10% por dezena), Bayes com suavização de frequência, janela recente, modelo condicional e regressão logística regularizada. Os atributos de cada concurso usam somente os sorteios anteriores. A regularização é selecionada pela validação, o modelo ajustado ao treino+validação e aplicado sem novo ajuste ao teste reservado. O teste mede Brier, log loss, acertos médios de listas exploratórias de seis, não lucro. As marginais são calibradas para somar seis. Não há evidência de capacidade preditiva futura; testar muitas janelas pode introduzir seleção retrospectiva. Não gera aposta a partir do modelo automaticamente.
- **Painel de desempenho:** acompanha carteiras locais, resultados disponíveis, pendentes, coincidências e classificação por data anterior ao sorteio versus retrospectivo. Declaração de aposta e data local não são comprovantes; a data anterior é critério conservador (dia anterior, fuso São Paulo). As exposições das carteiras são distintas; o painel não demonstra vantagem causal de método.
- **Gestão de bolões:** selecione carteira com cotas. Declare contribuições manualmente e consulte rateio por combinação simples premiada da CAIXA, quando a fonte retornar o resultado consistente; também é possível digitar valores. Em prêmios ampliados calcula C(acertos,k) × C(tamanho−acertos,6−k). A divisão de centavos usa maior resto e preserva a soma nominal. O rateio é potencial, bruto e depende de apostas efetivamente registradas e regras oficiais; uma aposta adicional poderia alterar o rateio. Não é cobrança, comprovante de pagamento ou distribuição de dinheiro.
- **Compartilhamento Supabase:** proprietários publicam snapshot de carteira e cotas; autorizam usuários autenticados específicos pelo UUID, revogam acesso, membros podem sair. Controle de contribuições e rateios locais não é compartilhado. Snapshot imutável para rastreabilidade; republique após alteração, não há edição simultânea.
- **PDF/CSV/WhatsApp:** impressão via navegador, arquivo CSV para Excel, texto ou TXT compartilhável para WhatsApp. Gera mensagem/arquivo; usuário escolhe destinatário e envia.

## Publicação GitHub Pages e Supabase
Leia **PUBLICACAO.md**. Os arquivos estão prontos, mas não foi criado um projeto/repositório ativo do proprietário nesta entrega. A primeira versão online está no endereço acima; autenticação e sincronização reais ainda dependem do Supabase. Os dados públicos ficam no HTML e nos CSV do repositório, enquanto o Supabase hospeda somente carteiras e snapshots autorizados.

## Segurança e preservação
- Nunca coloque senhas, chave service_role, secret keys ou backups privados no GitHub. Chave Supabase publishable/anon pública + RLS é a integração do aplicativo.
- Sessão de usuário permanece em memória e exige novo login após recarregar; sincronização é explicitamente manual para evitar enviar dados indevidos. UUID de conta não é credencial.
- Backups da v6 incluem carteiras e ledger local; histórico pode ser exportado por CSV. Limpar dados do site pode apagar IndexedDB. Use backup antes da migração para GitHub Pages.
- Não inclua CPF, telefone ou dados bancários em nome de cotista. Compartilhe somente aliases com consentimento dos participantes. Não compartilhe um perfil de navegador entre usuários com dados que devem ficar separados.

## Testes e build
- python build.py gera HTML portátil e index.html.
- npm test roda testes de motor sem dependência de rede; testes históricos da v5 foram verificados na base inicial desta entrega. Workflow usa test_expert.js, adaptável a atualizações de resultados.
- Para navegador: instale Node/Playwright, npx playwright install chromium e npm run test:browser (opcional CHROMIUM_PATH). Testes independentes de contas reais usam rotas simuladas.
- npm run test:rls (PGlite/PostgreSQL local) testa a política com a estrutura de autenticação simulada. Veja TESTES_V6.md.
- Sem Supabase real provisionado; sem teste físico em Android/iPhone; interface adaptada e testada com desktop/móvel em Chromium.
