import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { EditorState } from '@codemirror/state'
import { EditorView, drawSelection, highlightActiveLine, keymap, lineNumbers } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { HighlightStyle, StreamLanguage, bracketMatching, indentOnInput, indentUnit, syntaxHighlighting } from '@codemirror/language'
import { javascript } from '@codemirror/lang-javascript'
import { python } from '@codemirror/lang-python'
import { cpp } from '@codemirror/lang-cpp'
import { sql } from '@codemirror/lang-sql'
import { go } from '@codemirror/legacy-modes/mode/go'
import { tags as T } from '@lezer/highlight'

const raiz = document.getElementById('app')
const el = (t, a = {}, ...f) => { const e = document.createElement(t); for (const [k, v] of Object.entries(a)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v); e.append(...f.flat().filter((x) => x != null && x !== false)); return e }
const api = async (rota, corpo) => {
  const r = await fetch('/api/' + rota, corpo ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) } : {}).catch(() => { throw new Error('Sem conexão com o servidor') })
  const j = await r.json().catch(() => ({})); if (r.status === 401 && rota !== 'entrar') { fechar(); telaEntrar(); throw new Error('Entre para continuar') } if (!r.ok) throw new Error(j.erro || 'Algo falhou'); return j
}
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
/** Texto dos roteiros: escapa tudo e só devolve negrito, código e endereços https. */
const rico = (s) => esc(s).replace(/&lt;code&gt;([\s\S]*?)&lt;\/code&gt;/g, '`$1`').split(/(`[^`]+`)/).map((p) => p.startsWith('`') && p.length > 2 ? `<code>${p.slice(1, -1)}</code>` : p.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/https:\/\/[\w./#?=&;%-]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`)).join('')
let labs = [], prog = {}, fechar = () => {}
const feitas = (l) => Object.keys(prog[l.id]?.feitas ?? {}).length
const ir = (u) => { history_(u); rota() }, history_ = (u) => window.history.pushState(null, '', u)
const link = (u, a, ...f) => el('a', { href: u, ...a, onclick: (e) => { if (e.metaKey || e.ctrlKey || e.button) return; e.preventDefault(); ir(u) } }, ...f)
const marca = () => link('/', { class: 'marca' }, el('img', { src: '/icone.svg', alt: '' }), 'GIRUS')

function telaEntrar() {
  document.title = 'Entrar no GIRUS'
  const aviso = el('p', { class: 'aviso', role: 'alert' }), senha = el('input', { class: 'campo', type: 'password', name: 'senha', autocomplete: 'current-password', required: true, 'aria-label': 'Senha', placeholder: 'Senha' }), bt = el('button', { class: 'bt forte' }, 'Entrar')
  raiz.replaceChildren(el('main', { class: 'entrar' }, el('section', { class: 'lado' }, el('div', { class: 'marca', style: 'display:flex;gap:10px;align-items:center;font-weight:700;font-size:20px' }, el('img', { src: '/icone.svg', alt: '', width: 34 }), 'GIRUS'),
    el('div', {}, el('h1', {}, 'Aprender fazendo, com um terminal de verdade'), el('p', {}, 'Laboratórios de Linux e Git, seis linguagens e a Alloy inteira. Cada tarefa é conferida na hora.')),
    el('p', { style: 'font-size:14px', html: 'Baseado no <a href="https://github.com/badtuxx/girus-cli" rel="noopener">GIRUS da LINUXtips</a>, licença GPL-3.0.' })),
  el('form', { onsubmit: async (e) => { e.preventDefault(); bt.disabled = true; aviso.textContent = ''; try { await api('entrar', { senha: senha.value }); await comecar() } catch (x) { aviso.textContent = x.message; senha.select() } bt.disabled = false } }, el('h2', {}, 'Entrar'), senha, bt, aviso)))
  senha.focus()
}

let filtro = { q: '', area: '' }
function telaCasa() {
  document.title = 'GIRUS, laboratórios práticos'
  const areas = [...new Set(labs.map((l) => l.area))], total = labs.reduce((s, l) => s + l.tarefas.length, 0), ok = labs.reduce((s, l) => s + feitas(l), 0)
  const ult = Object.entries(prog).filter(([, p]) => p.em).sort((a, b) => b[1].em.localeCompare(a[1].em)).map(([id]) => labs.find((l) => l.id === id)).find((l) => l && feitas(l) < l.tarefas.length)
  const lista = el('div'), limpo = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const pintar = () => {
    const ver = labs.filter((l) => (!filtro.area || l.area === filtro.area) && limpo(`${l.titulo} ${l.descricao} ${l.area} ${l.tarefas.map((t) => t.nome).join(' ')}`).includes(limpo(filtro.q.trim())))
    lista.replaceChildren(...areas.filter((a) => ver.some((l) => l.area === a)).map((a) => { const ls = ver.filter((l) => l.area === a); return el('section', { class: 'area' }, el('h2', {}, a, el('small', {}, ls.length === 1 ? '1 laboratório' : `${ls.length} laboratórios`)), ...ls.map((l) => { const f = feitas(l), n = l.tarefas.length
      return link('/lab/' + l.id, { class: 'linha' }, el('div', {}, el('h3', {}, l.titulo, !l.roda && el('span', { class: 'so' }, 'só leitura aqui')), el('p', {}, l.descricao)), el('span', { class: 'n' }, l.duracao), el('div', {}, el('small', {}, `${f} de ${n}`), el('div', { class: 'barra' }, el('i', { style: `width:${(100 * f) / n}%` })))) })) }), ver.length ? '' : el('p', { class: 'vazio' }, 'Nenhum laboratório com essa busca.'))
    for (const b of filtros.querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.a === filtro.area)
  }
  const filtros = el('div', { class: 'filtros' }, el('input', { type: 'search', placeholder: 'Buscar assunto', 'aria-label': 'Buscar', value: filtro.q, oninput: (e) => { filtro.q = e.target.value; pintar() } }), ...['', ...areas].map((a) => el('button', { class: 'bt', 'data-a': a, onclick: () => { filtro.area = a; pintar() } }, a || 'Todos')))
  raiz.replaceChildren(el('header', { class: 'topo' }, marca(), el('span', { class: 'vao' }), el('button', { class: 'bt', onclick: async () => { await api('sair', {}); telaEntrar() } }, 'Sair')),
    el('main', { class: 'casa' }, el('h1', {}, 'O que você vai praticar hoje?'), el('p', { class: 'resumo' }, `${labs.length} laboratórios e ${total} tarefas. Você já concluiu ${ok}.`),
      ult && el('div', { class: 'seguir' }, el('div', {}, el('small', {}, 'Continue de onde parou'), el('h2', {}, ult.titulo)), link('/lab/' + ult.id, { class: 'bt' }, 'Continuar')), filtros, lista,
      el('p', { class: 'rodape', html: 'Os roteiros de Linux, Docker, Kubernetes, AWS e Terraform são do <a href="https://github.com/badtuxx/girus-cli" target="_blank" rel="noopener">GIRUS, da LINUXtips</a>. Os de Docker, Kubernetes e nuvem ficam só para leitura neste servidor; para praticar, instale o GIRUS no seu computador. Este programa segue a <a href="/LICENSE.txt">GPL-3.0</a>.' })))
  pintar()
}

const ALLOY = { palavras: new Set('given otherwise orgiven each in loop while action yield blueprint extends record enum steady adopt from as monitor handle ensure raise match when out ask assert is not and or stop skip async await stream self super with global defer lazy'.split(' ')), certas: new Set('yes no void'.split(' ')) }
const alloy = StreamLanguage.define({ startState: () => ({ tres: false }), token(s, e) {
  if (e.tres) { while (!s.eol()) if (s.match('"""')) { e.tres = false; break } else s.next(); return 'string' }
  if (s.eatSpace()) return null; if (s.match('"""')) { e.tres = true; return 'string' } if (s.match('//')) { s.skipToEnd(); return 'comment' }
  if (s.match(/^"(?:[^"\\]|\\.)*"?/) || s.match(/^'(?:[^'\\]|\\.)*'?/)) return 'string'; if (s.match(/^\d[\d_.]*/)) return 'number'
  const p = s.match(/^[\p{L}_]\w*/u); if (p) return ALLOY.palavras.has(p[0]) ? 'keyword' : ALLOY.certas.has(p[0]) ? 'atom' : s.peek() === '(' ? 'def' : null
  s.next(); return null }, languageData: { commentTokens: { line: '//' } } })
const LINGUA = { alloy, python: python(), javascript: javascript(), typescript: javascript({ typescript: true }), c: cpp(), go: StreamLanguage.define(go), sql: sql() }
const cores = HighlightStyle.define([{ tag: [T.keyword, T.modifier, T.controlKeyword], color: '#ffb84d' }, { tag: [T.string, T.special(T.string)], color: '#9fd8a8' }, { tag: [T.number, T.bool, T.atom, T.null], color: '#f3a08b' }, { tag: T.comment, color: '#7d958a' }, { tag: [T.function(T.variableName), T.definition(T.variableName), T.function(T.definition(T.variableName))], color: '#8fc7f0' }, { tag: [T.typeName, T.className], color: '#d5b8f2' }])
const tema = EditorView.theme({ '&': { backgroundColor: '#0f1a16', color: '#dcebe2' }, '.cm-scroller': { fontFamily: 'Mono, monospace' }, '.cm-content': { caretColor: '#ffb84d', paddingBlock: '12px' }, '.cm-cursor': { borderLeftColor: '#ffb84d' }, '.cm-gutters': { backgroundColor: '#0f1a16', color: '#5d756a', border: 0 }, '.cm-activeLine,.cm-activeLineGutter': { backgroundColor: '#16241f' }, '&.cm-focused>.cm-scroller>.cm-selectionLayer .cm-selectionBackground,.cm-selectionBackground': { backgroundColor: '#2f5346' } }, { dark: true })

function perguntar(titulo, texto, sim) { return new Promise((r) => { const d = el('dialog', { onclose: () => { r(d.returnValue === 'sim'); d.remove() } }, el('form', { method: 'dialog' }, el('h2', { style: 'font-size:21px' }, titulo), el('p', { style: 'margin:12px 0 22px' }, texto), el('div', { class: 'acao' }, el('button', { class: 'bt', value: 'nao' }, 'Cancelar'), el('button', { class: 'bt forte', value: 'sim' }, sim)))); document.body.append(d); d.showModal() }) }

async function telaLab(id) {
  const l = await api('lab', { lab: id }), codigo = !!l.lingua; document.title = `${l.titulo}, GIRUS`
  let vivo = true, n = Number(new URLSearchParams(location.search).get('tarefa')) - 1
  if (!(n >= 0 && n < l.tarefas.length)) { n = l.tarefas.findIndex((_, i) => !prog[id]?.feitas?.[i]); if (n < 0) n = 0 }
  const guia = el('section', { class: 'guia' }), obra = el('section', { class: 'obra' + (codigo ? ' codigo' : '') }), mesa = el('div', { class: 'mesa' + (l.roda ? '' : ' sem'), 'data-aba': 'guia' })
  const abas = el('div', { class: 'abas' }, ...[['guia', 'Roteiro'], ['obra', codigo ? 'Código' : 'Terminal']].map(([k, r]) => el('button', { 'aria-pressed': k === 'guia', 'data-k': k, onclick: () => aba(k) }, r)))
  const aba = (k) => { mesa.dataset.aba = k; for (const b of abas.children) b.setAttribute('aria-pressed', b.dataset.k === k); caber() }
  // terminal
  let ws, term, fit, espera
  const estado = el('span', {}, 'Conectando')
  const caber = () => { if (!term || !tela.offsetWidth) return; fit.fit(); if (ws?.readyState === 1) ws.send(JSON.stringify({ linhas: term.rows, colunas: term.cols })) }
  const ligar = () => { clearTimeout(espera); ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/terminal`); ws.binaryType = 'arraybuffer'; ws.onopen = () => { estado.textContent = 'Terminal ligado'; caber() }; ws.onmessage = (e) => term.write(new Uint8Array(e.data)); ws.onclose = () => { if (!vivo) return; estado.textContent = 'Reconectando'; espera = setTimeout(() => { term.reset(); ligar() }, 2500) } }
  const digitar = (t) => { if (ws?.readyState === 1) { ws.send(new TextEncoder().encode(t)); aba('obra'); term.focus() } }
  const zerar = el('button', { class: 'bt', onclick: async () => { if (!await perguntar('Zerar a máquina de treino?', 'Os arquivos criados no terminal somem e tudo volta ao começo. Seu progresso e o código do editor continuam guardados.', 'Zerar')) return; estado.textContent = 'Zerando'; await api('zerar', {}).catch((e) => { estado.textContent = e.message }) } }, 'Zerar máquina')
  const tela = el('div', { class: 'tela' }), faixaTerm = el('div', { class: 'faixa' }, estado, zerar)
  // editor
  let ed, sujo = false, relogio; const nomeArq = el('span'), saida = (t) => term.write('\r\n' + t.replace(/\r?\n/g, '\r\n') + '\r\n')
  const corpo = () => ({ lab: id, tarefa: n, texto: ed.state.doc.toString() })
  const salvar = async () => { clearTimeout(relogio); if (!sujo) return; sujo = false; await api('salvar', corpo()).catch(() => { sujo = true }) }
  const rodar = el('button', { class: 'bt', onclick: async () => { rodar.disabled = true; try { sujo = false; const r = await api('rodar', corpo()); saida(`\x1b[33m${r.estourou ? 'Parado: passou do tempo.' : 'Resultado'}\x1b[0m\n${r.saida.trimEnd() || '(sem saída)'}`); ws?.readyState === 1 && ws.send(new TextEncoder().encode('\r')) } catch (e) { saida(e.message) } rodar.disabled = false } }, 'Rodar')
  if (codigo) { ed = new EditorView({ parent: null }); obra.append(el('div', { class: 'faixa' }, nomeArq, rodar), el('div', { class: 'edita' }, ed.dom), faixaTerm, tela) } else obra.append(faixaTerm, tela)
  const carregar = (texto) => ed.setState(EditorState.create({ doc: texto, extensions: [lineNumbers(), history(), drawSelection(), highlightActiveLine(), bracketMatching(), indentOnInput(), indentUnit.of(l.lingua === 'go' ? '\t' : ['javascript', 'typescript'].includes(l.lingua) ? '  ' : '    '), EditorView.lineWrapping, keymap.of([{ key: 'Mod-Enter', run: () => (rodar.click(), true) }, { key: 'Mod-s', run: () => (salvar(), true) }, ...defaultKeymap, ...historyKeymap, indentWithTab]), LINGUA[l.lingua], syntaxHighlighting(cores), tema, EditorView.contentAttributes.of({ 'aria-label': 'Editor de código' }), EditorView.updateListener.of((u) => { if (u.docChanged) { sujo = true; clearTimeout(relogio); relogio = setTimeout(salvar, 1500) } })] }))

  const bloco = (cmd) => el('div', { class: 'cmd' }, el('pre', {}, el('code', {}, cmd)), el('div', {}, l.roda && !cmd.startsWith('#!') && !/\n.*\n/.test(cmd.startsWith('cat ') ? '' : cmd.match(/^(function|if|for|import|#)/) ? cmd : '') && el('button', { onclick: () => digitar(cmd + '\r') }, 'Rodar no terminal'), el('button', { onclick: (e) => navigator.clipboard.writeText(cmd).then(() => { e.target.textContent = 'Copiado'; setTimeout(() => (e.target.textContent = 'Copiar'), 1500) }) }, 'Copiar')))
  // um passo pode misturar texto, bloco ``` e comando sozinho entre crases
  const passo = (s) => s.split(/(```[\s\S]*?```)/).flatMap((p) => { const c = p.match(/^```\w*\n?([\s\S]*?)```$/); if (c) return [bloco(c[1].trimEnd())]; const t = p.trim(); if (!t) return []; const u = t.match(/^`([^`]+)`$/); if (u) return [bloco(u[1])]; if (/^cat >+ ?\S+ <</.test(t)) return [bloco(t)]; return t.split(/\n(?=`[^`]+`$)/).map((q) => { const v = q.match(/^`([^`]+)`$/); return v ? bloco(v[1]) : el('p', { html: rico(q) }) }) })
  async function mostrar(i) {
    if (ed) await salvar(); n = i; window.history.replaceState(null, '', `/lab/${id}?tarefa=${n + 1}`)
    const t = l.tarefas[n], feita = !!prog[id]?.feitas?.[n], confere = l.roda && (t.prova || t.conferir?.length), res = el('div', { role: 'status' })
    const concluir = () => { prog[id] ??= { feitas: {} }; prog[id].feitas[n] ??= new Date().toISOString(); prog[id].em = new Date().toISOString(); nav.children[n].classList.add('ok') }
    const seguir = () => n < l.tarefas.length - 1 ? el('button', { class: 'bt', onclick: () => mostrar(n + 1) }, 'Próxima tarefa') : link('/', { class: 'bt' }, 'Voltar aos laboratórios')
    const bt = el('button', { class: 'bt forte', onclick: async () => { bt.disabled = true; bt.textContent = confere ? 'Conferindo' : 'Marcando'; try {
      if (!confere) { await api('marcar', { lab: id, tarefa: n }); concluir(); res.replaceChildren(el('div', { class: 'res' }, el('b', {}, 'Marcada como concluída.'))) } else {
        const r = await api('conferir', codigo ? corpo() : { lab: id, tarefa: n }); sujo = false; if (r.ok) concluir(); aba('guia')
        res.replaceChildren(el('div', { class: 'res' + (r.ok ? '' : ' nao') }, el('b', {}, r.ok ? 'Certo! Tarefa concluída.' : 'Ainda não.'), !r.ok && el('ul', { style: 'padding-left:18px' }, r.itens.filter((x) => !x.ok).map((x) => el('li', {}, x.erro, x.saida.trim() && el('pre', {}, x.saida.trim()))))))
      } } catch (e) { res.replaceChildren(el('div', { class: 'res nao' }, e.message)) } bt.disabled = false; bt.textContent = confere ? 'Conferir' : 'Marcar como feita'; res.scrollIntoView({ block: 'nearest' }) } }, confere ? 'Conferir' : 'Marcar como feita')
    const nav = el('nav', { class: 'passo-nav', 'aria-label': 'Tarefas' }, l.tarefas.map((x, k) => el('button', { class: prog[id]?.feitas?.[k] ? 'ok' : '', title: x.nome, 'aria-label': `Tarefa ${k + 1}: ${x.nome}`, 'aria-current': k === n ? 'step' : null, onclick: () => mostrar(k) }, k + 1)))
    const sol = t.temSolucao && el('button', { class: 'bt', onclick: async () => { if (!feita && !await perguntar('Ver uma solução?', 'Tente mais um pouco antes. A solução aparece no roteiro e não apaga o seu código.', 'Mostrar')) return; const r = await api('solucao', { lab: id, tarefa: n }); sol.remove(); res.after(el('div', {}, el('p', {}, 'Uma solução possível:'), el('div', { class: 'cmd' }, el('pre', {}, el('code', {}, r.solucao))))) } }, 'Ver solução')
    guia.replaceChildren(nav, el('h2', {}, t.nome), ...[
      t.descricao && el('p', { class: 'des', html: rico(t.descricao) }), t.texto && el('p', { html: rico(t.texto) }), t.tipo === 'leitura' && el('p', {}, 'Leia a aula no editor, mude o que quiser e aperte Rodar. Nada do que você escrever aqui estraga o original.'),
      ...(t.passos ?? []).flatMap(passo), t.prova && l.lingua !== 'sql' && el('div', {}, el('p', {}, 'O que será conferido:'), el('div', { class: 'cmd prova' }, el('pre', {}, el('code', {}, t.prova.trim())))),
      ...(t.dicas ?? []).map((d) => el('aside', { class: 'dica ' + d.tipo }, el('strong', {}, d.titulo), el('p', { html: rico(d.texto) }))),
      l.video && n === 0 && el('p', { html: `Vídeo de apoio: ${rico(l.video)}` }), !l.roda && el('p', { class: 'des' }, 'Este laboratório precisa de Docker, Kubernetes ou AWS. Aqui ele serve de leitura; para praticar, use o GIRUS no seu computador.'),
      el('div', { class: 'acao' }, bt, sol, codigo && el('button', { class: 'bt', onclick: async () => { if (await perguntar('Voltar ao começo?', 'O código desta tarefa volta ao texto original.', 'Voltar')) { carregar(t.inicio); sujo = true; salvar() } } }, 'Texto original'), seguir()), res].filter(Boolean))
    guia.scrollTop = 0
    if (ed) { nomeArq.textContent = t.arquivo; const r = await api('abrir', { lab: id, tarefa: n }); if (n === i) { carregar(r.texto); sujo = false } }
  }
  const div = el('div', { class: 'divisa', role: 'separator', 'aria-orientation': 'vertical', 'aria-label': 'Largura do roteiro', onpointerdown: (e) => { div.setPointerCapture(e.pointerId); div.onpointermove = (m) => { mesa.style.setProperty('--esq', `${Math.min(70, Math.max(25, (100 * m.clientX) / innerWidth))}%`); caber() }; div.onpointerup = () => (div.onpointermove = null) } })
  mesa.append(...(l.roda ? [abas, guia, div, obra] : [guia]))
  raiz.replaceChildren(el('div', { class: 'lab' }, el('header', { class: 'topo' }, marca(), el('h1', {}, l.titulo), el('span', { class: 'vao' }), el('span', { class: 'some', style: 'color:var(--suave);font-size:14px;white-space:nowrap' }, l.area), link('/', { class: 'bt' }, 'Sair do laboratório')), mesa))
  if (l.roda) { await document.fonts.load('14px Mono'); term = new Terminal({ fontFamily: 'Mono, monospace', fontSize: 14, cursorBlink: true, scrollback: 3000, theme: { background: '#0f1a16', foreground: '#dcebe2', cursor: '#ffb84d', selectionBackground: '#2f5346', green: '#9fd8a8', yellow: '#ffb84d', blue: '#8fc7f0', red: '#f3a08b' } }); fit = new FitAddon(); term.loadAddon(fit); term.open(tela); term.onData((d) => ws?.readyState === 1 && ws.send(new TextEncoder().encode(d))); ligar(); caber() }
  const ob = new ResizeObserver(caber); ob.observe(tela)
  fechar = () => { vivo = false; if (ed) salvar(); clearTimeout(espera); ws?.close(); term?.dispose(); ed?.destroy(); ob.disconnect(); fechar = () => {} }
  await mostrar(n)
}
async function rota() {
  fechar(); const m = location.pathname.match(/^\/lab\/([\w-]+)$/)
  try { if (m) await telaLab(m[1]); else if (location.pathname === '/') { prog = await api('progresso'); telaCasa(); scrollTo(0, 0) } else raiz.replaceChildren(el('main', { class: 'casa' }, el('h1', {}, 'Esta página não existe'), el('p', { class: 'resumo' }, 'O endereço mudou ou foi digitado errado.'), link('/', { class: 'bt forte' }, 'Ver os laboratórios'))) } catch (e) { if (e.message !== 'Entre para continuar') raiz.replaceChildren(el('main', { class: 'casa' }, el('h1', {}, 'Não deu para abrir'), el('p', { class: 'resumo' }, e.message), link('/', { class: 'bt forte' }, 'Ver os laboratórios'))) }
}
async function comecar() { [labs, prog] = await Promise.all([api('laboratorios'), api('progresso')]); await rota() }
addEventListener('popstate', rota); addEventListener('beforeunload', () => fechar())
comecar().catch((e) => { if (e.message !== 'Entre para continuar') telaEntrar() })
