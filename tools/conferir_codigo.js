#!/usr/bin/env node
/* Confere se o código que está rodando em cada servidor (Apps Script) é o mesmo do GitHub. 23/12/2026.
 *
 * Uso: node tools/conferir_codigo.js [pasta do cadastro-alta-cria] [--agendado]
 *   Sem a pasta, usa ../cadastro-alta-cria. Os dois repositórios têm de estar na main.
 * Cada servidor responde ?conferencia=1 com um hash por função e variável (Conferencia.gs, igual em todos). Aqui os
 * mesmos .gs do repositório passam pela mesma Conferencia.gs, e as duas listas têm de bater.
 * Sai 1 se algo difere ou se um servidor não responde. Roda todo dia em .github/workflows/conferir-servidores.yml.
 * O que cobre e o que não cobre: tools/CONFERENCIA_CODIGO.md. */
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), crypto = require('node:crypto');

const DASHS = path.join(__dirname, '..'), args = process.argv.slice(2), AGENDADO = args.includes('--agendado');
const HUBREPO = path.resolve(args.find(a => !a.startsWith('--')) || path.join(DASHS, '../cadastro-alta-cria'));
const T = n => path.join(DASHS, 'tools', n + '.gs'), H = n => path.join(HUBREPO, 'hub/apps-script', n + '.gs');
const url = (arq, re) => { const m = fs.readFileSync(arq, 'utf8').match(re); if (!m) throw new Error('Não achei o endereço do servidor em ' + arq); return m[0]; };
const EXEC = /https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec/;
const editor = id => `https://script.google.com/home/projects/${id}/edit`;

const SERVIDORES = [
  { nome: 'Login dos Dashs e Gestão', url: () => url(path.join(DASHS, 'auth.js'), EXEC), editor: editor('1UbLgRlmrlOQotg0YWdw007Z-4rxhG4yr5aMoAzwcq253djX-POxqOHkn'),
    arquivos: ['Codigo', 'Carteiras', 'Ajustes', 'EmailAlta', 'Prime', 'ResumoSemanal', 'TrocaChaves', 'HubTecnicos', 'gestao/Gestao', 'gestao/Avaliacao', 'gestao/Acessos', 'gestao/Tecnicas', 'margem/Margem', 'Conferencia'].map(T),
    // Está no GitHub e fica fora do servidor de propósito. (PublicacaoRegional.gs também: a automação de regionais não foi ligada.)
    foraDeProposito: ['margemV10InstalarHistorico'] },
  { nome: 'Hub', url: () => url(path.join(HUBREPO, 'hub/config.js'), EXEC), editor: editor('1JaD-vrybIWmXcWiUCow38c6N6Zzz5LPkRL_dXfk7Y49O-XbZVg2o4nLd'),
    arquivos: ['Code', 'Agenda', 'Backup', 'EmailCria', 'LembretesColeta', 'NovoCliente', 'Relatorios', 'Conferencia'].map(H) },
  { nome: 'Envio dos lembretes (altacriabr)', viaHub: true, editor: 'https://script.google.com/u/1/home/projects/1oY7uQN_LOxZzkKH300uGpSfrveXC7VyhMyLjqomApTnWvCLHRSOtzoEg/edit',
    arquivos: ['LembretesEnvio', 'EmailCria', 'Conferencia'].map(H) },
  { nome: 'Formulário de cadastro', url: () => url(path.join(HUBREPO, 'index.html'), EXEC), editor: editor('1dhOJGHRIew07BViZYN58YZ_ftO4nug21VNg_3UhMS9WUFLqMSDAfkeq2'),
    arquivos: [path.join(HUBREPO, 'formulario/apps-script/Code.gs'), H('EmailCria'), H('Conferencia')] },
  { nome: 'Alta Prime', url: () => url(path.join(DASHS, 'alta-prime/index.html'), EXEC), editor: editor('1dwLBxZydzWVUgjMbAzuu26TBE0dv0ogyN4gMtEcbXugO8h19qujTVh6h'),
    arquivos: ['alta-prime/Code', 'alta-prime/Notificacoes', 'EmailAlta', 'Conferencia'].map(T) }
];

// O mesmo retrato que o servidor faz, feito com os arquivos do repositório.
function doRepositorio(arquivos) {
  const c = vm.createContext({ Utilities: { DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' }, computeDigest: (a, s) => [...crypto.createHash(a).update(s, 'utf8').digest()] } });
  const antes = new Set(Object.keys(c));
  for (const f of arquivos) vm.runInContext(fs.readFileSync(f, 'utf8'), c, { filename: f });
  const r = JSON.parse(vm.runInContext('JSON.stringify(conferencia_())', c));
  for (const k of antes) delete r[k];
  return r;
}
function comparar(repo, srv) {
  const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  return { mudou: Object.keys(repo).filter(k => tem(srv, k) && srv[k] !== repo[k]), falta: Object.keys(repo).filter(k => !tem(srv, k)), sobra: Object.keys(srv).filter(k => !tem(repo, k)) };
}
async function pegar(u) {
  let erro;
  for (const espera of [0, 5, 20, 60]) {   // o Apps Script às vezes demora ou responde erro passageiro
    if (espera) await new Promise(r => setTimeout(r, espera * 1000));
    try {
      const r = await fetch(u + '?conferencia=1', { signal: AbortSignal.timeout(60000) }), t = await r.text();
      let j = null; try { j = JSON.parse(t); } catch {}
      if (j && j.codigo) return j;
      erro = r.ok ? 'respondeu, mas sem a conferência (falta o Conferencia.gs ou a versão publicada é antiga)' : 'respondeu erro ' + r.status;
      if (j && j.ok) break;
    } catch (e) { erro = 'não respondeu (' + (e.cause?.code || e.name) + ')'; }
  }
  throw new Error(erro);
}

async function main() {
  const respostas = new Map(SERVIDORES.filter(s => s.url).map(s => [s, pegar(s.url()).then(r => ({ r }), e => ({ e }))]));   // todos ao mesmo tempo
  const linhas = ['# Servidores x GitHub', '']; let ruim = 0, hub = null;
  const diz = (s, icone, texto, itens = []) => { linhas.push(`- ${icone} **[${s.nome}](${s.editor})**: ${texto}`); itens.forEach(i => linhas.push('  - ' + i)); if (icone === '❌') ruim++; };
  for (const s of SERVIDORES) {
    try {
      const repo = doRepositorio(s.arquivos); let srv;
      if (s.viaHub) {
        if (!hub) throw new Error('não deu para conferir, porque o Hub não respondeu');
        const e = hub.envio || {}; if (e.erro) throw new Error(e.erro);
        const parado = (Date.now() - new Date(e.quando + '-03:00')) / 36e5;   // roda a cada 10 minutos
        if (!(parado < 3)) throw new Error('o envio está parado: última rodada em ' + (e.quando || 'data desconhecida'));
        if (!e.codigo) throw new Error('ainda não anotou o código na fila (falta o Conferencia.gs ou o LembretesEnvio.gs novo)');
        srv = e.codigo;
      } else { const { r, e } = await respostas.get(s); if (e) throw e; if (s.nome === 'Hub') hub = r; srv = r.codigo; }
      const d = comparar(repo, srv); d.falta = d.falta.filter(k => !(s.foraDeProposito || []).includes(k));
      const n = d.mudou.length + d.falta.length, itens = [];
      if (d.mudou.length) itens.push('diferente do GitHub: ' + d.mudou.join(', '));
      if (d.falta.length) itens.push('está no GitHub e não no servidor: ' + d.falta.join(', '));
      if (d.sobra.length) itens.push('só no servidor (aviso, não reprova): ' + d.sobra.join(', '));
      // Gatilhos rodam o código salvo; as telas, o publicado. Só vale na rodada do dia: logo depois de publicar, o resumo do salvo ainda é o antigo.
      const salvo = s.nome === 'Hub' && hub.salvo, esqueceu = salvo && salvo.resumo !== hub.resumo;
      if (esqueceu) itens.push(`o código salvo no editor (${salvo.quando}) não é o publicado: falta publicar uma versão nova, ou foi publicado há menos de 1 hora`);
      diz(s, n || (esqueceu && AGENDADO) ? '❌' : '✅', n ? `${n} diferença(s)` : `igual (${Object.keys(repo).length} itens)`, itens);
    } catch (e) { diz(s, '❌', e.message); }
  }
  linhas.push('', ruim ? `**${ruim} de ${SERVIDORES.length} com problema.** Se o GitHub está certo, cole o arquivo no editor (link acima) e publique uma versão nova na implantação que já existe. Se o servidor está certo, leve a mudança para o GitHub.` : `**Os ${SERVIDORES.length} servidores estão iguais ao GitHub.**`);
  const texto = linhas.join('\n'); console.log(texto);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, texto + '\n');
  process.exitCode = ruim ? 1 : 0;
}
if (require.main === module) main();
module.exports = { SERVIDORES, doRepositorio, comparar };
