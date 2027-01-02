// Segue cada roteiro de terminal como um aluno: roda todos os comandos do passo e pede a conferência.
const B = process.argv[2] ?? 'http://localhost:4320', cab = { 'content-type': 'application/json', origin: B }
const r0 = await fetch(B + '/api/entrar', { method: 'POST', headers: cab, body: JSON.stringify({ senha: process.env.SENHA ?? 'teste-local' }) }); cab.cookie = r0.headers.get('set-cookie').split(';')[0]
const api = async (r, b) => (await fetch(`${B}/api/${r}`, b ? { method: 'POST', headers: cab, body: JSON.stringify(b) } : { headers: cab })).json(), espera = (ms) => new Promise((r) => setTimeout(r, ms))
const { WebSocket } = await import('node:module').then((m) => m.createRequire('' + (process.env.PLAYWRIGHT ?? process.cwd()) + '/x.js')('playwright-core/lib/utilsBundle')).then((u) => ({ WebSocket: u.ws }))
let bem = 0, mal = 0
for (const l of (await api('laboratorios')).filter((l) => l.roda && !l.lingua && (!process.argv[3] || l.id.includes(process.argv[3])))) {
  const lab = await api('lab', { lab: l.id }), ws = new WebSocket(B.replace('http', 'ws') + '/terminal', { headers: { origin: B, cookie: cab.cookie } }); let tudo = ''
  ws.on('message', (d) => { tudo += d }); await new Promise((r, x) => { ws.on('open', r); ws.on('error', x) }); await espera(1200)
  for (const [i, t] of lab.tarefas.entries()) {
    for (const p of t.passos) { const cs = [...p.matchAll(/```\w*\n?([\s\S]*?)```/g)].map((m) => m[1].trimEnd()), so = p.trim().match(/^`([^`]+)`$/); if (/com `nano forno/.test(p)) { ws.send(Buffer.from('echo "Forno: 190" > forno.txt\r')); await espera(450) }
      if (p.trim() === '`vim notes.txt`') { ws.send(Buffer.from('echo Linux > notes.txt\r')); await espera(450) }
      for (const c of cs.length ? cs.map((c) => { const f = c.startsWith('#!') && ({ 'linux-shell-script': i < 3 ? 'meu_script.sh' : 'funcoes_arquivos.sh' })[l.id]; return f ? `cat > ${f} <<'FIM_T'\n${c}\nFIM_T` : c }) : so ? [so[1]] : /^cat > \S+ <</.test(p) ? [p] : []) if (!/^(top|htop|man |less |vim?|nano|sudo (nano|vim?|passwd|su)|su|passwd)\b/.test(c)) { ws.send(Buffer.from(c + '\r')); await espera(/sleep [3-9]\b|iostat|vmstat/.test(c) ? 5000 : 450) } }
    await espera(700); const r = await api('conferir', { lab: l.id, tarefa: i }); r.ok ? bem++ : (mal++, console.log(`${l.id} ${i + 1}:`, r.erro ?? r.itens.filter((x) => !x.ok).map((x) => `${x.erro} [${x.saida.trim().slice(0, 120)}]`).join(' / ')))
  }
  if (process.env.VER) console.log(tudo.slice(-6000)); ws.close(); await espera(200)
}
console.log(bem, 'passaram,', mal, 'não')
