# MegaSena Lab 7.0.5 — Login inicial

- A publicação GitHub Pages abre diretamente na tela de autenticação; módulos ficam ocultos e sem interação até autenticação.
- Entrada com e-mail e senha, tecla Enter, mostrar/ocultar senha, cadastro e recuperação no mesmo local.
- Após login, a aplicação abre Meus grupos e mantém as regras de grupo e acesso existentes.
- A barra lateral identifica o e-mail devolvido pela autenticação e permite sair em qualquer perfil, no computador e no celular.
- Ao sair ou receber HTTP 401 de uma solicitação autenticada, a interface bloqueia o painel e limpa a identificação e dados do grupo em memória. Logout remoto limitado à sessão atual.
- O arquivo portátil ainda permite uso local explícito; o site oficial exige login. A sessão continua somente na memória da aba (reabrir/recarregar requer novo login). Registros locais já existentes continuam no próprio navegador; não são isolados por conta, ao contrário dos registros e comprovantes em nuvem.
- Não há nova migração do banco. Mantém as regras RLS e o esquema 7.0.4 existentes.

## Testes
`npm test`, `npm run test:browser:705`, `npm run test:browser:704` e `node test_v701_auth.cjs` (API simulada, sem credenciais reais). Execute `python build.py` antes dos testes.
