# MegaSena Lab 7.3.0 — interface de grupos

- Área de grupos com seleção compacta, formulários de criação e convite antigos recolhíveis.
- Cabeçalho de grupo com contagem de bolões e jogos disponíveis na lista carregada, além de indicação do perfil.
- Abas Bolões, Integrantes, Novo bolão e Auditoria. Cada aba administrativa aparece apenas quando autorizada.
- Integração entre a publicação de carteira salva e a aba Novo bolão. Criação bem-sucedida abre Integrantes.
- Ícones Lucide 0.456.0 incorporados localmente, sem dependência de CDN (licença em LUCIDE_LICENSE.txt).
- Menu lateral com conta fixa e navegação rolável, interface adaptada a telas menores.
- TypeScript para a apresentação das abas, teclado e ícones. As validações de autorização no JavaScript existente e as políticas RLS do banco continuam inalteradas.
- Nenhuma migração SQL adicional. Preserva as carteiras, grupos, perfis, comprovantes e registros existentes.

## Compilação
Instale as dependências de desenvolvimento com `npm install`, execute `npm run typecheck`, `npm run build` e `npm test`. O site continua sendo estático; o TypeScript é compilado em JavaScript e incorporado aos HTMLs pelo build.py. Os testes de navegador podem ser executados com Playwright e Chromium instalados.

Não é um serviço de apostas ou pagamentos. Registros e conferência histórica não confirmam uma aposta oficial.
