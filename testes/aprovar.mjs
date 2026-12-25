// Roda dentro da máquina: a solução tem de passar e o começo vazio tem de falhar. Só o que cumpre as duas coisas entra.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { LINGUAS, comArquivo } from '../web/provas.mjs'
const labs = JSON.parse(readFileSync(new URL('../web/laboratorios.json', import.meta.url))), so = process.argv[2], fila = []
for (const l of labs) for (const t of l.tarefas) if (t.tipo === 'codigo' && (so === 'alloy') === (l.lingua === 'alloy')) fila.push([l, t])
const ok = [], ruim = []; let i = 0
const roda = (l, t, fonte, n) => new Promise((r) => {
  const d = `/tmp/p${n}`; mkdirSync(d, { recursive: true }); writeFileSync(`${d}/a`, fonte)
  const cmd = comArquivo('x', LINGUAS[l.lingua].conferir(t.prova)).replace('ARQ=/root/lab/x', `ARQ=${d}/a`).replaceAll('/tmp/prova', `${d}/prova`).replaceAll('/tmp/r.db', `${d}/r.db`)
  execFile('bash', ['-c', cmd], { timeout: 25000, maxBuffer: 1e6 }, (e, so, se) => r({ passou: !e, saida: (so + se).slice(-300) }))
})
await Promise.all(Array.from({ length: Number(process.env.N ?? 8) }, async (_, n) => { while (i < fila.length) { const [l, t] = fila[i++]; const s = await roda(l, t, t.solucao, n), v = s.passou && await roda(l, t, t.inicio, n)
  if (s.passou && !v.passou) ok.push(t.chave ?? t.arquivo); else ruim.push(`${t.chave ?? t.arquivo}: ${s.passou ? 'passa sem resolver' : s.saida.replace(/\n/g, ' ')}`) } }))
if (so === 'alloy') writeFileSync('/saida/alloy-aprovados.json', JSON.stringify(ok.sort()))
console.log(ok.length, 'aprovadas de', fila.length); console.log(ruim.slice(0, 25).join('\n'))
