/*
  Pasa axe por todas las páginas del build, en los dos temas y con los
  <details> abiertos, y falla con cualquier infracción. Solo para el CI
  (ver .github/workflows/ci.yml):

    HERRAMIENTAS=<carpeta con axe-core y puppeteer-core> node ci/axe.mjs <url>
*/
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { rutas } = require('./rutas.cjs');
const instaladas = createRequire(join(process.env.HERRAMIENTAS, 'package.json'));
const puppeteer = instaladas('puppeteer-core');
const axe = instaladas('axe-core');

const base = process.argv[2] ?? 'http://localhost:4173';
// La última no existe: comprueba también la página 404.
const paginas = [...rutas(), '/pagina-que-no-existe/'];

const navegador = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
});
let infracciones = 0;

try {
  for (const tema of ['oscuro', 'claro']) {
    for (const ruta of paginas) {
      const pagina = await navegador.newPage();
      const errores = [];
      pagina.on('pageerror', (e) => errores.push(`excepción: ${e.message}`));
      pagina.on('console', (m) => errores.push(`consola (${m.type()}): ${m.text()}`));
      pagina.on('requestfailed', (p) => errores.push(`petición fallida: ${p.url()}`));
      pagina.on('response', (r) => r.status() >= 400 && errores.push(`${r.status()}: ${r.url()}`));
      // Sin animaciones: a medio aparecer, el contraste se mediría mal.
      await pagina.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      // El script en línea de index.html lee esta clave antes de pintar.
      await pagina.evaluateOnNewDocument((t) => localStorage.setItem('tema', t), tema);
      const respuesta = await pagina.goto(new URL(ruta, base).href, {
        waitUntil: 'networkidle0',
        timeout: 60_000,
      });
      const servido = await respuesta.text();
      // Si Angular deja la página sin título, es un fallo: se informa y se
      // sigue con las demás.
      const conTitulo = await pagina
        .waitForSelector('main h1', { timeout: 10_000 })
        .then(() => true, () => false);
      if (!conTitulo) {
        infracciones++;
        const principal = await pagina
          .$eval('main', (m) => m.outerHTML)
          .catch(() => '(no hay <main>)');
        console.log(`FALLA  ${tema}  ${ruta}\n  - No hay <h1> dentro de <main> en el navegador.`);
        console.log(
          [
            `URL final: ${pagina.url()}`,
            `<h1> en el HTML servido: ${servido.includes('<h1') ? 'sí' : 'no'}`,
            ...errores,
            principal.slice(0, 4000),
          ]
            .map((l) => `    ${l}`)
            .join('\n'),
        );
        await pagina.close();
        continue;
      }
      // axe no mira lo que está plegado: se abren todos los <details> y se
      // espera a que acaben sus transiciones, para medir el estado final.
      const desplegables = await pagina.evaluate(async () => {
        const todos = [...document.querySelectorAll('details')];
        for (const d of todos) d.open = true;
        // Solo las transiciones: una animación sin fin no terminaría nunca.
        const enCurso = document.getAnimations().filter((a) => a instanceof CSSTransition);
        await Promise.all(enCurso.map((a) => a.finished.catch(() => {})));
        return { total: todos.length, abiertos: todos.filter((d) => d.open).length };
      });
      await pagina.addScriptTag({ content: axe.source });
      const { violations } = await pagina.evaluate(() => window.axe.run(document));
      await pagina.close();

      // Si alguno se ha vuelto a cerrar, su contenido se ha quedado sin analizar.
      const cerrados = desplegables.total - desplegables.abiertos;
      const nota = desplegables.total
        ? `  (<details> abiertos: ${desplegables.abiertos} de ${desplegables.total})`
        : '';
      console.log(`${violations.length || cerrados ? 'FALLA' : 'bien '}  ${tema}  ${ruta}${nota}`);
      if (cerrados) {
        infracciones++;
        console.log(`  - ${cerrados} <details> no se han quedado abiertos: sin analizar.`);
      }
      for (const v of violations) {
        infracciones++;
        console.log(`  - ${v.id} (${v.impact}): ${v.help}\n    ${v.helpUrl}`);
        for (const nodo of v.nodes) {
          console.log(`    ${nodo.target.join(' ')}\n      ${nodo.failureSummary}`);
        }
      }
    }
  }
} finally {
  await navegador.close();
}

console.log(`\n${paginas.length} páginas en 2 temas: ${infracciones} infracciones.`);
process.exitCode = infracciones ? 1 : 0;
