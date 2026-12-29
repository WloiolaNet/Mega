# MegaSena Lab 8.5.1 — Correções de homologação

- A versão do aplicativo vem de `package.json`: título, login, navegação, diagnóstico, relatórios JSON, manifesto e cache do service worker são atualizados pelo build.
- O painel de segurança distingue pendências de **declarações** de backup dos controles estruturais. Informa as quatro categorias com o estado individual e a data da última verificação, quando houver.
- Nenhuma declaração é registrada automaticamente. O aplicativo não faz backup ou restauração real, nem comprova a existência de cópias externas.
- Sem migração Supabase. Não altera permissões, grupos, carteiras, cotas, pagamentos ou comprovantes.
- Suite de homologação: `npm run typecheck`, `npm run build`, `npm test`, `npm run test:rls:840`, `npm run test:browser:840`, `npm run test:browser:850`, `npm run test:browser:778`. Testes de banco e interface usam dados fictícios; a instalação e a recuperação reais requerem homologação independente.
