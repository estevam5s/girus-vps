#!/bin/bash
# GIRUS original (github.com/badtuxx/girus-cli) na VPS, sem nenhuma mudança: a CLI oficial cria o cluster Kind
# "girus" e aplica o backend, o frontend e os laboratórios dela. Aqui só entram o teto de memória e a porta de entrada.
# Rodar na VPS, de madrugada (baixa cerca de 2 GB): bash instalar.sh
set -euo pipefail
GIRUS=v0.6.1 KIND=v0.31.0 KUBECTL=v1.35.0
MEM=${MEM:-1200m}
cd /opt/girus-original 2>/dev/null || { mkdir -p /opt/girus-original; cd /opt/girus-original; }
baixar() { # nome, endereço, sha256
  [ -x "/usr/local/bin/$1" ] && echo "$3  /usr/local/bin/$1" | sha256sum -c --quiet 2>/dev/null && return
  curl -fsSL -o "$1.novo" "$2"; echo "$3  $1.novo" | sha256sum -c --quiet; install -m 755 "$1.novo" "/usr/local/bin/$1"; rm "$1.novo"
}
baixar girus "https://github.com/badtuxx/girus-cli/releases/download/$GIRUS/girus-cli-linux-amd64" 2061b453184c82aa6e86560ca5bca2078166c19ec69f834bf37577208c347ac5
baixar kind "https://github.com/kubernetes-sigs/kind/releases/download/$KIND/kind-linux-amd64" eb244cbafcc157dff60cf68693c14c9a75c4e6e6fedaf9cd71c58117cb93e3fa
baixar kubectl "https://dl.k8s.io/release/$KUBECTL/bin/linux/amd64/kubectl" "$(curl -fsSL https://dl.k8s.io/release/$KUBECTL/bin/linux/amd64/kubectl.sha256)"
# o Kind precisa de mais vigias de arquivo do que o padrão do Ubuntu (kind.sigs.k8s.io, "too many open files")
printf 'fs.inotify.max_user_instances=512\nfs.inotify.max_user_watches=524288\n' > /etc/sysctl.d/60-kind.conf
sysctl -q -p /etc/sysctl.d/60-kind.conf

NO=girus-control-plane
if ! kind get clusters 2>/dev/null | grep -qx girus; then
  # o teto entra assim que o nó nasce, para a criação também respeitar
  ( for _ in $(seq 300); do docker update --memory "$MEM" --memory-swap "$MEM" --cpus 1.5 $NO >/dev/null 2>&1 && break; sleep 1; done ) &
  nice -n 10 girus create cluster --skip-port-forward --skip-browser -v < /dev/null || echo 'a CLI parou no meio; completo com os manifestos dela'
  wait
fi
docker update --memory "$MEM" --memory-swap "$MEM" --cpus 1.5 --restart unless-stopped $NO >/dev/null
# A CLI 0.6.1 às vezes para em "serviceaccounts default already exists" (corrida com o Kubernetes) e não aplica os
# laboratórios. Os mesmos arquivos embutidos nela (internal/templates/manifests, tag v0.6.1) completam; repetir não muda nada.
if [ ! -d manifestos ]; then
  curl -fsSL "https://github.com/badtuxx/girus-cli/archive/refs/tags/$GIRUS.tar.gz" | tar xz --wildcards --strip-components=3 '*/internal/templates/manifests'
  mv manifests manifestos
fi
kubectl --context kind-girus apply -f manifestos/ | grep -v unchanged || true
# o backend só lê os laboratórios quando inicia (a CLI faz o mesmo no fim)
kubectl --context kind-girus -n girus rollout restart deploy girus-backend

# porta de entrada: NodePort no nó e um socat entre a rede do Kind e a do Traefik. O nó NÃO entra na rede easypanel,
# senão os laboratórios (que são privilegiados) alcançariam os bancos e os outros serviços da VPS por dentro.
kubectl --context kind-girus apply -f - <<'Y'
apiVersion: v1
kind: Service
metadata: { name: girus-entrada, namespace: girus }
spec: { type: NodePort, selector: { app: girus-frontend }, ports: [ { port: 80, targetPort: 80, nodePort: 30080 } ] }
Y
docker rm -f girus-porta >/dev/null 2>&1 || true
docker create --name girus-porta --restart unless-stopped --network kind --memory 32m --cap-drop ALL --security-opt no-new-privileges \
  --read-only alpine/socat TCP-LISTEN:8080,fork,reuseaddr TCP:$NO:30080 >/dev/null
docker network connect easypanel girus-porta
docker start girus-porta >/dev/null
kubectl --context kind-girus -n girus wait --for=condition=Available deploy --all --timeout=240s
kubectl --context kind-girus -n girus get pods,configmap -l 'app in (girus-frontend,girus-backend,girus-lab-template)' --no-headers | awk '{print $1}' | sed 's#/.*##' | sort | uniq -c
