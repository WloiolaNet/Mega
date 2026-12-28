# MegaSena Lab 7.2.0 — Interface modernizada

- Login responsivo com composição em duas colunas para desktop e formulário compacto para telefone.
- Menu lateral categorizado com pesquisa insensível a acentos, menu expansível no celular e navegação pelo teclado.
- Novo sistema de design CSS para ações, cartões, campos, resultados, tabelas e permissões.
- Nova camada de navegação em TypeScript com verificação estrita de tipos; JavaScript compilado é incorporado ao HTML, portanto não exige framework, servidor Node.js ou download de bibliotecas em produção.
- A pesquisa respeita os módulos já autorizados. Ela não altera permissões nem substitui as validações do Supabase.
- Nenhuma alteração de schema, lógica combinatória, login, pagamentos ou dados existentes. Mantém a migração 7.1.0 (migration_7_1.sql).

## Build

Com Node.js, npm e Python instalados, execute:

```sh
npm install
npm run typecheck
npm run build
npm test
npm run test:browser:71
```

O resultado é o index.html e MegaSena_Lab.html; estão incluídos no repositório para publicação estática no GitHub Pages. O npm run build transpila modern_shell.ts antes da composição dos HTMLs.

Os testes do navegador utilizam dados e contas sintéticos, sem gravar registros de produção.
