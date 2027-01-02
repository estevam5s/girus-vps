#!/bin/bash
# Roda na VPS, de dentro de /opt/girus-original (porta.mjs e sono.sh ao lado).
set -euo pipefail
cd /opt/girus-original; chmod 755 sono.sh; chmod 644 porta.mjs; mkdir -p estado; touch estado/uso; chown -R 1000:1000 estado
cat > /etc/systemd/system/girus-sono.service <<S
[Unit]
Description=Adormece o cluster do GIRUS quando ninguem usa
After=docker.service
[Service]
ExecStart=/opt/girus-original/sono.sh
Restart=always
[Install]
WantedBy=multi-user.target
S
docker rename girus-porta girus-porta-antiga 2>/dev/null || true; docker stop girus-porta-antiga >/dev/null 2>&1 || true
docker rm -f girus-porta >/dev/null 2>&1 || true
docker create --name girus-porta --restart unless-stopped --user 1000:1000 --read-only --cap-drop ALL --security-opt no-new-privileges -m 64m --network easypanel \
  -v /opt/girus-original/porta.mjs:/porta.mjs:ro -v /opt/girus-original/estado:/estado node:24-slim node --max-old-space-size=32 /porta.mjs >/dev/null
docker network connect kind girus-porta; docker start girus-porta
systemctl daemon-reload; systemctl enable --now girus-sono; systemctl restart girus-sono
