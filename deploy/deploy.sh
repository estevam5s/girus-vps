#!/bin/bash
# Monta as duas imagens no Mac, envia e troca os contêineres na VPS. Uso: ./deploy/deploy.sh [painel|maquina]
# Rode de uma cópia fora do HD (exFAT). Precisa do Docker e da chave SSH.
set -euo pipefail; cd "$(dirname "$0")/.."; SO=${1:-tudo}
V=(ssh -i ~/.ssh/nexodesk-vps -o BatchMode=yes root@77.216.203.35)
find . -name '._*' -not -path '*/node_modules/*' -delete
IMG=(); [ "$SO" = maquina ] || { (cd web && npm i --no-audit --no-fund --silent && npm run -s montar); docker buildx build -q --pull=false --platform linux/amd64 -t girus-painel:1 --load web; IMG+=(girus-painel:1); }
[ "$SO" = painel ] || { docker buildx build -q --pull=false --platform linux/amd64 -t girus-maquina:1 --load maquina; IMG+=(girus-maquina:1); }
docker save "${IMG[@]}" | gzip | "${V[@]}" 'gunzip | docker load'
cat deploy/subir-maquina.sh | "${V[@]}" 'mkdir -p /opt/girus/dados && chown 1000:1000 /opt/girus/dados && cat > /opt/girus/subir-maquina.sh'
"${V[@]}" "SO=$SO bash -s" <<'R'
set -e; cd /opt/girus
# primeira vez: gera os segredos e a senha (ela fica em /opt/girus/senha-inicial, só para guardar no cofre)
[ -f .env ] || { umask 077; S=$(openssl rand -base64 15 | tr -d '/+=' | cut -c1-18); echo "$S" > senha-inicial
  docker run --rm -e S="$S" girus-painel:1 node -e "const c=require('crypto'),s=c.randomBytes(16).toString('hex');console.log('AGENTE='+c.randomBytes(32).toString('hex')+'\nSEGREDO='+c.randomBytes(32).toString('hex')+'\nSENHA_HASH='+s+':'+c.scryptSync(process.env.S,s,32).toString('hex'))" > .env; }
# a máquina de treino só recebe a chave do agente, nunca o segredo do painel
grep ^AGENTE= .env > maquina.env; chmod 600 maquina.env
[ "$SO" = painel ] && docker inspect girus-maquina >/dev/null 2>&1 || ENV=/opt/girus/maquina.env bash subir-maquina.sh
docker rm -f girus-painel >/dev/null 2>&1 || true
docker run -d --name girus-painel --restart always --network easypanel --env-file .env --read-only --cap-drop ALL --security-opt no-new-privileges --memory 160m --memory-swap 160m --cpus 0.5 --pids-limit 100 -v /opt/girus/dados:/dados --log-opt max-size=2m girus-painel:1 >/dev/null
docker network connect girus-rede girus-painel; sleep 3; docker exec girus-painel wget -qO- http://127.0.0.1:3000/saude; echo
R
cat deploy/zz-girus.yaml | "${V[@]}" 'cat > /etc/easypanel/traefik/config/zz-girus.yaml'
echo ok
