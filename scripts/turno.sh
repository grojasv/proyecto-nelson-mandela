#!/bin/sh
# Un solo navegador, render o batería de pruebas a la vez en este ordenador (poca memoria).
# Uso: scripts/turno.sh <orden...>   Espera su turno y lo suelta al terminar.
L="${TMPDIR:-/tmp}/arquitectura-turno.lock"
until mkdir "$L" 2>/dev/null; do
  p=$(cat "$L/pid" 2>/dev/null); if [ -n "$p" ] && ! kill -0 "$p" 2>/dev/null; then rm -rf "$L"; else sleep 3; fi
done
echo $$ > "$L/pid"; trap 'rm -rf "$L"' EXIT INT TERM
"$@"
