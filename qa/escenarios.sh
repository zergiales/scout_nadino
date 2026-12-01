#!/usr/bin/env bash
pr="$1"; qa="$2"; cd "$pr"; resumen="$RUNNER_TEMP/resumen.txt"; : > "$resumen"
git log -1 --format=%H
for caso in base sin-evento-joti sin-album sin-documento sin-documento-ni-pdf sin-nada listas-vacias listas-ausentes parrafos-vacios entradillas \
  roto-pdf roto-ruta titulo-vacio pdf-borrado-enlazado-por-md 'fichero-espacio-%20' fichero-parentesis fichero-tilde fichero-tilde-codificada; do
  git checkout -q -- . && git clean -qfd frontend/src frontend/public
  echo "################ $caso"
  python3 "$qa/mutar.py" "$caso" || { echo "$caso MUTACION-FALLIDA" >> "$resumen"; continue; }
  git status --short
  if (cd frontend && npm test -- --run > "$RUNNER_TEMP/t.log" 2>&1); then t=verde; else t=ROJO; grep -E "✗|×|FAIL|AssertionError|^ *[-+] |no existe|formato|sin enlace|Tests " "$RUNNER_TEMP/t.log" | head -30; fi
  grep -E "Tests +[0-9]" "$RUNNER_TEMP/t.log"
  if (cd frontend && npm run build > "$RUNNER_TEMP/b.log" 2>&1); then b=ok; n=$(find frontend/dist/analog/public -name index.html -not -path '*backoffice*' | wc -l); else b=FALLA; n=0; tail -20 "$RUNNER_TEMP/b.log"; fi
  echo "RESUMEN $caso tests=$t build=$b paginas=$n" | tee -a "$resumen"
  case "$caso" in base|entradillas|sin-nada|listas-vacias)
    (cd frontend && { npm run preview -- --port 4173 --strictPort > "$RUNNER_TEMP/p.log" 2>&1 & echo $! > "$RUNNER_TEMP/p.pid"; })
    curl -s --fail --retry 30 --retry-delay 1 --retry-connrefused -o /dev/null http://localhost:4173/
    HERRAMIENTAS="$RUNNER_TEMP/a11y" node "$qa/navegar.cjs" "$caso" http://localhost:4173 2>&1 | tee -a "$resumen"
    pkill -f "vite preview"; sleep 2 ;;
  esac
done
echo "================ RESUMEN"; cat "$resumen"
