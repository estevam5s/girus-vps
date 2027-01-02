#!/bin/bash
# Recria a máquina de treino. Sem internet (rede interna), raiz só para leitura, memória e processos com teto.
set -e
docker network inspect girus-rede >/dev/null 2>&1 || docker network create --internal girus-rede >/dev/null
docker rm -f girus-maquina >/dev/null 2>&1 || true
docker run -d --name girus-maquina --hostname girus --restart always --network girus-rede --env-file "${ENV:-/opt/girus/.env}" \
  --read-only --tmpfs /etc:rw,exec,size=8m --tmpfs /var:rw,size=32m --tmpfs /tmp:rw,exec,size=200m --tmpfs /root:rw,exec,size=64m,mode=700 --tmpfs /home:rw,exec,size=16m --tmpfs /run:rw,size=4m \
  --cap-drop ALL --cap-add CHOWN --cap-add DAC_OVERRIDE --cap-add FOWNER --cap-add FSETID --cap-add SETUID --cap-add SETGID --cap-add KILL --cap-add SYS_CHROOT \
  --security-opt no-new-privileges --memory ${MEM:-448m} --memory-swap ${MEM:-448m} --cpus 1 --pids-limit 256 --log-opt max-size=1m girus-maquina:1 >/dev/null
