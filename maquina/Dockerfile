# Máquina de treino: sem internet, com raiz só para leitura e o que o aluno muda guardado em memória (some ao zerar).
ARG BASE=public.ecr.aws/docker/library/node:22-bookworm-slim
FROM ${BASE}
RUN apt-get update && apt-get install -y --no-install-recommends bash gawk sed grep procps psmisc sysstat iproute2 iputils-ping sudo less nano vim-tiny tree file findutils bc jq git sqlite3 python3 python3-pip python3-venv gcc libc6-dev make golang-go man-db tini locales ca-certificates cron acl \
 && sed -i 's/# pt_BR.UTF-8/pt_BR.UTF-8/' /etc/locale.gen && locale-gen \
 && pip3 install --break-system-packages --no-cache-dir alloy-language==1.2.2 \
 && rm -rf /var/lib/apt/lists/* /var/cache/apt/* /root/.cache /usr/share/doc
WORKDIR /opt/agente
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund && rm -rf /root/.npm
COPY agente.mjs ponte.py entrada.sh bashrc ./
COPY apt /usr/local/bin/apt
RUN chmod +x /usr/local/bin/apt && ln -s apt /usr/local/bin/apt-get
RUN cp /usr/bin/tini /usr/local/bin/init && chmod +x entrada.sh && python3 -m compileall -q /usr/local/lib/python3*/dist-packages >/dev/null 2>&1; \
    mkdir -p /opt/base && cp -a /etc /opt/base/etc && cp -a /var /opt/base/var && mkdir /cache && GOCACHE=/cache/go go build -o /dev/null std 2>/dev/null; chmod -R a+rX /cache
ENV LANG=pt_BR.UTF-8 TERM=xterm-256color
ENTRYPOINT ["/usr/local/bin/init","--","/opt/agente/entrada.sh"]
