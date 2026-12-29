# MegaSena Lab 7.7.6 — interpretação Monte Carlo

- Cards por método com quantidade de jogos de exatamente 4, 5 e 6 acertos, quantidade e taxa de sorteios com pelo menos um jogo de 4+ acertos e total de conferências.
- Exemplo explicativo baseado na execução atual. Jogos de mais de seis dezenas podem representar diversas combinações simples; contagem de jogos não é contagem de prêmios.
- Observado × esperado matemático e diferença por faixa de acertos; distribuição do melhor resultado por sorteio com percentuais. Valor esperado não é meta ou promessa.
- Comparação pareada por sorteio contra a carteira aleatória: teste binomial exato bicaudal de McNemar (somente discordâncias), com ajuste de Holm para três comparações. Diferenças referem-se às carteiras geradas nesta execução, não à superioridade dos métodos. Não se trata cada jogo como independente.
- CSV mantém as colunas anteriores e acrescenta discordâncias, diferença de taxa, p bruto e p ajustado (taxas no CSV em proporção de 0 a 1). Valores p extremamente pequenos podem sofrer subfluxo numérico e são exibidos como inferiores a 0,0001.
- A simulação continua utilizando os mesmos sorteios uniformes para as quatro carteiras fixas. Números, geração e sementes anteriores permanecem reproduzíveis; Supabase, autenticação, cotas, pagamentos e permissões não foram modificados.

Teste de regressão: 1.000 sorteios, 10 jogos de 10 dezenas por método, semente 2026, Mega da Virada (todo o histórico). Taxas de sorteios com 4+ acertos: 5%, 5%, 5,3%, 4,5%, na ordem aleatório/frequentes/menos frequentes/equilibrado. Todas as comparações têm p ajustado = 1. Nenhuma diferença foi detectada pelo teste nesta execução.
