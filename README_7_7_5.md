# MegaSena Lab 7.7.5 — Cotas e pagamentos

## Operação

1. Entre na conta e escolha **Meus grupos** e o grupo autorizado.
2. Abra a aba **Cotas e pagamentos** (também acessível pelo botão na seção Bolões).
3. Selecione o bolão. A escolha é compartilhada com a aba Bolões.
4. O proprietário ou administrador com a permissão financeira visualiza o total de cotas, valor atribuído, confirmado, em conferência e saldo a receber. A lista inclui integrantes ativos sem cotas e pode ser filtrada por nome ou situação.
5. Clique **Atribuir** ou **Editar** ao lado do integrante, informe a quantidade e o valor TOTAL das cotas e salve. Dados existentes são carregados antes de editar. Os bloqueios do banco para cotas com pagamento continuam aplicáveis.
6. Anexe comprovantes de Pix já realizados e confira os registros na mesma aba. Comprovantes pendentes não reduzem o saldo até confirmação manual.
7. O integrante visualiza somente suas cotas, seu saldo e seus comprovantes; o envio depende da permissão de seu perfil. Sem cotas atribuídas, não há valor pendente registrado.

O saldo a receber do grupo é a soma dos saldos individuais não negativos. A consulta financeira não movimenta dinheiro. Cada bolão possui registros independentes. Acesso ao Portal da Transparência permanece conforme as regras anteriores.

## Instalação e publicação

Esta aba usa o esquema e as funções de cotas existentes, sem uma nova migração de dados. Para incluir as mudanças administrativas da versão 7.7.4, siga README_7_7_4.md: aplicar a migração 7.7.4 e atualizar a função Edge de e-mail. O frontend deve ser publicado após a compilação TypeScript e build.py. Preserve segredos e configurações já existentes.

## Validação

- Playwright: administrador e visualizador, cotas registradas, filtros, seleção de bolão sincronizada, acesso individual e tela móvel de 390 px.
- Banco PostgreSQL simulado (PGlite): verificações de RLS e recuperação administrativa herdadas da versão anterior.
- Testes locais de transporte de e-mail simulado e testes unitários do aplicativo.

Nenhum dado de produção foi modificado pelos testes. Não é um teste de envio real de e-mail ou de confirmação bancária.
