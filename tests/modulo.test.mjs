import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { novidades, montarPrompt } from '../codex/ponte.mjs';
const R = fileURLToPath(new URL('..', import.meta.url)), l = f => fs.readFileSync(path.join(R, f), 'utf8'), P = 18891, CHAVE = 'sk-proj-SEGREDO0000001234';
const u = c => ({ role: 'user', content: c }), as = c => ({ role: 'assistant', content: c });

test('id, porta, produto e versão batem entre os arquivos', () => {
  const j = JSON.parse(l('modulos.json')), m = j.modulos[0], ag = l('codex/agente.mjs');
  assert.match(l('codex/config.sh'), new RegExp(`^ID=${m.id}$`, 'm')); assert.ok(l('codex/config.sh').includes(`:-${m.pagina.porta}}`));
  assert.ok(ag.includes(`id: '${m.id}'`) && ag.includes(`produto: '${j.produto}'`)); assert.equal(JSON.parse(l('package.json')).version, m.versao);
});
test('a ponte manda só o que a sessão ainda não viu', async () => {
  const { createHash } = await import('node:crypto'), h = t => createHash('sha256').update(t).digest('hex').slice(0, 24), s = { ultima: h('b'), anterior: h('a'), respondida: true };
  assert.deepEqual(novidades([u('a'), as('1'), u('b'), as('2'), u('c')], s), [u('c')]);
  assert.deepEqual(novidades([u('a'), as('1'), u('b'), as('2'), u('x'), as('do Claude'), u('c')], s), [u('x'), as('do Claude'), u('c')], 'o que outro agente respondeu no meio vai junto');
  assert.deepEqual(novidades([u('a'), as('1'), u('b'), as('do Claude'), u('c')], { ...s, respondida: false }), [as('do Claude'), u('c')]);
  for (const ms of [[u('a'), as('1'), u('b')], [u('a'), as('1'), u('editada'), as('2'), u('c')], [u('z'), as('1'), u('b'), as('2'), u('c')]]) assert.equal(novidades(ms, s), null);
  assert.equal(montarPrompt([u('oi')], '', false), 'oi'); assert.match(montarPrompt([u('oi'), as('olá'), u('e agora?')], 'fale pt', false), /Instruções do aplicativo:\nfale pt[\s\S]*Pessoa: oi\n\nAssistente: olá[\s\S]*Mensagem de agora:\n\ne agora\?$/);
});
test('instala, entra, conversa, cancela e desliga', async t => {
  const h = fs.mkdtempSync(path.join(os.tmpdir(), "co dex-")), dir = path.join(h, '.local/share/meu-bot/modulos/codex'), env = path.join(h, '.config/meu-bot/modulos/codex.env'), bin = path.join(h, '.local/bin');
  const por = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s, { mode: 0o755 }); }; por(path.join(dir, 'pagina.token'), 'tok');
  // O npm de mentira "instala" a CLI falsa, do jeito que o de verdade faria.
  por(path.join(bin, 'npm'), `#!/bin/sh\necho "$@" >"${h}/npm.txt"\nsleep 0.3\nprintf '#!/bin/sh\\nexec "${process.execPath}" "${path.join(R, 'tests/cli-falsa.mjs')}" "$@"\\n' >"${bin}/codex"\nchmod +x "${bin}/codex"\n`);
  for (const f of ['node']) fs.symlinkSync(process.execPath, path.join(bin, f));
  let resposta = 200; const oa = http.createServer((q, r) => { assert.equal(q.url, '/v1/models'); r.statusCode = q.headers.authorization === `Bearer ${CHAVE}` ? resposta : 401; r.end('{}'); }).listen(0, '127.0.0.1'); await new Promise(ok => oa.once('listening', ok));
  const amb = { ...process.env, HOME: h, PATH: `${bin}:/usr/bin:/bin`, MODULO_DIR: dir, MODULO_PAGINA_TOKEN: path.join(dir, 'pagina.token'), PORTA_DE_TESTE: String(P), PING_DE_TESTE: '100', OPENAI_DE_TESTE: `http://127.0.0.1:${oa.address().port}`, OPENAI_API_KEY: 'sk-de-fora' }; delete amb.MODULO_ENV; delete amb.CODEX_HOME;
  const sh = f => new Promise(ok => { const c = spawn('sh', [path.join(R, 'codex', f)], { env: amb }); let s = ''; for (const o of [c.stdout, c.stderr]) o.on('data', d => { s += d; }); c.on('exit', codigo => ok({ codigo, s })); });
  t.after(async () => { await sh('desinstalar.sh'); oa.closeAllConnections(); oa.close(); fs.rmSync(h, { recursive: true, force: true }); });
  const G = path.join(h, '.local/share/meu-bot/claude-global.json'); por(G, '{}'); const n = await sh('instalar.sh'); assert.equal(n.codigo, 2); assert.match(n.s, /administrador/); fs.rmSync(G);
  const i = await sh('instalar.sh'); assert.equal(i.codigo, 0, i.s); assert.ok(fs.existsSync(path.join(dir, 'ligado')));
  const U = `http://127.0.0.1:${P}`, cookie = 'modulo=tok', respostas = [], json = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const pede = async (rota, corpo, c = {}) => { const r = await fetch(`${U}/api/${rota}`, corpo ? { method: 'POST', headers: { cookie, origin: U, 'content-type': 'application/json', ...c }, body: JSON.stringify(corpo) } : { headers: { cookie } }), x = await r.text(); respostas.push(x); return { status: r.status, ...JSON.parse(x) }; };
  const ate = async (f, oque) => { for (let k = 0; k < 80; k++) { const x = await pede('estado'); if (f(x)) return x; await new Promise(ok => setTimeout(ok, 100)); } assert.fail(oque); };
  assert.equal((await fetch(`${U}/api/estado`)).status, 403); assert.equal((await pede('instalar', {}, { origin: 'http://mau.com' })).status, 403); assert.equal((await pede('constructor', {})).status, 404);

  // Instalar e entrar com a conta. (Se a máquina já tem um codex em /opt/homebrew, o PATH do instalar.sh o acharia: o daqui vem antes.)
  let e = await pede('estado'); if (e.falta) { assert.deepEqual([e.conectado, e.modelos, json('provedores.json')], [false, [], []]); assert.match((await sh('testar.sh')).s, /teste=erro O Codex ainda não está/); }
  await pede('instalar', {}); e = await ate(x => !x.instalacao.rodando && !x.falta, 'não instalou'); assert.match(fs.readFileSync(path.join(h, 'npm.txt'), 'utf8'), /--ignore-scripts.*--prefix .*\.local @openai\/codex/);
  assert.deepEqual([e.situacao, json('provedores.json')], ['Nenhuma conta conectada', []]);
  assert.equal((await pede('entrar', {})).status, 200); assert.deepEqual((await pede('estado')).login, { url: 'https://auth.openai.com/codex/device', codigo: 'ABCD-12345' });
  fs.writeFileSync(path.join(h, 'negou'), ''); assert.match((await ate(x => !x.login?.url, 'login preso')).login.erro, /não terminou/);
  await pede('entrar', {}); await pede('cancelar', {}); assert.equal((await pede('estado')).login, null);
  await pede('entrar', {}); fs.writeFileSync(path.join(h, 'autorizou'), '');
  e = await ate(x => x.conectado, 'não conectou'); assert.equal(e.situacao, 'Conectado com a sua conta'); assert.equal(e.modelos.length, 9, 'o escondido fica de fora'); assert.deepEqual(e.modelos.filter(m => m.marcado).map(m => m.id), ['gpt-9.0-sol', 'gpt-9.1-sol', 'gpt-9.2-sol']);
  const [p] = json('provedores.json'); assert.deepEqual([p.name, p.model, p.rotulo, p.type, p.reserva, p.key_env, p.base_url], ['codex-gpt-9-0-sol', 'gpt-9.0-sol', 'GPT-9.0 Sol', 'openai', false, 'MOTOR_KEY', `${U}/v1`]); assert.deepEqual(json('turno.json'), { produto: 'meu-bot-codex', perfis: [] });
  assert.equal((await pede('modelos', { modelos: ['inventado'] })).status, 400); assert.equal((await pede('modelos', { modelos: e.modelos.map(m => m.id) })).status, 400);
  await pede('modelos', { modelos: ['gpt-9.4-sol', 'gpt-9.0-sol'] }); await pede('estado'); assert.deepEqual(json('provedores.json').map(x => x.model), ['gpt-9.0-sol', 'gpt-9.4-sol']);

  // O chat, como o backend fala com ele.
  const motor = () => /^MOTOR_KEY=(.+)$/m.exec(fs.readFileSync(env, 'utf8'))[1], sis = { role: 'system', content: 'Você responde dentro do meu-bot como o modelo gpt-9.0-sol, da 127.0.0.1:1. Se perguntarem qual modelo ou IA você é, diga exatamente isso.\n\nFale pt.' };
  const chat = async (messages, { conv = 'c1', chave = motor(), model = 'gpt-9.0-sol', signal, h: hh = {} } = {}) => { const r = await fetch(`${U}/v1/chat/completions`, { method: 'POST', signal, headers: { authorization: `Bearer ${chave}`, 'content-type': 'application/json', ...(conv ? { 'x-meu-bot-conversa': conv } : {}), ...hh }, body: JSON.stringify({ model, stream: true, messages }) }), bruto = await r.text(), d = bruto.split('\n\n').filter(x => x.startsWith('data: {')).map(x => JSON.parse(x.slice(6))); return { status: r.status, bruto, texto: d.map(x => x.choices?.[0].delta.content ?? '').join(''), erro: d.find(x => x.error)?.error.message }; };
  const chamadas = () => fs.readFileSync(path.join(h, 'chamadas.jsonl'), 'utf8').trim().split('\n').map(x => JSON.parse(x)), ultima = () => chamadas().at(-1);
  assert.equal((await chat([u('oi')], { chave: 'local' })).status, 401); assert.equal((await chat([u('oi')], { chave: 'tok' })).status, 401); assert.equal((await chat([u('oi')], { h: { origin: 'http://mau.com' } })).status, 405); assert.equal((await chat([u('oi')], { model: 'gpt-9.1-sol' })).status, 404);
  let r = await chat([sis, u('oi')]); assert.equal(r.texto, 'Vou ver.\n\nResposta: oi'); assert.match(r.bruto, /\[DONE\]/);
  let c = ultima(); assert.equal(fs.realpathSync(c.cwd), fs.realpathSync(path.join(h, 'agent-workspace'))); assert.ok(!c.args.includes('resume') && c.args.join(' ').includes('-s workspace-write') && !c.pedido.includes('127.0.0.1') && c.pedido.includes('Fale pt.')); assert.deepEqual([c.comChave, c.outraChave], [false, false], 'com a conta, nenhuma chave herdada vai junto');
  r = await chat([sis, u('oi'), as(r.texto), u('devagar')], { model: 'gpt-9.4-sol' }); c = ultima(); assert.ok(c.args.includes('resume')); assert.equal(c.pedido, 'devagar'); assert.ok((r.bruto.match(/: ping/g) ?? []).length >= 4, 'sinal de vida durante a espera');
  // Sessão apagada na CLI: recomeça com o histórico. Erros: antes de agir, erro de verdade; depois, no texto.
  for (const f of fs.readdirSync(h)) if (f.startsWith('sessao-')) fs.rmSync(path.join(h, f));
  r = await chat([sis, u('oi'), as('x'), u('devagar'), as('y'), u('três')]); assert.equal(r.texto, 'Vou ver.\n\nResposta: três'); assert.match(ultima().pedido, /já foi dito[\s\S]*Pessoa: oi/);
  r = await chat([u('falha')], { conv: 'c2' }); assert.deepEqual([r.texto, r.erro], ['', 'o Codex parou: usage limit reached']); r = await chat([u('deslogado')], { conv: null }); assert.match(r.erro, /recusou o seu login: confira na página Codex/);
  r = await chat([u('mexe e falha')], { conv: 'c3' }); assert.equal(r.erro, undefined); assert.equal(r.texto, '_(O Codex parou: caiu.)_');
  // Cancelar no app encerra a CLI e o comando que ela abriu; a mensagem seguinte segue na mesma sessão.
  const corta = new AbortController(), pend = chat([u('demora')], { conv: 'c4', signal: corta.signal }).catch(() => 'cortado'); for (let k = 0; k < 50 && !fs.existsSync(path.join(h, 'pids')); k++) await new Promise(ok => setTimeout(ok, 100));
  const pids = fs.readFileSync(path.join(h, 'pids'), 'utf8').split(' ').map(Number); corta.abort(); assert.equal(await pend, 'cortado');
  r = await chat([u('demora'), u('volta')], { conv: 'c4' }); assert.equal(r.texto, 'Vou ver.\n\nResposta: volta'); assert.ok(ultima().args.includes('resume')); const vive = x => { try { process.kill(x, 0); return true; } catch { return false; } }; for (let k = 0; k < 20 && pids.some(vive); k++) await new Promise(ok => setTimeout(ok, 100)); assert.deepEqual(pids.filter(vive), [], 'os processos deviam ter parado');

  // Chave de API.
  for (const [k, re] of [['', /não parece/], ['sk-ant-api03-abcdefghijk', /Anthropic/], ['sk-proj-OUTRACHAVE00000000', /recusou/], [`${CHAVE}\nX=1`, /não parece/]]) { const x = await pede('salvar', { chave: k }); assert.equal(x.status, 400); assert.match(x.erro, re); }
  const antes = motor(); assert.equal((await pede('salvar', { chave: ` ${CHAVE} ` })).status, 200); assert.equal(motor(), antes); e = await pede('estado'); assert.deepEqual([e.modo, e.conectado, e.chaveFinal, e.modelos.some(m => m.id === 'gpt-9.1-sol')], ['chave', true, '1234', false]);
  await chat([u('com chave')], { conv: 'c5' }); assert.deepEqual([ultima().comChave, ultima().args.join(' ').includes('SEGREDO')], [true, false]); assert.equal(fs.statSync(env).mode & 0o777, 0o600);
  resposta = 401; await pede('conferir', {}); assert.match((await pede('estado')).situacao, /recusada/); assert.deepEqual(json('provedores.json'), [], 'sem poder responder, sai do chat'); resposta = 200; await pede('conferir', {}); assert.equal((await pede('estado')).conectado, true); assert.equal(json('provedores.json').length, 2);
  assert.match((await sh('testar.sh')).s, /ferramenta\tCodex\t[\s\S]*teste=ok/);

  assert.equal((await sh('desinstalar.sh')).codigo, 0); for (const f of ['ligado', 'provedores.json', 'turno.json', 'servico.pid']) assert.ok(!fs.existsSync(path.join(dir, f)), f); assert.ok(fs.existsSync(env));
  assert.equal((await sh('instalar.sh')).codigo, 0); e = await pede('estado'); assert.deepEqual([e.modo, e.conectado, e.modelos.filter(m => m.marcado).length], ['chave', true, 2], 'religar volta ao que estava');
  await pede('apagar', {}); e = await pede('estado'); assert.deepEqual([e.modo, e.chaveFinal, e.conectado], ['conta', null, true]); assert.ok(!fs.readFileSync(env, 'utf8').includes('SEGREDO'));
  for (const x of [...respostas, ...fs.readdirSync(dir).filter(f => /json$|log$/.test(f)).map(f => fs.readFileSync(path.join(dir, f), 'utf8'))]) assert.ok(!x.includes('SEGREDO') && !x.includes(antes));
});
