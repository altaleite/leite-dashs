# RS PORTO ALEGRE · Dashs Leite Alta

O pacote contém cinco recortes cifrados e cinco arquivos cifrados da Ficha 360°. A lista `tools/regionais.txt` inclui Porto Alegre na atualização mensal. O manifesto em `manifesto_porto_alegre.json` traz a assinatura SHA-256 dos dez arquivos.

## Publicação do lote preparado

1. Copie os arquivos de `data/` e `tools/` para o repositório `altaleite/leite-dashs`, mantendo os caminhos. Se a lista `tools/regionais.txt` mudou desde a preparação, acrescente apenas `RS PORTO ALEGRE` à lista atual.
2. Publique os dez arquivos e a lista em um único merge no branch `main`. Os demais arquivos de `data/` continuam no repositório.
3. Depois que o GitHub Pages servir os dez arquivos, execute `concluirPortoAlegre` no arquivo `PublicacaoRegional.gs` do Apps Script de login. As chaves deste lote já estão preparadas nas propriedades do projeto. A função mede o SHA-256 de cada arquivo publicado antes de registrar as versões regionais.
4. Abra a plataforma com o acesso regional já cadastrado. Abra CRIA, Integra, Cashback, Colostro e AltaLYTE. Consulte a Ficha 360° de um cliente da carteira e confirme que um cliente de outra regional não aparece. Confira também o acesso habitual de gestor.

O aviso na planilha é removido apenas nas linhas cujo perfil é Regional e cuja carteira é RS PORTO ALEGRE. Os valores das células de acesso são preservados.

## Automação de novas regionais

`tools/publicar_regional.py` usa os geradores oficiais de dashboards e da Ficha 360° em uma pasta temporária privada. A rotina valida a criptografia de todos os resultados, cria um commit com os dez arquivos e a lista de regionais, aguarda o GitHub Pages e solicita o registro das versões ao Apps Script.

Para habilitar a publicação em um ambiente de manutenção, instale Python 3.9 ou posterior, `cryptography`, Node.js e Git. Use um checkout do repositório oficial com autenticação de escrita no GitHub. Configure a API executável do Apps Script para acesso exclusivo do proprietário e cole o conteúdo de `tools/PublicacaoRegional.gs` em um arquivo administrativo desse projeto. Crie a propriedade `PUBLICACAO_REGIONAL_OPERADOR` com o e-mail do proprietário. Mantenha o portal na implantação atual. A API executável e o cliente OAuth precisam compartilhar um projeto padrão do Google Cloud. Se o portal estiver vinculado a um projeto padrão gerenciado automaticamente, avalie a mudança de projeto em separado antes de alterar a implantação de produção.

Forneça pela entrada padrão um token OAuth de usuário do proprietário, emitido pelo projeto comum e com os escopos do Apps Script. Use uma pasta de destino nova e fora do checkout.

```bash
comando-que-emite-o-token-do-proprietario |
  python tools/publicar_regional.py "RS IJUI" \
    --repo /caminho/leite-dashs --destino /caminho/novo/lote-rs-ijui \
    --script-deployment ID_DA_IMPLANTACAO_EXECUTAVEL
```

O comando que emite o token depende do cliente OAuth autorizado no ambiente de manutenção. Para preparar uma regional com um registro privado já disponível, o mesmo script aceita `--chaves /caminho/privado/chaves.json` no lugar de `--script-deployment`. Nesse modo, o resultado inclui `chaves-regionais.json`. Preserve-o em armazenamento privado e publique apenas os arquivos cifrados e `tools/regionais.txt`.

Se a atualização mensal ainda usa um `chaves.json` local, acrescente ao registro privado as entradas regionais exatas do Apps Script antes de regenerar a base. O recorte mensal precisa manter a mesma chave e o mesmo ID de arquivo registrados na produção.

## Verificações realizadas

- Recortes criados pelo gerador oficial a partir das cinco bases publicadas.
- Desserialização da Ficha 360° e descriptografia autenticada dos dez arquivos locais.
- Fluxo de commit testado em repositório temporário.
- Fluxo de ativação simulado com validação do operador e dos checksums, preservação de outras carteiras e reexecução.
- A configuração da API executável e a validação com um perfil regional no portal dependem da publicação de produção.
