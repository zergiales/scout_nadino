/*
  Pasa axe por todas las páginas del build, en los dos temas, y falla con
  cualquier infracción. Solo para el CI (ver .github/workflows/ci.yml):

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
      pagina.on('pageerror', (e) => errores.push(e.message));
      pagina.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
      // Sin animaciones: a medio aparecer, el contraste se mediría mal.
      await pagina.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      // El script en línea de index.html lee esta clave antes de pintar.
      await pagina.evaluateOnNewDocument((t) => localStorage.setItem('tema', t), tema);
      await pagina.goto(new URL(ruta, base).href, { waitUntil: 'networkidle0', timeout: 60_000 });
      // Si Angular deja la página sin título, es un fallo: se informa y se
      // sigue con las demás.
      const conTitulo = await pagina
        .waitForSelector('main h1', { timeout: 10_000 })
        .then(() => true, () => false);
      if (!conTitulo) {
        infracciones++;
        const html = await pagina.$eval('body', (b) => b.innerHTML);
        console.log(`FALLA  ${tema}  ${ruta}\n  - No hay <h1> dentro de <main> en el navegador.`);
        console.log([...errores, html.slice(0, 3000)].map((l) => `    ${l}`).join('\n'));
        await pagina.close();
        continue;
      }
      await pagina.addScriptTag({ content: axe.source });
      const { violations } = await pagina.evaluate(() => window.axe.run(document));
      await pagina.close();

      console.log(`${violations.length ? 'FALLA' : 'bien '}  ${tema}  ${ruta}`);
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
