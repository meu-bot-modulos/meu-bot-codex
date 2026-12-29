#!/usr/bin/env node
// Um Codex de mentira: os mesmos comandos e eventos do 0.180.0. O que faz depende da última linha do pedido.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawn } from 'node:child_process';
const H = process.env.HOME, a = process.argv.slice(2), arq = f => path.join(H, f), diz = o => console.log(JSON.stringify(o)), espera = ms => new Promise(ok => setTimeout(ok, ms));
if (a[0] === '--version') console.log('codex-cli 0.180.0');
else if (a[0] === 'login' && a[1] === 'status') { if (fs.existsSync(arq('logado'))) console.error('Logged in using ChatGPT'); else { console.error('Not logged in'); process.exit(1); } }
else if (a[0] === 'login') {
  console.log('Abra:\n   \x1b[94mhttps://auth.openai.com/codex/device\x1b[0m\n\nCódigo (expires in 15 minutes)\n   \x1b[94mABCD-12345\x1b[0m\n');
  const t = setInterval(() => { if (fs.existsSync(arq('autorizou'))) { fs.rmSync(arq('autorizou')); fs.writeFileSync(arq('logado'), ''); clearInterval(t); } else if (fs.existsSync(arq('negou'))) { fs.rmSync(arq('negou')); process.exit(1); } }, 50);
} else if (a[0] === 'debug') console.log(JSON.stringify({ models: Array.from({ length: 10 }, (_, i) => ({ slug: `gpt-9.${i}-sol`, display_name: `GPT-9.${i} Sol`, visibility: i === 9 ? 'hide' : 'list', supported_in_api: i !== 1, priority: i })) }));
else if (a[0] === 'exec') {
  const pedido = fs.readFileSync(0, 'utf8'), r = a.indexOf('resume'), id = r > 0 ? a[r + 1] : crypto.randomUUID(), sessao = arq(`sessao-${id}`), p = pedido.trim().split('\n').at(-1);
  fs.appendFileSync(arq('chamadas.jsonl'), `${JSON.stringify({ args: a, pedido, cwd: process.cwd(), comChave: !!process.env.CODEX_API_KEY, outraChave: !!process.env.OPENAI_API_KEY })}\n`);
  if (r > 0 && !fs.existsSync(sessao)) { console.error(`Error: no rollout found for thread id ${id}`); process.exit(1); }
  fs.writeFileSync(sessao, ''); diz({ type: 'thread.started', thread_id: id }); diz({ type: 'turn.started' });
  if (p === 'falha') { diz({ type: 'error', message: 'Reconnecting... 1/5' }); diz({ type: 'turn.failed', error: { message: 'usage limit reached' } }); process.exit(1); }
  if (p === 'deslogado') { diz({ type: 'turn.failed', error: { message: 'unexpected status 401 Unauthorized' } }); process.exit(1); }
  if (p === 'mexe e falha') { diz({ type: 'item.started', item: { id: 'i0', type: 'command_execution' } }); diz({ type: 'turn.failed', error: { message: 'caiu' } }); process.exit(1); }
  if (p === 'demora') { const f = spawn('sleep', ['60'], { stdio: 'ignore' }); fs.writeFileSync(arq('pids'), `${process.pid} ${f.pid}`); await espera(60_000); }
  if (p === 'devagar') await espera(700);
  diz({ type: 'item.completed', item: { id: 'i1', type: 'error', message: 'só um aviso' } });
  diz({ type: 'item.completed', item: { id: 'i2', type: 'agent_message', text: 'Vou ver.' } }); diz({ type: 'item.completed', item: { id: 'i3', type: 'agent_message', text: `Resposta: ${p}` } });
  diz({ type: 'turn.completed', usage: {} });
}
