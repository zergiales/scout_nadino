#!/usr/bin/env bash
# QA: comprueba que los tests nuevos fallan cuando deben. Desde frontend/.
base="$1"
correr() {
  echo "----- $1"
  npx vitest --run "${@:2}" > /tmp/m.log 2>&1; echo "exit=$?"
  sed 's/\x1b\[[0-9;]*m//g' /tmp/m.log | grep -E '(✗|×|FAIL|Tests |Test Files|AssertionError|Error:)' | head -25
  git checkout -q -- src public; git clean -qfd src public
}
cp src/app/rutas.spec.ts "$base/frontend/src/app/"
echo "----- rutas.spec en Develop sin el cambio (debe fallar)"
(cd "$base/frontend" && npx vitest --run src/app/rutas.spec.ts 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E '(×|FAIL|Tests |joti)' | head; rm src/app/rutas.spec.ts)
git mv src/content/eventos/2026-10-16-joti-2026.md src/content/eventos/joti-2026.md
correr "M1 devolver content/eventos/joti-2026.md" src/app/rutas.spec.ts
git reset -q; git checkout -q -- src; git clean -qfd src
sed -i '0,/{ label: Fechas, name: fechas, widget: string }/{/{ label: Fechas, name: fechas, widget: string }/d}' public/backoffice/config.yml
git diff --stat
correr "M2 quitar un campo de config.yml" src/app/core/services/contenido.spec.ts
sed -i 's/{{ p.titulo }}/Conócenos/' src/app/pages/conocenos.page.ts
correr "M3 titulo escrito a mano en Conócenos" src/app/pages/textos.page.spec.ts
sed -i 's/{{ p.pasos.nota }}/Nota fija/' src/app/pages/preinscripcion.page.ts
correr "M4 nota escrita a mano en Preinscripción" src/app/pages/preinscripcion.page.spec.ts
sed -i "s/{horario}/{horaro}/" src/content/paginas/portada.md
correr "M5 marca mal escrita {horaro}" src/app/core/services/contenido.spec.ts
sed -i "s/{horario}/{hora-reunion}/" src/content/paginas/portada.md
correr "M6 marca mal escrita con guion {hora-reunion}" src/app/core/services/contenido.spec.ts
sed -i "s#](/preinscripcion)#](/preinscripcio)#" src/content/paginas/contacto.md
correr "M7 enlace interno a ruta inexistente"
sed -i "s#](/preinscripcion)#](preinscripcion)#" src/content/paginas/contacto.md
correr "M8 enlace sin barra inicial"
