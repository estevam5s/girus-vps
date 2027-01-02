<p align="center"><img src="web/publico/icone.svg" width="88" alt=""></p>
<h1 align="center">GIRUS na VPS</h1>
<p align="center">Laboratórios práticos no navegador, com terminal de verdade e conferência automática.</p>

**Desde 25/12/2026 o que está no ar é o [GIRUS](https://github.com/badtuxx/girus-cli) original, da LINUXtips, versão 0.6.1, sem nenhuma
mudança** (pasta `original/`). O resto deste repositório é a versão adaptada anterior, desligada e guardada.

- Endereço: https://dev-container.sysresearch.com.br (e girus.77-216-203-35.sslip.io). Usuário e senha no Portal, em Acessos
- Instalar: `original/instalar.sh`, rodado na VPS em `/opt/girus-original`. Rota e senha: `original/rota.sh`
- Cluster Kind `girus` num contêiner (`girus-control-plane`, teto de 1,2 GB e 1,5 CPU) e `girus-porta` (Node, `original/porta.mjs`), que liga o Traefik a ele
- **Dorme sozinho** quando ninguém usa, para devolver processador à VPS (a memória fica livre para ir ao swap), e acorda na primeira visita, com uma tela de espera. Quem cuida é o serviço `girus-sono`, instalado por `original/instalar-sono.sh`
- Parar: `docker stop girus-control-plane girus-porta`. Ligar: `docker start` nos dois, nessa ordem
- Desinstalar: `girus delete cluster` e `docker rm -f girus-porta`
- Voltar à versão adaptada: parar os dois, `docker start girus-maquina girus-painel` e a rota de `/root/zz-girus.antes.yaml`

O original não tem login e os laboratórios são privilegiados: quem tem a senha pode, em tese, chegar à VPS. Não compartilhar a senha.
O nó fica fora da rede `easypanel`, então não alcança os outros serviços por dentro.

# Versão adaptada (desligada)

Baseado no [GIRUS](https://github.com/badtuxx/girus-cli), da LINUXtips, sob a licença GPL-3.0. Os 26 laboratórios originais foram
mantidos e este projeto acrescenta trilhas de linguagens, os exercícios da Aft e um painel que roda sem Kubernetes.

- Endereço: https://girus.77-216-203-35.sslip.io (pede senha, guardada no portal, em Acessos)
- 83 laboratórios e 549 tarefas

## O que tem

| Área | Laboratórios | Como funciona aqui |
|---|---|---|
| Linux (GIRUS) | 7 | roda no terminal, com conferência |
| Docker, Kubernetes, AWS e Terraform (GIRUS) | 19 | só leitura: precisam de um cluster, que não cabe na memória da VPS |
| Aft | 50 | a trilha de 18 aulas e os exercícios da linguagem que passaram na conferência automática |
| Python, JavaScript, TypeScript, C, Go, SQL e Git | 7 | editor, Rodar, Conferir e Ver solução |

## Como é por dentro

```
navegador ── https ── girus-painel (Node, sem dependências) ── rede interna ── girus-maquina (terminal e linguagens)
                      login, progresso em /opt/girus/dados                     sem internet, disco só para leitura
```

- `web/`: painel. `servidor.mjs` (API, login, ponte do terminal), `src/` (tela), `provas.mjs` (como rodar e conferir cada linguagem).
- `maquina/`: a máquina de treino. `agente.mjs` recebe os pedidos do painel; `ponte.py` abre o terminal.
- `conteudo/`: `linguagens.mjs` (trilhas próprias) e `gerar.py`, que junta tudo em `web/laboratorios.json`.
- `testes/`: `aprovar.mjs` (toda solução passa e todo começo vazio falha), `roteiros.mjs` (segue os roteiros de terminal), `tela.mjs` (navegador).
- `deploy/`: publicação e rota do Traefik.

## Segurança

A máquina de treino não tem internet, não enxerga os outros serviços da VPS e não recebe o segredo do painel. O disco é só de leitura;
o que o aluno cria fica na memória e some em "Zerar máquina". Tem teto de 448 MB, 1 processador e 256 processos. O painel não acessa o Docker.
É feita para uma pessoa: quem tem a senha usa o mesmo terminal e o mesmo progresso.

## Publicar

Numa cópia fora do HD (exFAT): `./deploy/deploy.sh`, ou `./deploy/deploy.sh painel` para trocar só a tela.
Para refazer os laboratórios, com o GIRUS original clonado ao lado:
`uv run --no-project --with pyyaml python conteudo/gerar.py ../girus <pasta da Aft>`.

Testes: `SENHA=... PLAYWRIGHT=<pasta com playwright> node testes/tela.mjs https://girus.77-216-203-35.sslip.io`.
