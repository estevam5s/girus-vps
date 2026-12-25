// Percorre o sistema no navegador: entrar, laboratório de Linux no terminal, código de Alloy, SQL, 375 px.
import { createRequire } from 'node:module'
const { chromium } = createRequire('' + (process.env.PLAYWRIGHT ?? process.cwd()) + '/x.js')('playwright')
const B = process.argv[2] ?? 'http://localhost:4320', SENHA = process.env.SENHA ?? 'teste-local', FOTO = process.env.FOTO
const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage({ viewport: { width: 1440, height: 900 } }), er = []
p.on('console', (m) => m.type() === 'error' && er.push(m.text().slice(0, 200))); p.on('pageerror', (e) => er.push('JS ' + e.message))
const ok = (n, v) => console.log(v ? 'ok   ' : 'FALHA', n), foto = (n) => FOTO && p.screenshot({ path: `${FOTO}/girus-${n}.jpg`, type: 'jpeg', quality: 70 })
await p.goto(B); await p.fill('[name=senha]', 'errada'); await p.click('form button'); await p.waitForSelector('.aviso:not(:empty)'); ok('senha errada recusada', true); await foto('entrar')
await p.fill('[name=senha]', SENHA); await p.click('form button'); await p.waitForSelector('.linha'); ok('lista', (await p.locator('.linha').count()) === 83); await foto('casa')
await p.goto(B + '/lab/linux-processamento-texto?tarefa=1'); await p.waitForFunction(() => /ligado/.test(document.querySelector('.obra .faixa span')?.textContent)); await p.waitForTimeout(1200)
await p.locator('.acao .forte').click(); await p.waitForSelector('.res'); ok('sem fazer, não passa', /Ainda não/.test(await p.textContent('.res')))
await p.locator('.cmd button', { hasText: 'Rodar no terminal' }).first().click(); await p.waitForTimeout(1500); await p.locator('.acao .forte').click(); await p.waitForFunction(() => /Certo/.test(document.querySelector('.res')?.textContent), null, { timeout: 15000 }); ok('feito no terminal, passa', true); await foto('linux')
await p.goto(B + '/lab/alloy-05-acoes?tarefa=2'); await p.waitForSelector('.cm-content'); await p.waitForTimeout(1500); const sol = await p.evaluate(async () => (await (await fetch('/api/solucao', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lab: 'alloy-05-acoes', tarefa: 1 }) })).json()).solucao)
await p.click('.cm-content'); await p.keyboard.press('Meta+a'); await p.evaluate((t) => { const d = new DataTransfer(); d.setData('text/plain', t); document.querySelector('.cm-content').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })) }, sol)
await p.locator('.faixa .bt', { hasText: 'Rodar' }).click(); await p.waitForTimeout(3500); await p.locator('.acao .forte').click(); await p.waitForFunction(() => /Certo/.test(document.querySelector('.res')?.textContent), null, { timeout: 25000 }); ok('Alloy conferida', true); await foto('alloy')
await p.reload(); await p.waitForSelector('.cm-line'); await p.waitForTimeout(800); ok('código guardado', (await p.textContent('.cm-content')).includes(sol.trim().split('\n').at(-1).trim()))
await p.goto(B + '/lab/kubernetes-deployments'); await p.waitForTimeout(600)
await p.setViewportSize({ width: 375, height: 812 }); for (const [n, u] of [['casa', '/'], ['lab', '/lab/python']]) { await p.goto(B + u); await p.waitForSelector(n === 'casa' ? '.linha' : '.guia h2'); await p.waitForTimeout(700); ok('375 ' + n, (await p.evaluate(() => document.documentElement.scrollWidth)) <= 375); await foto('375-' + n) }
await p.locator('.abas button').nth(1).click(); await p.waitForTimeout(900); await foto('375-codigo')
console.log('erros:', er.filter((e) => !/401/.test(e))); await b.close()
