// Tudo o que é próprio do Codex. Os outros arquivos do módulo são os mesmos no módulo do Muse Code.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { rodar } from './processo.mjs';
import { erro } from './escolha.mjs';

const PLANO = { free: 'Free', go: 'Go', plus: 'Plus', pro: 'Pro', team: 'Business', business: 'Business', enterprise: 'Enterprise', edu: 'Edu' };
/** E-mail e plano saem do token que o `codex login` guardou; ele não é conferido nem sai da máquina. */
function dono() {
  try {
    const t = JSON.parse(fs.readFileSync(path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'auth.json'), 'utf8')).tokens.id_token;
    const c = JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString('utf8')); return { email: c.email, plano: c['https://api.openai.com/auth']?.chatgpt_plan_type };
  } catch { return {}; }
}

export const agente = {
  id: 'codex', nome: 'Codex', produto: 'meu-bot-codex', comando: 'codex', variavel: 'OPENAI_API_KEY',
  instalar: { cmd: 'npm', args: ['install', '--global', '--ignore-scripts', '--no-fund', '--no-audit', '--prefix', path.join(os.homedir(), '.local'), '@openai/codex'], falta: 'falta o npm nesta máquina; ele vem junto com o Node' },
  login: { args: ['login', '--device-auth'], url: /https:\/\/auth\.openai\.com\/\S+/, codigo: /\b[A-Z0-9]{4}-[A-Z0-9]{4,6}\b/, prazo: 15 },

  /** { falta, versao, conectado, linhas }: `conectado` é o login do próprio Codex, sem contar a chave deste módulo. */
  async consultar() {
    const [v, s] = await Promise.all([rodar(this.comando, ['--version']), rodar(this.comando, ['login', 'status'])]);
    const t = `${s.s}\n${s.e}`, conectado = s.codigo === 0 && /logged in|configured/i.test(t) && !/not logged in/i.test(t), porChave = /api key/i.test(t), d = conectado && !porChave ? dono() : {};
    return { falta: v.falta, versao: /\d+\.\d+\.\d+/.exec(v.s)?.[0] ?? null, conectado, linhas: conectado ? [['Entrada', porChave ? 'Chave de API posta pelo terminal' : d.plano ? `ChatGPT ${PLANO[d.plano] ?? d.plano}` : 'Conta do ChatGPT'], ['E-mail', d.email]] : [] };
  },
  async modelos({ chave }) {
    const { s } = await rodar(this.comando, ['debug', 'models'], { env: chave ? { CODEX_API_KEY: chave } : {} }); let l;
    try { l = JSON.parse(s).models; } catch { return []; }
    return (Array.isArray(l) ? l : []).filter(m => m.visibility === 'list' && (!chave || m.supported_in_api !== false) && /^[\w.:-]{1,80}$/.test(m.slug)).sort((a, b) => a.priority - b.priority).map(m => ({ id: m.slug, rotulo: String(m.display_name || m.slug) }));
  },
  formatoDaChave: k => (/^sk-ant-/.test(k) ? 'esta chave é da Anthropic; aqui vai a da OpenAI' : /^sk-[\w-]{16,300}$/.test(k) ? null : 'isto não parece uma chave da OpenAI; ela começa com sk-'),
  /** A lista de modelos não gasta nada e pede a mesma chave das conversas. */
  async conferirChave(chave, base = process.env.OPENAI_DE_TESTE || 'https://api.openai.com') {
    let r; try { r = await fetch(`${base}/v1/models`, { headers: { authorization: `Bearer ${chave}` }, redirect: 'error', signal: AbortSignal.timeout(15_000) }); }
    catch { throw erro(502, 'não consegui falar com a OpenAI para conferir a chave; tente de novo'); }
    await r.body?.cancel();
    if (r.status === 401) throw erro(400, 'a OpenAI recusou esta chave');
    if (r.status === 403) throw erro(400, 'a OpenAI não libera esta chave para listar modelos; crie uma com todas as permissões');
    if (!r.ok) throw erro(502, `a OpenAI não conferiu a chave agora (erro ${r.status}); tente de novo`);
  },

  /**
   * Uma mensagem. O sandbox deixa gravar só na pasta de trabalho e tira a rede dos comandos; sem ninguém para aprovar, o
   * que passar disso é recusado. A chave vai pelo ambiente do processo e os comandos que ele roda não a enxergam.
   */
  turno({ modelo, sessao, prompt, chave, dir }) {
    const o = ['--json', '--skip-git-repo-check', '-s', 'workspace-write', '-C', dir, '-m', modelo, '-c', 'approval_policy="never"', '-c', 'shell_environment_policy.exclude=["CODEX_API_KEY","OPENAI_API_KEY"]'];
    return { args: ['exec', ...o, ...(sessao ? ['resume', sessao] : []), '-'], entrada: prompt, env: chave ? { CODEX_API_KEY: chave } : {} };
  },
  /** Uma linha do `--json` → { sessao, texto, agiu, fim, erro }. O texto chega por mensagem inteira. */
  ler(ev) {
    const i = ev.item;
    if (ev.type === 'thread.started') return { sessao: ev.thread_id };
    if (ev.type === 'item.completed' && i?.type === 'agent_message') return { texto: String(i.text ?? ''), bloco: true };
    if (/^item\./.test(ev.type) && i && !['agent_message', 'reasoning', 'error', 'todo_list'].includes(i.type)) return { agiu: true };
    if (ev.type === 'turn.completed') return { fim: true };
    if (ev.type === 'turn.failed') return { erro: String(ev.error?.message ?? 'erro sem detalhes') };
    return {}; // `error` solto é tentativa de reconexão ou aviso; o definitivo vem em turn.failed
  },
  semLogin: t => /not logged in|401|unauthorized|invalid.api.key|refresh token|log ?in again|sign in again/i.test(t),
};
