// Agente da máquina de treino. Só o painel fala com ele, pela rede interna, com a chave AGENTE.
import http from 'node:http'
import { spawn } from 'node:child_process'
import { mkdir, readFile, readlink, readdir, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { timingSafeEqual } from 'node:crypto'
import { WebSocketServer } from 'ws'

const CHAVE = process.env.AGENTE ?? '', PASTA = '/root/lab', LIMITE = 200_000
delete process.env.AGENTE
if (CHAVE.length < 20) throw new Error('Falta a chave AGENTE')
const pode = (r) => { const a = Buffer.from(String(r.headers['x-agente'] ?? '')), b = Buffer.from(CHAVE); return a.length === b.length && timingSafeEqual(a, b) }
const dentro = (n) => { const p = path.resolve(PASTA, String(n ?? '')); if (!p.startsWith(PASTA + '/')) throw new Error('Arquivo fora da pasta do laboratório'); return p }
let terminal = null, uso = Date.now()

// a conferência roda na pasta em que o aluno está: os roteiros usam caminhos relativos
const ondeEsta = async () => (terminal ? readlink(`/proc/${terminal}/cwd`).catch(() => PASTA) : PASTA)
const rodar = (cmd, { cwd, entrada, prazo = 20 }) => new Promise((r) => {
  const p = spawn('bash', ['-c', cmd], { cwd, env: { ...process.env, HOME: '/root', PATH: `${process.env.PATH}`, LANG: 'pt_BR.UTF-8', GOFLAGS: '-mod=mod', GOTOOLCHAIN: 'local', GOTELEMETRY: 'off' }, detached: true })
  let saida = '', cheio = false, estourou = false
  const mais = (d) => { if (saida.length < LIMITE) saida += d; else cheio = true }
  p.stdout.setEncoding('utf8').on('data', mais); p.stderr.setEncoding('utf8').on('data', mais)
  p.stdin.on('error', () => {}); p.stdin.end(entrada ?? '')
  const t = setTimeout(() => { estourou = true; try { process.kill(-p.pid, 'SIGKILL') } catch { /* já saiu */ } }, prazo * 1000)
  let feito = false; const fim = (codigo) => { if (feito) return; feito = true; clearTimeout(t); r({ codigo, saida: saida.slice(0, LIMITE) + (cheio ? '\n[saída cortada]' : ''), estourou }) }
  p.on('error', (e) => { saida += e.message; fim(127) }); p.on('close', fim)
  p.on('exit', (c) => setTimeout(() => fim(c), 400)) // comando que deixa algo em segundo plano não prende a resposta
})
const corpo = async (r) => { let s = ''; for await (const c of r) { s += c; if (s.length > 1e6) throw new Error('Pedido grande demais') } return s ? JSON.parse(s) : {} }

const ROTAS = {
  'POST /rodar': async (b) => rodar(String(b.cmd), { cwd: b.pasta === 'lab' ? PASTA : await ondeEsta(), entrada: b.entrada, prazo: Math.min(60, b.prazo ?? 20) }),
  'POST /gravar': async (b) => { const p = dentro(b.nome); await mkdir(path.dirname(p), { recursive: true }); await writeFile(p, String(b.texto ?? '')); return { ok: true } },
  'POST /ler': async (b) => ({ texto: await readFile(dentro(b.nome), 'utf8').catch(() => null) }),
  'POST /arquivos': async () => { const l = []; for (const n of (await readdir(PASTA)).slice(0, 200)) { const s = await stat(path.join(PASTA, n)).catch(() => null); if (s) l.push({ nome: n, pasta: s.isDirectory(), tamanho: s.size }) } return { arquivos: l } },
  'POST /zerar': async () => { setTimeout(() => process.exit(0), 150); return { ok: true } },
  'GET /saude': async () => ({ ok: true, terminal: !!terminal, parado: Math.round((Date.now() - uso) / 1000) }),
}
const srv = http.createServer(async (req, res) => {
  const r = ROTAS[`${req.method} ${req.url}`], ir = (c, o) => res.writeHead(c, { 'content-type': 'application/json' }).end(JSON.stringify(o))
  if (!pode(req)) return ir(401, { erro: 'Sem chave' })
  if (!r) return ir(404, { erro: 'Não existe' })
  if (req.method === 'POST') uso = Date.now()
  try { ir(200, await r(req.method === 'POST' ? await corpo(req) : null)) } catch (e) { ir(400, { erro: e.message }) }
})
const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 })
srv.on('upgrade', (req, s, h) => { if (!pode(req) || req.url !== '/terminal') return s.destroy(); wss.handleUpgrade(req, s, h, ligar) })
function ligar(ws) {
  const p = spawn('python3', ['/opt/agente/ponte.py'], { env: { ...process.env, HOME: '/root', USER: 'root', TERM: 'xterm-256color', LANG: 'pt_BR.UTF-8' } })
  let meu = 0
  const manda = (t, b) => { const c = Buffer.alloc(5); c.write(t); c.writeUInt32BE(b.length, 1); p.stdin.write(Buffer.concat([c, b])) }
  p.stderr.once('data', (d) => { meu = Number(d); terminal = meu }); p.stdin.on('error', () => {})
  p.stdout.on('data', (d) => { ws.send(d, { binary: true }); if (ws.bufferedAmount > 1e6) { p.stdout.pause(); setTimeout(() => p.stdout.resume(), 200) } })
  p.on('close', () => { if (terminal === meu) terminal = null; ws.close() })
  ws.on('message', (d, bin) => { uso = Date.now(); if (bin) return manda('d', d); try { const m = JSON.parse(d); const b = Buffer.alloc(4); b.writeUInt16BE(Math.min(500, m.linhas | 0), 0); b.writeUInt16BE(Math.min(500, m.colunas | 0), 2); manda('r', b) } catch { /* mensagem ruim */ } })
  ws.on('close', () => p.kill())
}
// meia hora sem ninguém usar: zera e devolve a memória
setInterval(() => { if (Date.now() - uso > 45 * 60e3 && (terminal || uso > partida)) process.exit(0) }, 60e3)
const partida = uso
srv.listen(8070)
