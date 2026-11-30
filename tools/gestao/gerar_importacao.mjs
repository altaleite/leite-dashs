// Monta o arquivo de importação (Apps Script) a partir do backup do GPT.
// Uso: node tools/gestao/gerar_importacao.mjs <pasta do zip (com dados/ e modulos/)> <saida.gs>
// A SAÍDA TEM DADOS PESSOAIS: nunca colocar no GitHub. Rodar uma vez no Apps Script e apagar.
import { readFile, writeFile } from 'node:fs/promises';
import { carregar } from './extrair.mjs';

const [Z, OUT] = process.argv.slice(2);
const ler = async n => JSON.parse(await readFile(`${Z}/dados/${n}.json`, 'utf8'));
const pl = await carregar(Z + '/modulos/planejamento/worker/index.js', ['migrateRoster']);

// Regra do LEIA-ME: dados iniciais + registros salvos por cima, pelo ID (sem duplicar).
function sobrepor(iniciais, registros, prefixo) {
  const m = new Map(iniciais.map(x => [prefixo + x.id, x]));
  for (const r of registros) if (r.key.startsWith(prefixo)) m.set(r.key, r.value);
  return m;
}
const central = await ler('central'), plan = await ler('planejamento'), bal = await ler('balanco'), ev = await ler('eventos');

const dados = {
  central: [...sobrepor(central.initial || [], central.records, 'team/')],
  planejamento: [...sobrepor(plan.initial.events, plan.records, 'events/')],
  balanco: bal.records.filter(r => r.key.startsWith('responses/')).map(r => [r.key, r.value]),
  viagem: ev.records.filter(r => r.key.startsWith('records/')).map(r => [r.key, r.value]),
};
const salvo = plan.records.find(r => r.key === 'people');
dados.planejamento.push(['people', salvo && salvo.value.version === 2 ? salvo.value : { version: 2, rows: pl.migrateRoster(salvo ? salvo.value : null) }]);
const dms = plan.records.find(r => r.key === 'dms');
dados.planejamento.push(['dms', dms ? dms.value : plan.initial.dms]);
const outros = plan.records.filter(r => !r.key.startsWith('events/') && r.key !== 'people' && r.key !== 'dms');
if (outros.length) throw new Error('registros não previstos no planejamento: ' + outros.map(r => r.key));

const evs = dados.planejamento.filter(([k]) => k.startsWith('events/')).map(([, v]) => v);
const resumo = `Equipe ${dados.central.length} | Planejamento ${evs.length} (${evs.filter(e => !e.deletedAt).length} ativas, ${evs.filter(e => e.deletedAt).length} excluídas) | Balanço ${dados.balanco.length} | Viagem ${dados.viagem.length}`;
console.log(resumo);

const gs = `/**
 * IMPORTAÇÃO DO BACKUP DO GPT → Gestão do Leite. ARQUIVO SECRETO (nomes, e-mails, telefones, respostas).
 * Backup de ${[central, plan, bal, ev].map(x => x.exportedAt).sort()[0].slice(0, 10)}. Esperado: ${resumo}
 * Como usar (uma vez):
 *  1. No Apps Script dos Dashs Leite, + (Adicionar arquivo) > Script, nome "importar".
 *  2. Cole tudo, salve, escolha a função importarDadosGPT e clique em Executar.
 *  3. Confira os totais no Registro de execução.
 *  4. Apague este arquivo "importar" do Apps Script.
 * Pode rodar de novo com um backup mais novo: atualiza pelo ID, não duplica.
 */
function importarDadosGPT() { gestaoImportar_(DADOS_GPT_()); }
function DADOS_GPT_() { return ${JSON.stringify(dados)}; }
`;
await writeFile(OUT, gs);
console.log(OUT, gs.length, 'caracteres');
