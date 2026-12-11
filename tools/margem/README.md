# Margem de Produtos Leite

A integração usa o login do portal, uma lista explícita de gestores autorizados no servidor e o mesmo empacotamento AES-GCM dos outros painéis. A planilha oficial de preços é somente leitura. Uma planilha privada de gestão recebe a captura das alterações, os parâmetros, os planos de ação e suas revisões.

## Atualização das bases

Use o mesmo export do Power BI entregue ao Painel Executivo. As extrações fiscais são entradas complementares. Informe os arquivos em ordem de precedência, do mais abrangente ou confiável até os complementares. Mantenha o HTML original da V10, as planilhas, arquivos temporários, chaves e relatório confidencial fora do checkout público.

```bash
umask 077
python3 tools/margem/montar.py \
  --modelo /pasta-privada/v10-original.html \
  --bi /pasta-privada/export-comum.xlsx \
  --fiscal /pasta-privada/fiscal.xlsx /pasta-privada/complemento.xlsx \
  --saida /pasta-privada/htmls
```

Compare o faturamento e as quantidades por período com a conferência do Executivo, verifique a cobertura fiscal, a conciliação sem atribuição ambígua e as operações segregadas. A CLI informa os totais de regressão e o SHA-256 do HTML candidato. Depois da homologação, registre esse hash, o responsável e a data no arquivo privado `margem_aprovacao.json`, com os campos `sha256`, `responsavel` e `aprovado_em`. Inclua esse candidato na pasta privada de entrada do gerador mensal.

```bash
python3 tools/gerar.py /pasta-privada/htmls /checkout/leite-dashs /pasta-privada/chaves.json
```

O fluxo gera um único recorte criptografado. Confira a versão, as somas e os arquivos gerados antes de publicar. No lote de Margem, publique somente `data/margem/*.bin` e a atualização do manifesto público. Os outros painéis seguem o fluxo de publicação habitual. A atualização de preços ocorre na abertura e por acionador horário, independente da geração mensal.

## Ativação e restauração

- Salve o identificador do commit e a versão ativa da implantação web antes de publicar. Compare `Codigo.gs` e `Gestao.gs` com o editor de produção e aplique somente as alterações desta integração.
- Instale `Margem.gs` no projeto do portal. Verifique as permissões das planilhas, a proteção do histórico e os acessos existentes. Execute `margemV10InstalarHistorico` no projeto para inicializar a captura e criar o acionador.
- Use a implantação web existente e a mesma identidade de execução. A propriedade privada `DASH_KEYS_margem` deve receber a chave e o identificador correspondentes ao arquivo publicado. A propriedade `MARGEM_USUARIOS` contém os e-mails explicitamente autorizados, separados por vírgulas. A aba Acessos também deve conceder o painel ao perfil gerencial, por `todos` ou pelo identificador `margem`.
- Confirme a abertura com sessão autorizada e o bloqueio de sessão ausente, vencida e sem acesso. Confira os parâmetros e planos persistindo após nova sessão e as capturas de preço no histórico. Teste os painéis existentes no mesmo processo de atualização.
- Em rollback, volte a implantação web à versão anterior e restaure o arquivo cifrado e o manifesto pelo commit anterior. Suspenda o acionador de Margem se a versão restaurada for anterior à integração. Preserve o histórico privado.

Para validar as regras do Apps Script localmente, execute `node tools/margem/test_servidor.js`. O teste também aceita como argumento um JSON privado das quatro abas de preço com cabeçalhos e valores.
