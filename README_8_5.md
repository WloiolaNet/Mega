# MegaSena Lab 8.5.0 — Evolução do laboratório estatístico

## Novidades
- **Laboratório de modelos → Comparar modelos:** validação progressiva em até 300 concursos-alvo; mínimo de 5 registros de treino, apenas dados anteriores a cada alvo. Quatro modelos marginais (uniforme, frequência suavizada, frequência recente e final do número do concurso), sem seleção de dezenas ou recomendação de aposta. Funciona com a Mega da Virada e com a base geral.
- Brier e log loss, diferenças relativas à referência uniforme, gráficos de erro, calibração agrupada por faixa de 5 pontos percentuais, detalhes por concurso e comparação entre as duas metades do período de teste. Exportação CSV comparativa e JSON com parâmetros e resultados; não contém dados financeiros nem informações de integrantes.
- **Auditar carteira:** informe manualmente jogos ou copie a carteira atual; total de combinações nominais, distintas, repetidas, jogos integralmente repetidos, frequência de uso das dezenas e histograma de interseção entre pares. Não altera nem publica carteiras. JSON local.
- O experimento avançado de regressão logística foi mantido, acrescentando gráfico Brier.
- **Monte Carlo:** acompanhamento cumulativo em até dez pontos, contagem de sorteios com sena observada versus esperada e taxa matemática exata da carteira, com IC de Wilson de 95%; relatório JSON complementar. A sequência dos sorteios e métricas existentes não mudaram.
- Nenhuma migração, acesso adicional, alteração de pagamentos, notificações ou permissões.

## Interpretação
- Em sorteio justo cada dezena tem chance marginal de 10%; a referência uniforme tem Brier de 0,09 e log loss de aproximadamente 0,325083. Menor erro num recorte não comprova poder preditivo. Pontos de calibração e metades são descritivos, não testes independentes de significância.
- Na base incorporada da Virada (17 edições) e nos 12 alvos após cinco registros de treino, os três modelos exploratórios não superaram a referência uniforme simultaneamente nos dois erros.
- Combinações repetidas não adicionam resultados simples distintos à cobertura. A auditoria não comprova apostas registradas. Zero sena em uma simulação não significa chance zero. O Monte Carlo usa sorteios fictícios, não é previsão, e não estima lucro.
- Dados, relatórios e cálculos ficam no navegador. O módulo respeita o menu existente e não introduz ACLs novas.

## Testes
npm run typecheck; npm run build; npm test; npm run test:browser:850; npm run test:browser:776; npm run test:browser:778; npm run test:browser:840; npm run test:rls:840.
O teste matemático cobre equivalência com o motor existente, estrita separação temporal, calibração, amostra mínima, duplicidade integral e parcial, checkpoints e eventos raros.
