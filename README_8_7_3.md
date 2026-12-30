# MegaSena Lab 8.7.3 — Mega da Virada

Em **Visão geral**, selecione **Mega da Virada** em **Base analisada**. No computador, os cartões ficam lado a lado quando há espaço. No celular, o próximo sorteio aparece primeiro.

- **Próximo sorteio** mostra a edição de 2026, o concurso 3100, o prêmio estimado pela CAIXA e a contagem até 1º de janeiro de 2027, às 11h de Brasília.
- **Último resultado** identifica a edição já sorteada, a data efetiva do sorteio e as seis dezenas. A edição de 2025 corresponde ao concurso 2955, realizado em 1º de janeiro de 2026.

A contagem usa o relógio do aparelho e o horário de Brasília. Quando o prazo termina, o cartão passa a mostrar **Aguardando resultado oficial**. A contagem não busca resultados nem dispara alertas.

## Registro do resultado

Após a divulgação, o administrador pode consultar o concurso 3100 em **Resultados oficiais**. O formulário identifica a edição de 2026 mesmo com a data em janeiro de 2027. Confira os dados antes de publicar.

Quando o aplicativo carrega o resultado da edição pela base central, pela importação do histórico especial ou pelo histórico geral do concurso 3100, o cartão de contagem sai da tela. A base central tem prioridade na exibição de um resultado da mesma edição. Se houver uma diferença entre a edição exibida e o histórico especial, o cartão informa até que ano vão as estatísticas. Para incluir a nova edição nas frequências, atualize o histórico da Virada.

A opção **Todos os concursos** mantém o resultado da base geral. As estatísticas respeitam a base e o período selecionados.

## Referências e manutenção

A estimativa de mais de R$ 1 bilhão é a divulgada pela [CAIXA para a edição de 2026](https://caixanoticias.caixa.gov.br/Paginas/Not%C3%ADcias/2026/11-NOVEMBRO/Premio-da-Mega-da-Virada-2026-deve-ultrapassar-R-1-bilhao.aspx). O [cronograma oficial](https://www.caixa.gov.br/Downloads/caixa-loterias/Cronograma_12_Dezembro_2026.pdf) confirma o horário. A agenda e a estimativa ficam em `viradaSchedule`, no arquivo `view.js`. Esses dados são fixos e devem ser revisados se houver mudança na programação ou anúncio de outra edição.

A versão não exige migração de banco. Execute `npm run build` e `npm run test:browser:873` com as bases locais e o Chromium do Playwright disponíveis. O teste usa relógio simulado e resultados fictícios, sem gravar dados na nuvem.
