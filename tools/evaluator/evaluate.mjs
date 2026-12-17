#!/usr/bin/env node
// Agente avaliador independente da Catraca.
// Uso: node tools/evaluator/evaluate.mjs --feature F03 --repo /caminho/do/clone-limpo --out /caminho/do/relatorio.md [--model gpt-5.4-mini]
// Requer OPENAI_API_KEY no ambiente. Cada execução é um processo novo, com contexto vazio:
// o modelo recebe só o prompt abaixo e o contrato da feature, e trabalha no clone limpo por uma ferramenta de shell.
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, a) => (v.startsWith('--') ? acc.concat([[v.slice(2), a[i + 1]]]) : acc), []));
const feature = args.feature; const repo = args.repo; const out = args.out;
const model = args.model || 'gpt-5.4';
const maxTurns = Number(args.turns || 70);
if (!feature || !repo || !out) { console.error('uso: --feature F0X --repo <clone> --out <arquivo.md>'); process.exit(2); }
if (!process.env.OPENAI_API_KEY) { console.error('OPENAI_API_KEY ausente'); process.exit(2); }

const featDir = readdirSync(join(repo, 'features')).find((d) => d.startsWith(feature + '-'));
const contractPath = join('features', featDir, 'contract.md');
const contract = readFileSync(join(repo, contractPath), 'utf8');
const itemIds = [...new Set([...contract.matchAll(new RegExp('\\*\\*(' + feature + '-T\\d+)', 'g'))].map((m) => m[1]))];

const sh = (cmd, timeoutS) => new Promise((resolve) => {
  const started = Date.now();
  const p = spawn('bash', ['-c', cmd], { cwd: repo, env: { ...process.env, OPENAI_API_KEY: '', WEB: 'http://localhost:3300', API: 'http://localhost:3300', KEY: 'catraca-parceiro-2026' } });
  let outp = '';
  p.stdout.on('data', (d) => { outp += d; }); p.stderr.on('data', (d) => { outp += d; });
  const t = setTimeout(() => { outp += '\n[timeout após ' + timeoutS + ' s]'; p.kill('SIGKILL'); }, timeoutS * 1000);
  p.on('close', (code) => { clearTimeout(t); resolve({ code, out: outp, secs: (Date.now() - started) / 1000 }); });
});
const B = String.fromCharCode(96); // crase, para o markdown do relatório
const clip = (s, n) => (s.length <= n ? s : s.slice(0, n / 2) + '\n...[cortado ' + (s.length - n) + ' caracteres]...\n' + s.slice(-n / 2));

const system = [
  'Você é o avaliador independente da feature ' + feature + ' do projeto Catraca (venda de ingressos).',
  'Você não implementou nada e não tem acesso à conversa, às notas ou ao raciocínio de quem implementou. Seu insumo é o contrato abaixo e o repositório clonado no diretório de trabalho do shell.',
  'Avalie CADA item do contrato executando comandos reais com a ferramenta run_shell. Regras:',
  '1. Todo veredito precisa de evidência copiada da saída real de um comando que você executou nesta sessão (código HTTP, trecho de corpo, linha do banco, saída de teste). Nunca invente saída.',
  '2. Item que você não conseguiu verificar por completo é FAIL, com o motivo. Seja cético: o implementador tende a achar que está pronto.',
  '3. Não altere arquivos versionados do repositório. Use /tmp para arquivos temporários (cookies, scripts).',
  '4. Cumpra os pré-requisitos do contrato: se o produto não estiver respondendo em $WEB/health, rode ./scripts/up.sh. As variáveis WEB, API e KEY já estão exportadas no shell.',
  '5. Seja eficiente: agrupe verificações em scripts bash; cada chamada pode durar até 175 s (use timeout_seconds); para esperas longas use sleep dentro da chamada.',
  '6. Decida cada item comparando a saída observada com o resultado esperado escrito no contrato, parte por parte; registre na evidência o esperado e o observado.',
  '7. Ao terminar, chame submit_report uma única vez, com um veredito (PASS ou FAIL) para cada item: ' + itemIds.join(', ') + '.',
  '', '=== CONTRATO (' + contractPath + ') ===', contract,
].join('\n');

const tools = [
  { type: 'function', function: { name: 'run_shell', description: 'Executa um comando bash no clone do repositório e devolve código de saída e saída combinada (cortada em 7000 caracteres).', parameters: { type: 'object', properties: { command: { type: 'string' }, timeout_seconds: { type: 'integer', minimum: 5, maximum: 175 } }, required: ['command'] } } },
  { type: 'function', function: { name: 'submit_report', description: 'Entrega o relatório final.', parameters: { type: 'object', properties: { summary: { type: 'string' }, items: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, verdict: { type: 'string', enum: ['PASS', 'FAIL'] }, evidence: { type: 'string' } }, required: ['id', 'verdict', 'evidence'] } } }, required: ['summary', 'items'] } } },
];

const messages = [{ role: 'system', content: system }, { role: 'user', content: 'Comece a avaliação de ' + feature + '.' }];
const log = []; let report = null; let modelUsed = model;
for (let turn = 0; turn < maxTurns && !report; turn++) {
  let data;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.OPENAI_API_KEY }, body: JSON.stringify({ model, messages, tools }) });
    data = await res.json();
    if (res.ok) break;
    console.error('erro da API', res.status, JSON.stringify(data).slice(0, 300));
    await new Promise((r) => setTimeout(r, 5000 * (attempt + 1)));
  }
  if (!data.choices) throw new Error('API falhou: ' + JSON.stringify(data).slice(0, 500));
  modelUsed = data.model || model;
  const msg = data.choices[0].message;
  messages.push(msg);
  if (!msg.tool_calls || !msg.tool_calls.length) { messages.push({ role: 'user', content: 'Continue usando as ferramentas e termine com submit_report.' }); continue; }
  for (const call of msg.tool_calls) {
    let a = {}; try { a = JSON.parse(call.function.arguments || '{}'); } catch {}
    if (call.function.name === 'submit_report') { report = a; messages.push({ role: 'tool', tool_call_id: call.id, content: 'ok' }); continue; }
    const timeoutS = Math.min(Math.max(Number(a.timeout_seconds) || 120, 5), 175);
    process.stderr.write('[' + feature + '] $ ' + String(a.command).slice(0, 160).replace(/\n/g, ' ') + '\n');
    const r = await sh(String(a.command || 'true'), timeoutS);
    log.push({ command: String(a.command), code: r.code, secs: r.secs, out: r.out });
    messages.push({ role: 'tool', tool_call_id: call.id, content: 'exit=' + r.code + ' (' + r.secs.toFixed(1) + ' s)\n' + clip(r.out, 7000) });
  }
}

const commit = (await sh('git rev-parse HEAD', 10)).out.trim();
const ref = (await sh('git log -1 --format="%s"', 10)).out.trim();
const now = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
const byId = new Map((report?.items || []).map((i) => [i.id, i]));
const rows = itemIds.map((id) => byId.get(id) || { id, verdict: 'FAIL', evidence: 'Item não avaliado pelo agente.' });
const approved = report && rows.every((r) => r.verdict === 'PASS');
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
let md = '# Relatório de avaliação — ' + feature + ' (' + featDir + ')\n\n';
md += '- **Data:** ' + now + ' (America/Sao_Paulo, UTC-03:00)\n';
md += '- **Commit avaliado:** ' + commit + ' — "' + ref + '"\n';
md += '- **Ferramenta:** ' + B + 'tools/evaluator/evaluate.mjs' + B + ' (agente avaliador com ferramenta de shell, OpenAI Chat Completions API)\n';
md += '- **Modelo:** ' + modelUsed + '\n';
md += '- **Contrato:** ' + B + contractPath + B + ' no commit avaliado\n';
md += '- **Isolamento:** processo novo e contexto vazio; o modelo recebeu só o prompt do avaliador e o contrato, nada da sessão do implementador (Grok Bot). Trabalhou num clone limpo do GitHub criado só para esta avaliação (' + B + repo + B + '). O implementador apenas disparou o processo e commitou este arquivo sem editá-lo.\n';
md += '- **Veredito geral:** ' + (approved ? 'APROVADO' : 'REPROVADO') + '\n\n';
md += '## Veredito por item\n\n| Item | Veredito | Evidência |\n|---|---|---|\n';
for (const r of rows) md += '| ' + r.id + ' | ' + r.verdict + ' | ' + cell(r.evidence) + ' |\n';
md += '\n## Resumo do avaliador\n\n' + (report?.summary || '(o agente não entregou o relatório dentro do limite de turnos)') + '\n';
md += '\n## Registro de comandos (gerado pela ferramenta a partir das execuções reais, não pelo modelo)\n\n';
log.forEach((l, i) => { md += '### ' + (i + 1) + '. exit ' + l.code + ' em ' + l.secs.toFixed(1) + ' s\n\n' + '~~~bash\n' + clip(l.command, 3000) + '\n~~~\n\n~~~text\n' + clip(l.out, 2500) + '\n~~~\n\n'; });
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, md);
console.log(JSON.stringify({ feature, approved, commit, model: modelUsed, items: rows.map((r) => r.id + ':' + r.verdict), commands: log.length }));
