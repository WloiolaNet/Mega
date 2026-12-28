# MegaSena Lab 7.3.1 — comprovantes e arquivos
- Nova ficha responsiva para comprovante bancário, com identificação do bolão e participante, valor e forma de pagamento PIX.
- Área de seleção por clique ou arrastar um único arquivo; indica nome, tamanho, troca e remoção do arquivo antes de enviar.
- Validação local de tipo, tamanho e assinatura pela rotina de validação existente; o botão de envio fica desabilitado até selecionar arquivo válido e preencher os campos obrigatórios.
- Mesma experiência de seleção em tentativa de envio pendente; outros campos de arquivo recebem estilo consistente.
- Arquivo selecionado fica no navegador até a confirmação explícita. Não é um serviço de pagamento, não valida crédito bancário.
- Nenhuma migração SQL. Preserva autenticação, permissões, registros e armazenamento privado existentes.
- Componente TypeScript compilado no JavaScript existente: `npm run build`.
