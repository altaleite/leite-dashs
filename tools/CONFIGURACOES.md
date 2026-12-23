# Configurações dos servidores (Apps Script)

Cada servidor guarda ids de planilha e chaves em **Configurações do projeto (engrenagem) → Propriedades do script**.
Aqui vão só os nomes e para que servem. Os valores nunca vão ao GitHub (a cópia fica em
`_segredo_nao_publicar/` nos arquivos privados do projeto).

Desde 22/12/2026, depois que faltou `BASE_ALTA_FONTE` no Hub e a aba Novos clientes do Integra parou sem aviso:

- cada servidor tem a sua lista no código (`CONFIG_LOGIN_` no `tools/Codigo.gs`, `CONFIG_HUB_` no Hub) e responde
  só os nomes do que falta (`?action=saude` no login; o endereço puro no Hub);
- o Hub mostra uma faixa amarela quando falta alguma;
- a atualização mensal (`tools/atualizar.sh`, passo 3) roda `tools/conferir_servidores.py` e não publica se
  faltar uma propriedade obrigatória, se o login não souber abrir alguma versão do chaves.json, ou se o Hub
  estiver lendo outra base de vendas que não a publicada.

Mexeu em uma propriedade no código, atualize a lista do código e esta página.

## Login dos Dashs (projeto 1UbLgRlm…, URL em `auth.js`)

| Propriedade | Obrigatória | Para que serve |
|---|---|---|
| `DASH_KEYS_<dash>` | sim, uma por dash | Chaves de cada versão publicada (`{escopo: {k, f}}`); vem do trecho DASH_KEYS do `gerar.py` ou do `chaves_rotacao_*.gs` |
| `GESTAO_PLANILHA_ID` | sim | Planilha de dados da Gestão do Leite (Equipe Leite, Balanço, ações técnicas, acessos) |
| `MARGEM_ATIVA` | sim (`SIM`) | Liga a Margem de Produtos Leite; sem ela ninguém recebe a chave da Margem |
| `SEGREDO` | não (criada sozinha) | Assinatura das sessões; trocar derruba todas |
| `AVALIACAO_PLANILHA_ID` | não (criada sozinha) | Planilha de leitura das avaliações dos encontros |
| `RESUMO_KEY` | só quando ligar o resumo semanal | Chave do `data/metas/resumo.bin` (é a `metas_resumo` do chaves.json) |
| `PUBLICACAO_REGIONAL_OPERADOR` | só se ativar a automação de regionais | Quem pode publicar regional pela automação |
| `TROCA_LOTE`, `TROCA_ANTES_<dash>` | não (controle interno) | Última troca de chaves e as chaves de antes dela, para o `desfazer` (tools/TrocaChaves.gs) |
| `MARGEM_PRECOS_VERIFICADO_EM`, `PUBLICACAO_REGIONAL_<lote>` | não (controle interno) | Marcações que o próprio servidor grava |

## Hub (repo cadastro-alta-cria)

Lista completa em `hub/CONFIGURACOES.md` daquele repositório. Obrigatórias: `SHEET_ID`, `FOLDER_ID`,
`BASE_ALTA_FONTE` (`{"url": ".../data/hub/<id>.bin", "k": <chave de hub.clientes no chaves.json>}`),
`GESTAO_PLANILHA_ID`, `ACESSOS_PLANILHA_ID`.

## Alta Prime (projeto 1dwLBxZy…)

| Propriedade | Obrigatória | Para que serve |
|---|---|---|
| `PRIME_SHEET_ID` | sim | Base privada do Alta Prime |
| `PRIME_SECRET`, `PRIME_URL` | não (criadas sozinhas) | Assinatura das sessões e endereço do site |
| `PRIME_ADMINS`, `PRIME_LISTA_ULTIMA`, `envio:*` | não (controle interno) | Administradores vindos da planilha de Acessos, última lista enviada, avisos já mandados |

As propriedades do Alta Prime ainda não entram na conferência automática; o código, sim (`tools/CONFERENCIA_CODIGO.md`).

## Formulário de cadastro (implantação AKfycbyxo…)

Não usa propriedades: a planilha Cadastros está escrita no próprio `Code.gs` (repo cadastro-alta-cria, `formulario/`).
