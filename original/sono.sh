#!/bin/bash
# Adormece (docker pause) o cluster do GIRUS depois de 20 min sem uso e acorda quando a porta anota uma visita.
D=/opt/girus-original/estado; mkdir -p "$D"; [ -f "$D/uso" ] || touch "$D/uso"
C=girus-control-plane; LIMITE=${LIMITE:-1200}
est() { docker inspect -f '{{.State.Status}}' $C 2>/dev/null; }
ultimo=
while sleep 1; do
  parado=$(( $(date +%s) - $(stat -c %Y "$D/uso") ))
  if [ -f "$D/dormindo" ]; then
    [ "$parado" -lt 10 ] && { [ "$(est)" = paused ] && docker unpause $C >/dev/null; rm -f "$D/dormindo"; echo acordou; }
  elif [ "$parado" -gt "$LIMITE" ] && [ "$(est)" = running ]; then
    touch "$D/dormindo"; docker pause $C >/dev/null && echo dormiu
  else sleep 4; fi
done
