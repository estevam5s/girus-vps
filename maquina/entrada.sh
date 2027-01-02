#!/bin/bash
export HOME=/root USER=root
# /etc, /var, /home e /root são memória: a cada partida voltam ao original
cp -a /opt/base/etc/. /etc/ 2>/dev/null; cp -a /opt/base/var/. /var/ 2>/dev/null
cat /opt/agente/bashrc > /root/.bashrc; cat /opt/agente/bashrc > /etc/skel/.bashrc; mkdir -p /root/lab
git config --global user.name Aluno; git config --global user.email aluno@girus.local; git config --global init.defaultBranch main
exec node --max-old-space-size=48 /opt/agente/agente.mjs
