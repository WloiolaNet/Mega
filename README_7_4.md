# MegaSena Lab 7.4.0 — sistema visual unificado
A identidade visual aprovada em Meus grupos passa a definir os componentes dos demais módulos. Nenhuma mudança nas fórmulas, funções de negócio ou banco de dados.

- Cabeçalhos com ícone vetorial Lucide, fundo verde e indicadores reais quando disponíveis.
- Cards, títulos com ícones, indicadores KPI, tabelas, filtros, campos e estados vazios padronizados.
- Menu de atalhos dentro de módulos longos. Os botões levam à seção pertinente sem esconder painéis ou alterar permissões.
- Na base histórica, resultados ficam em destaque, com importação e atualização abaixo; Configurações organiza os cards lado a lado quando há espaço.
- Administração de acessos utiliza a mesma linguagem visual das abas de grupos.
- Layout adaptável ao tamanho da tela e suporte à navegação por teclado.
- Componentes em `design_system.ts` e tokens em `design_system.css`; ícones incorporados localmente, com licença em LUCIDE_LICENSE.txt. Compilar com `npm run build`.
- Mantém todos os controles existentes, autenticação, permissões, carteira e comprovantes. Sem migração SQL.
