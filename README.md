# meu-bot-codex

[![MBP 1](https://img.shields.io/badge/MBP-1-2f6feb)](https://github.com/meu-bot-modulos/meu-bot-protocol)

O módulo **Codex** do [meu-bot](https://agentesgrok.com): os modelos da OpenAI no chat, com a conta do ChatGPT ou a chave
de API da própria pessoa. Grátis, em qualquer plano. Precisa do backend 1.18.46 ou mais novo.

## Como incluir

Em **Módulos › Meus módulos**, cole `meu-bot-modulos/meu-bot-codex`, confira a prévia e instale. Depois abra a página,
instale o Codex se ela pedir, entre e marque até 8 modelos.

## Como funciona

- O módulo é um motor do chat: atende em `127.0.0.1:8891` no formato da OpenAI e roda `codex exec --json` a cada mensagem.
- A conversa do app continua na mesma sessão do Codex. Se a pessoa trocar de modelo no meio, ele recebe o que perdeu.
- Cancelar no app encerra o Codex e os comandos que ele abriu.
- Se o Codex falhar antes de escrever ou mexer em algo, o meu-bot responde com o Claude e avisa.

## Segurança

- Sandbox `workspace-write`: grava só em `~/agent-workspace` e nas pastas temporárias, e os comandos não usam a internet.
  O que passar disso é recusado, porque não há quem aprove no meio do turno. Ler, ele lê a máquina toda.
- O endereço local exige uma chave própria, para outra conta da máquina não usar o login da pessoa.
- A chave de API vai só pelo ambiente do processo, e os comandos que o Codex roda não a recebem.
- Máquina do Claude Code Compartilhado: o instalador recusa.

## Limites

- O chat mostra a resposta, sem a lista de passos. O texto chega por mensagem inteira, não letra a letra.
- Navegador, Gmail e MCPs do meu-bot continuam só no Claude.

## Onde ficam os dados

- `~/.config/meu-bot/modulos/codex.env` (0600): a chave da pessoa e a do motor.
- `~/.local/share/meu-bot/modulos/codex/`: a escolha, os modelos marcados e a sessão de cada conversa.
- O login é o do próprio Codex (`~/.codex`); desligar o módulo não mexe nele.

`agente.mjs` tem tudo o que é do Codex. Os outros arquivos de `codex/` são iguais aos do `meu-bot-muse`, menos os textos.

Testes: `npm test`, com um Codex de mentira.

Licença: [MIT](LICENSE).
