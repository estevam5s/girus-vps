// Porta do GIRUS: repassa TCP para o cluster e anota quando há uso. Não fala com o Docker:
// só escreve o arquivo /estado/uso, e quem acorda ou adormece o cluster é o serviço girus-sono, na VPS.
import net from 'node:net'
import { utimesSync, writeFileSync, existsSync } from 'node:fs'
const ARQ = '/estado/uso', DORME = '/estado/dormindo'
const [host, porta] = (process.env.ALVO || 'girus-control-plane:30080').split(':')
let ultima = 0
const marca = () => { const a = Date.now(); if (a - ultima < 1000) return; ultima = a; try { utimesSync(ARQ, new Date(), new Date()) } catch { writeFileSync(ARQ, '') } }
const espera = (ms) => new Promise((r) => setTimeout(r, ms))
async function liga(cliente) {
  marca()
  for (let i = 0; i < 80 && !cliente.destroyed; i++) {
    if (!existsSync(DORME)) {
      const s = await new Promise((r) => { const c = net.connect({ host, port: +porta }); c.setTimeout(4000, () => c.destroy()); c.once('connect', () => { c.setTimeout(0); r(c) }); c.once('error', () => r(null)); c.once('close', () => r(null)) })
      if (s) return s
    }
    marca(); await espera(500)
  }
  return null
}
net.createServer({ pauseOnConnect: true }, async (c) => {
  c.on('error', () => c.destroy())
  const s = await liga(c); if (!s) return c.destroy()
  s.on('error', () => c.destroy()); c.on('close', () => s.destroy()); s.on('close', () => c.destroy())
  c.on('data', marca); s.on('data', marca)
  c.pipe(s); s.pipe(c); c.resume()
}).listen(8080, () => console.log('porta do GIRUS em 8080'))
