#!/bin/bash
# Escreve a rota do Traefik do GIRUS original. O GIRUS não tem login: quem protege é a senha do Traefik,
# a mesma do Portal (Acessos, GIRUS). Uso: HASH='usuario:$2y$...' bash rota.sh
set -euo pipefail
: "${HASH:?}"
F=/etc/easypanel/traefik/config/zz-girus.yaml
[ -f "$F" ] && cp "$F" /root/zz-girus.antes.yaml
umask 077
cat > "$F" <<Y
# 25/12/2026: GIRUS original (cluster Kind girus, /opt/girus-original). DNS no Registro.br: A dev-container.sysresearch.com.br -> 77.216.203.35
http:
  middlewares:
    girus-senha: { basicAuth: { users: ['$HASH'], removeHeader: true, realm: GIRUS } }
    girus-tentativas: { rateLimit: { average: 50, period: 1s, burst: 150 } }
  routers:
    https-girus: { rule: "Host(\`dev-container.sysresearch.com.br\`) || Host(\`girus.77-216-203-35.sslip.io\`)", service: girus, entryPoints: [https], priority: 100, middlewares: [girus-tentativas, girus-senha], tls: { certResolver: letsencrypt } }
    http-girus: { rule: "Host(\`dev-container.sysresearch.com.br\`) || Host(\`girus.77-216-203-35.sslip.io\`)", service: girus, entryPoints: [http], priority: 100, middlewares: [redirect-to-https@file] }
  services:
    girus: { loadBalancer: { passHostHeader: true, servers: [ { url: "http://girus-porta:8080/" } ] } }
Y
chmod 600 "$F"
echo rota escrita
