// Painel do GIRUS na VPS: login, laboratórios, progresso e a ponte com a máquina de treino. Sem dependências e sem acesso ao Docker.
import http from 'node:http'
import net from 'node:net'
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { readFileSync, existsSync } from 'node:fs'
import { readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { LINGUAS, bateu, comArquivo } from './provas.mjs'

const { AGENTE = '', SEGREDO = '', SENHA_HASH = '', MAQUINA = 'girus-maquina', DADOS = '/dados', PORTA = '3000', LOCAL } = process.env
if (AGENTE.length < 20 || SEGREDO.length < 20 || !SENHA_HASH.includes(':')) throw new Error('Faltam AGENTE, SEGREDO ou SENHA_HASH')
const AQUI = import.meta.dirname, LABS = JSON.parse(readFileSync(path.join(AQUI, 'laboratorios.json'), 'utf8')), POR = new Map(LABS.map((l) => [l.id, l]))
const RESUMO = JSON.stringify(LABS.map(({ tarefas, ...l }) => ({ ...l, tarefas: tarefas.map((t) => ({ nome: t.nome, tipo: t.tipo, confere: !!(t.prova || t.conferir?.length) })) })))

// ── sessão ──
const DURA = 14 * 864e5, NOME = LOCAL ? 'girus' : '__Host-girus'
const assina = (t) => createHmac('sha256', SEGREDO).update(t).digest('base64url'), igual = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y) }
const novo = () => { const t = `${Date.now() + DURA}.${randomBytes(9).toString('base64url')}`; return `${t}.${assina(t)}` }
const logado = (req) => { const c = (req.headers.cookie ?? '').split(/;\s*/).find((x) => x.startsWith(NOME + '='))?.slice(NOME.length + 1) ?? '', i = c.lastIndexOf('.'); return i > 0 && igual(c.slice(i + 1), assina(c.slice(0, i))) && Number(c.split('.')[0]) > Date.now() }
const senhaCerta = (s) => { const [sal, h] = SENHA_HASH.split(':'); return igual(scryptSync(s, sal, 32).toString('hex'), h) }
const tentativas = new Map()
setInterval(() => { for (const [k, v] of tentativas) if (v.ate < Date.now()) tentativas.delete(k) }, 60e3).unref()
const ipDe = (req) => String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim() || req.socket.remoteAddress
const mesmaCasa = (req) => { try { return new URL(req.headers.origin).host === req.headers.host } catch { return false } }

// ── progresso ──
const ARQ = path.join(DADOS, 'progresso.json'); let prog = {}
try { prog = JSON.parse(readFileSync(ARQ, 'utf8')) } catch (e) { if (existsSync(ARQ)) throw e }
let fila = Promise.resolve()
const guardar = () => (fila = fila.catch(() => {}).then(async () => { await writeFile(ARQ + '.novo', JSON.stringify(prog)); await rename(ARQ + '.novo', ARQ) }))

const maquina = async (rota, corpo) => {
  const r = await fetch(`http://${MAQUINA}:8070${rota}`, { method: corpo ? 'POST' : 'GET', headers: { 'x-agente': AGENTE, 'content-type': 'application/json' }, body: corpo && JSON.stringify(corpo), signal: AbortSignal.timeout(65e3) }).catch(() => { throw Object.assign(new Error('A máquina de treino está reiniciando. Tente de novo em alguns segundos.'), { status: 503 }) })
  const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.erro), { status: 400 }); return j
}
const falha = (m, status = 400) => { throw Object.assign(new Error(m), { status }) }
const tarefaDe = (b) => { const l = POR.get(b.lab), t = Number.isInteger(b.tarefa) ? l?.tarefas[b.tarefa] : null; if (!t) falha('Tarefa não encontrada', 404); return [l, t] }
const feito = async (b) => { const p = (prog[b.lab] ??= { feitas: {} }); p.feitas[b.tarefa] ??= new Date().toISOString(); p.em = new Date().toISOString(); await guardar() }

const API = {
  'GET /api/laboratorios': () => RESUMO,
  'GET /api/progresso': () => prog,
  'GET /api/maquina': () => maquina('/saude').catch(() => ({ ok: false })),
  'POST /api/lab': async (b) => { const l = POR.get(b.lab); if (!l) falha('Laboratório não encontrado', 404); return { ...l, tarefas: l.tarefas.map(({ solucao, ...t }) => ({ ...t, temSolucao: !!solucao })) } },
  'POST /api/solucao': async (b) => ({ solucao: tarefaDe(b)[1].solucao ?? null }),
  // cada linguagem abre com o que o aluno já escreveu; o progresso guarda o texto, a máquina é descartável
  'POST /api/abrir': async (b) => { const [, t] = tarefaDe(b); return { texto: prog[b.lab]?.textos?.[b.tarefa] ?? t.inicio, inicio: t.inicio } },
  'POST /api/salvar': async (b) => { tarefaDe(b); const s = String(b.texto ?? ''); if (s.length > 200e3) falha('Arquivo grande demais'); const p = (prog[b.lab] ??= { feitas: {} }); (p.textos ??= {})[b.tarefa] = s; p.em = new Date().toISOString(); await guardar(); return { ok: true } },
  'POST /api/rodar': async (b) => { const [l, t] = tarefaDe(b); await API['POST /api/salvar'](b); await maquina('/gravar', { nome: t.arquivo, texto: b.texto }); return maquina('/rodar', { cmd: comArquivo(t.arquivo, LINGUAS[l.lingua].rodar), pasta: 'lab', prazo: 45 }) },
  'POST /api/conferir': async (b) => {
    const [l, t] = tarefaDe(b)
    if (!l.roda) falha('Este laboratório precisa de Docker, Kubernetes ou AWS e não roda neste servidor.')
    if (t.prova) {
      await API['POST /api/salvar'](b); await maquina('/gravar', { nome: t.arquivo, texto: b.texto })
      const r = await maquina('/rodar', { cmd: comArquivo(t.arquivo, LINGUAS[l.lingua].conferir(t.prova)), pasta: 'lab', prazo: 45 }), ok = r.codigo === 0 && !r.estourou
      if (ok) await feito(b)
      return { ok, itens: [{ ok, erro: r.estourou ? 'Passou do tempo. Há um laço que não termina?' : 'A conferência não passou.', saida: r.saida }] }
    }
    const itens = []
    for (const c of t.conferir ?? []) {
      // os roteiros usam caminhos relativos: vale a pasta em que o aluno está ou a pasta do laboratório
      const passa = (r) => bateu(r.saida, c.esperado) && !r.estourou
      let r = await maquina('/rodar', { cmd: c.cmd, prazo: 20 }); if (!passa(r)) { const s = await maquina('/rodar', { cmd: c.cmd, pasta: 'lab', prazo: 20 }); if (passa(s)) r = s }
      itens.push({ ok: passa(r), erro: c.erro, saida: r.saida.slice(0, 1500) })
    }
    const ok = itens.every((i) => i.ok); if (ok) await feito(b)
    return { ok, itens }
  },
  'POST /api/marcar': async (b) => { const [, t] = tarefaDe(b); if (t.prova || (t.conferir?.length && POR.get(b.lab).roda)) falha('Esta tarefa é marcada pela conferência'); await feito(b); return { ok: true } },
  'POST /api/zerar': () => maquina('/zerar', {}),
  'POST /api/recomecar': async (b) => { if (!POR.has(b.lab)) falha('Laboratório não encontrado', 404); delete prog[b.lab]; await guardar(); return { ok: true } },
}
const SEG = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'x-frame-options': 'DENY', 'permissions-policy': 'camera=(), microphone=(), geolocation=()', 'x-robots-tag': 'noindex',
  'content-security-policy': `default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'${LOCAL ? ' ws:' : ''}; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`, ...(LOCAL ? {} : { 'strict-transport-security': 'max-age=31536000' }) }
const TIPO = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8' }
const ESTATICOS = new Set(['/index.html', '/app.js', '/estilo.css', '/icone.svg', '/onest.woff2', '/mono.woff2', '/LICENSE.txt'])
const V = createHmac('sha256', 'v').update(readFileSync(path.join(AQUI, 'publico/app.js'))).update(readFileSync(path.join(AQUI, 'publico/estilo.css'))).digest('hex').slice(0, 10)

const GZ = Object.fromEntries(['/app.js', '/estilo.css'].map((r) => [r, gzipSync(readFileSync(path.join(AQUI, 'publico', r)), { level: 9 })]))
const srv = http.createServer(async (req, res) => {
  const rota = new URL(req.url, 'http://x').pathname, manda = (c, t, tipo = 'application/json', h = {}) => res.writeHead(c, { ...SEG, 'cache-control': 'no-store', 'content-type': tipo, ...h }).end(typeof t === 'string' || Buffer.isBuffer(t) ? t : JSON.stringify(t))
  try {
    if (rota === '/saude') return manda(200, { ok: true, laboratorios: LABS.length })
    if (rota.startsWith('/api/')) {
      let b = {}
      if (req.method === 'POST') { if (!mesmaCasa(req)) return manda(403, { erro: 'Pedido de outro site' }); let s = ''; for await (const c of req) { s += c; if (s.length > 4e5) falha('Pedido grande demais', 413) } try { b = s ? JSON.parse(s) : {} } catch { falha('Pedido inválido') } }
      if (rota === '/api/entrar' && req.method === 'POST') {
        const ip = ipDe(req), t = tentativas.get(ip) ?? { n: 0, ate: Date.now() + 15 * 60e3 }
        if (t.n >= 6 && t.ate > Date.now()) falha('Muitas tentativas. Espere 15 minutos.', 429)
        t.n++; tentativas.set(ip, t)
        if (typeof b.senha !== 'string' || b.senha.length > 200 || !senhaCerta(b.senha)) falha('Senha incorreta', 401)
        tentativas.delete(ip); return manda(200, { ok: true }, undefined, { 'set-cookie': `${NOME}=${novo()}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${DURA / 1000}${LOCAL ? '' : '; Secure'}` })
      }
      if (rota === '/api/sair' && req.method === 'POST') return manda(200, { ok: true }, undefined, { 'set-cookie': `${NOME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${LOCAL ? '' : '; Secure'}` })
      if (!logado(req)) return manda(401, { erro: 'Entre para continuar' })
      const f = Object.hasOwn(API, `${req.method} ${rota}`) && API[`${req.method} ${rota}`]; if (!f) return manda(404, { erro: 'Não existe' })
      return manda(200, await f(b))
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return manda(405, { erro: 'Método não aceito' })
    if (GZ[rota] && /gzip/.test(req.headers['accept-encoding'] ?? '')) return manda(200, GZ[rota], TIPO[rota.split('.').pop()], { 'content-encoding': 'gzip', vary: 'accept-encoding', 'cache-control': 'public, max-age=31536000, immutable' })
    if (ESTATICOS.has(rota) && rota !== '/index.html') return manda(200, await readFile(path.join(AQUI, 'publico', rota)), TIPO[rota.split('.').pop()], { 'cache-control': rota.endsWith('woff2') || req.url.includes('v=') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600' })
    const achou = /^\/(lab\/[\w-]+)?$/.test(rota)
    return manda(achou ? 200 : 404, (await readFile(path.join(AQUI, 'publico/index.html'), 'utf8')).replaceAll('{V}', V), TIPO.html)
  } catch (e) { if (!e.status) console.error(req.method, rota, e); if (!res.headersSent) manda(e.status ?? 500, { erro: e.status ? e.message : 'Algo falhou no servidor' }) }
})
// o terminal: confere a sessão e a origem e liga o navegador direto ao agente, sem abrir as mensagens
srv.on('upgrade', (req, s, h) => {
  s.on('error', () => {})
  if (req.url !== '/terminal' || !logado(req) || !mesmaCasa(req)) return s.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
  const a = net.connect(8070, MAQUINA, () => {
    const f = ['sec-websocket-key', 'sec-websocket-version', 'sec-websocket-extensions'].filter((k) => req.headers[k]).map((k) => `${k}: ${String(req.headers[k]).replace(/[\r\n]/g, '')}`)
    a.write(`GET /terminal HTTP/1.1\r\nHost: maquina\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nx-agente: ${AGENTE}\r\n${f.join('\r\n')}\r\n\r\n`); if (h.length) a.write(h)
    a.pipe(s); s.pipe(a)
  })
  a.on('error', () => s.destroy()); a.on('close', () => s.destroy()); s.on('close', () => a.destroy())
})
srv.requestTimeout = 90e3; srv.listen(Number(PORTA), () => console.log('girus', PORTA, LABS.length, 'laboratórios'))
