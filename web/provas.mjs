// Como cada linguagem roda e como a solução é conferida, dentro da máquina de treino.
const BANCO = `CREATE TABLE produtos(id INTEGER PRIMARY KEY,nome TEXT,categoria TEXT,preco INTEGER);CREATE TABLE vendas(id INTEGER PRIMARY KEY,produto_id INTEGER,quantidade INTEGER,dia TEXT);
INSERT INTO produtos VALUES(1,'Tainha','prato',90),(2,'Suco','bebida',12),(3,'Água','bebida',6),(4,'Pudim','sobremesa',15),(5,'Camarão','prato',110);
INSERT INTO vendas VALUES(1,2,2,'2026-12-20'),(2,2,3,'2026-12-21'),(3,1,3,'2026-12-21'),(4,3,1,'2026-12-22');`
const aspas = (t) => `'${t.replace(/'/g, `'\\''`)}'`
const cola = (dir, arq, antes, depois) => `rm -rf ${dir}; mkdir -p ${dir} && { cat <<'FIM_GIRUS'\n${antes}\nFIM_GIRUS\ncat "$ARQ"; cat <<'FIM_GIRUS'\n\n${depois}\nFIM_GIRUS\n} > ${dir}/${arq} && cd ${dir}`
const D = '/tmp/prova'
export const LINGUAS = {
  alloy: { rodar: 'alloy run "$ARQ"', conferir: (p) => `${cola(D, 'prova.al', '', p)} && alloy run prova.al` },
  python: { rodar: 'python3 "$ARQ"', conferir: (p) => `${cola(D, 'prova.py', '', p)} && python3 prova.py` },
  javascript: { rodar: 'node "$ARQ"', conferir: (p) => `${cola(D, 'prova.cjs', "const assert = require('node:assert/strict')", `{\n${p}\n}`)} && node prova.cjs` },
  typescript: { rodar: 'node --experimental-strip-types --no-warnings "$ARQ"', conferir: (p) => `${cola(D, 'prova.mts', "import assert from 'node:assert/strict'", `{\n${p}\n}`)} && node --experimental-strip-types --no-warnings prova.mts` },
  c: { rodar: 'gcc -std=c17 -Wall -Wextra -c "$ARQ" -o /tmp/teste.o && echo "Compilou sem erros. Use Conferir para testar."',
    conferir: (p) => `${cola(D, 'prova.c', '#include <stdio.h>\n#include <stdlib.h>\nstatic void confere(int ok, const char *o) { if (!ok) { printf("Não passou: %s\\n", o); exit(1); } }', p)} && gcc -std=c17 -Wall -fsanitize=undefined prova.c -o prova && ./prova` },
  go: { rodar: 'mkdir -p /tmp/gorun && cp "$ARQ" /tmp/gorun/a.go && cd /tmp/gorun && printf "module treino\\n\\ngo 1.19\\n" > go.mod && gofmt -l . ; go vet . 2>&1 | grep -v "^#\\|function main is undeclared" ; echo "Análise feita. Use Conferir para testar."',
    conferir: (p) => `rm -rf ${D}; mkdir -p ${D} && cp "$ARQ" ${D}/aluno.go && cd ${D} && printf 'module treino\\n\\ngo 1.19\\n' > go.mod && cat > prova.go <<'FIM_GIRUS'\npackage main\n\nimport (\n\t"fmt"\n\t"os"\n)\n\nfunc confere(ok bool, o string) {\n\tif !ok {\n\t\tfmt.Println("Não passou:", o)\n\t\tos.Exit(1)\n\t}\n}\n\n${p}\nfunc main() { prova() }\nFIM_GIRUS\ngo run .` },
  sql: { rodar: `rm -f /tmp/r.db; sqlite3 /tmp/r.db ${aspas(BANCO)} && sqlite3 -box /tmp/r.db < "$ARQ"`,
    conferir: (p) => `rm -f /tmp/r.db; sqlite3 /tmp/r.db ${aspas(BANCO)} && R="$(sqlite3 /tmp/r.db < "$ARQ")" && if [ "$R" = ${aspas(p.trim())} ]; then echo ok; else echo "Sua consulta devolveu:"; echo "$R"; exit 1; fi` },
}
/** o arquivo do aluno chega pela variável ARQ, sem entrar no texto do comando */
export const comArquivo = (nome, cmd) => `ARQ=/root/lab/${nome}; export GOCACHE=/tmp/go; [ -d /tmp/go ] || cp -r /cache/go /tmp/go 2>/dev/null; ${cmd}`
export function bateu(saida, esperado) { const s = saida.trim(), e = esperado.trim(); return e === '' ? true : s === e || s.split('\n').some((l) => l.trim() === e) || (e.length > 3 && s.includes(e)) }
