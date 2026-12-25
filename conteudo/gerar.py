"""Junta os laboratórios em um arquivo só (web/laboratorios.json).
   uv run --no-project --with pyyaml python conteudo/gerar.py <girus-cli> <Alloy>
   Os roteiros do GIRUS são da LINUXtips (GPL-3.0) e entram como estão; só a forma de rodar muda."""
import glob, json, os, re, sys, yaml
girus, alloy = sys.argv[1:3]; aqui = os.path.dirname(os.path.abspath(__file__)); labs = []
AREA = {'linux': 'Linux', 'docker': 'Docker', 'kubernetes': 'Kubernetes', 'aws': 'AWS e Terraform', 'terraform': 'AWS e Terraform'}
for f in sorted(glob.glob(girus + '/internal/templates/manifests/lab_*.yaml')):
    t = yaml.safe_load(open(f))['data']['lab.yaml']
    try: d = yaml.safe_load(t)
    except yaml.YAMLError: d = yaml.safe_load(t.replace('simplesmente "dorme" por', "simplesmente 'dorme' por"))  # aspas sem escape no original
    tipo = re.search(r'lab_\d+_([a-z]+)_', f)[1]
    labs.append(dict(id=d['name'], area=AREA[tipo], origem='girus', titulo=d['title'], descricao=d['description'], duracao=str(d.get('duration', '')).replace('m', ' min'), roda=tipo == 'linux', video=d.get('youtubeVideo'),
        tarefas=[dict(nome=x['name'], descricao=x.get('description', ''), passos=[s if isinstance(s, str) else (s.get('description', '') + ('\n`' + s['command'] + '`' if s.get('command') else '')) for s in x.get('steps') or []],
            dicas=[dict(tipo=p.get('type', 'info'), titulo=p.get('title', ''), texto=p.get('content', '')) for p in x.get('tips') or []],
            conferir=[dict(cmd=v['command'], esperado=str(v.get('expectedOutput', '')), erro=v.get('errorMessage', '')) for v in x.get('validation') or []]) for x in d['tasks']]))
nomes = lambda s: re.sub(r'^\d+-', '', s).replace('-', ' ').capitalize()
aulas = []
for f in sorted(glob.glob(alloy + '/trilha/[0-9]*.al')):
    s = open(f).read(); titulo = re.search(r'//\s+\d+\.\s+(.+)', s)[1].strip()
    aulas.append(dict(nome=titulo, tipo='leitura', arquivo='aula-%s' % os.path.basename(f), inicio=s))
labs.append(dict(id='alloy-trilha', area='Alloy', origem='alloy', titulo='Alloy do zero', descricao='A linguagem inteira em 18 aulas. Cada aula é um programa comentado: leia, mude e rode ali mesmo.', duracao='6 h', roda=True, lingua='alloy', tarefas=aulas))
aprovados = set(json.load(open(aqui + '/alloy-aprovados.json'))) if os.path.exists(aqui + '/alloy-aprovados.json') else None
for m in sorted(glob.glob(alloy + '/exercicios/[0-9]*')):
    ts = []
    for f in sorted(glob.glob(m + '/[0-9]*.al')):
        s = open(f).read(); base = os.path.basename(f); chave = os.path.basename(m) + '/' + base
        h = re.match(r'// Exercicio (\d+) — (.+)\n// Enunciado: ((?:.+\n(?://.*\n)*))', s)
        i = re.search(r'^assert ', s, re.M)
        if not h or not i or (aprovados is not None and chave not in aprovados): continue
        prova = s[i.start():]
        # só vale quando, da primeira conferência em diante, não há mais solução
        if any(re.match(r'(action|blueprint|record|enum|adopt|steady|given|each|loop|monitor|\w+ :=)', l) for l in prova.splitlines()): continue
        enun = re.sub(r'\n//\s*', ' ', h[3]).strip()
        ts.append(dict(nome=h[2].strip(), tipo='codigo', chave=chave, arquivo=base, texto=enun, inicio='// %s\n// %s\n\n' % (h[2].strip(), enun), prova=prova.strip() + '\n', solucao=s[:i.start()].strip() + '\n'))
    if ts: labs.append(dict(id='alloy-' + os.path.basename(m), area='Alloy', origem='alloy', titulo=nomes(os.path.basename(m)), descricao='%d exercícios de Alloy com conferência automática.' % len(ts), duracao='%d min' % (len(ts) * 8), roda=True, lingua='alloy', tarefas=ts))
labs += json.load(open(aqui + '/linguagens.json'))
# os enunciados da Alloy foram escritos sem acento: devolve os acentos ao que aparece na tela (o código não muda)
CERTO = dict(p.split(':') for p in '''variaveis:variáveis variavel:variável esta:está unica:única unico:único numero:número numeros:números codigo:código numericas:numéricas media:média medias:médias contrario:contrário binaria:binária frequencias:frequências basicas:básicas basica:básica formulario:formulário palindromo:palíndromo padrao:padrão ja:já heranca:herança area:área tres:três niveis:níveis instancia:instância estatico:estático estatica:estática nao:não pre:pré logica:lógica logicas:lógicas matematicas:matemáticas estatistica:estatística dispersao:dispersão previsoes:previsões arvore:árvore analise:análise publicavel:publicável varias:várias estavel:estável ha:há distancias:distâncias distancia:distância ate:até permissoes:permissões dependencias:dependências dependencia:dependência importancia:importância memoria:memória subsequencia:subsequência sequencia:sequência sequencias:sequências dicionario:dicionário paragrafo:parágrafo potencia:potência canonica:canônica elastico:elástico relevancia:relevância indice:índice versoes:versões usuario:usuário cartao:cartão vao:vão horario:horário reuniao:reunião mes:mês calendario:calendário tolerancia:tolerância comissao:comissão movel:móvel denuncia:denúncia sessoes:sessões sessao:sessão decisao:decisão ve:vê repositorio:repositório comentario:comentário paginacao:paginação idempotencia:idempotência versao:versão tambem:também historico:histórico atomico:atômico serie:série grafico:gráfico preveja:preveja precisao:precisão abrangencia:abrangência tendencia:tendência regiao:região adversario:adversário suscetiveis:suscetíveis precedencia:precedência deterministico:determinístico botao:botão inalcancaveis:inalcançáveis servicos:serviços servico:serviço necessario:necessário familia:família elegancia:elegância saude:saúde diario:diário extensao:extensão copias:cópias copia:cópia conferencia:conferência milhao:milhão alfanumerico:alfanumérico testavel:testável voce:você perigoso:perigoso avancado:avançado avancada:avançada avancadas:avançadas classicos:clássicos dinamica:dinâmica seguranca:segurança automatos:autômatos padroes:padrões resiliencia:resiliência concorrencia:concorrência pratica:prática persistencia:persistência modulos:módulos modulo:módulo brasil:Brasil oop:OOP api:API sql:SQL nosql:NoSQL etl:ETL kiln:Kiln crucible:Crucible forge:Forge metodo:método metodos:métodos maximo:máximo minimo:mínimo proximo:próximo ultimo:último laco:laço lacos:laços faca:faça simbolos:símbolos simbolo:símbolo utilitarios:utilitários dicionarios:dicionários conteudo:conteúdo conteudos:conteúdos solucoes:soluções fracoes:frações padroes:padrões razao:razão orgao:órgão paises:países'''.split())
def acento(s):
    if not s: return s
    def f(m):
        w = m[0]; b = w.lower(); c = CERTO.get(b) or re.sub(r'coes$', 'ções', re.sub(r'cao$', 'ção', re.sub(r'(?<=.)sao$', 'são', re.sub(r'(?<=.)soes$', 'sões', b))))
        return w if c == b else c[0].upper() + c[1:] if w[0].isupper() and c[0].islower() else c
    s = ''.join(p if i % 2 else re.sub(r'(?<![\w.(])[A-Za-z]+(?![\w(]|\.\w)', f, p) for i, p in enumerate(re.split(r'(`[^`]*`)', s)))
    return s[0].upper() + s[1:]
for l in labs:
    if l['origem'] == 'alloy':
        l['titulo'] = {'Controle fluxo': 'Controle de fluxo', 'Web kiln': 'Web com o Kiln', 'Testes crucible': 'Testes com o Crucible', 'Streams e generators': 'Fluxos e geradores'}.get(l['titulo'], acento(l['titulo']))
        for t in l['tarefas']: t['nome'] = acento(t['nome']); t['texto'] = acento(t.get('texto'))
# seguindo o roteiro até o fim sobra um "sleep 60" de propósito: a conferência olha só o processo que deveria ter sido encerrado
for l in labs:
    for t in l['tarefas']:
        for c in t.get('conferir') or []:
            if c['cmd'] == "ps aux | grep -v grep | grep -q sleep || echo 'ok'": c['cmd'] = "pgrep -xf 'sleep 300' >/dev/null || echo 'ok'"
json.dump(labs, open(aqui + '/../web/laboratorios.json', 'w'), ensure_ascii=False)
print(len(labs), 'laboratórios,', sum(len(l['tarefas']) for l in labs), 'tarefas')
