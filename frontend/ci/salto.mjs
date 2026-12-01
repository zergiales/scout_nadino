// Solo para la rama auxiliar: usa el skip link con el teclado en un navegador real.
import { createRequire } from 'node:module';
import { join } from 'node:path';

const instaladas = createRequire(join(process.env.HERRAMIENTAS, 'package.json'));
const puppeteer = instaladas('puppeteer-core');
const [base, nombre] = process.argv.slice(2);
const navegador = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome' });
const resultados = [];
let fallos = 0;

try {
  for (const js of [true, false]) {
    // Sin JavaScript solo con barra final: sin ella, vite preview sirve la portada.
    for (const ruta of js
      ? ['/conocenos', '/conocenos/', '/ramas', '/ramas/', '/']
      : ['/conocenos/', '/ramas/', '/']) {
      const pagina = await navegador.newPage();
      await pagina.setJavaScriptEnabled(js);
      await pagina.goto(base + ruta, { waitUntil: 'networkidle0' });
      await new Promise((r) => setTimeout(r, 500));
      const antes = await pagina.evaluate(() => {
        window.marca = true;
        return {
          ruta: location.pathname,
          href: document.querySelector('a[href$="#contenido"]').getAttribute('href'),
          h1: document.querySelector('main h1')?.textContent.trim(),
        };
      });
      await pagina.keyboard.press('Tab');
      await new Promise((r) => setTimeout(r, 300));
      const { enfocado, visible } = await pagina.evaluate(() => {
        const e = document.activeElement;
        const r = e.getBoundingClientRect();
        const encima = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return {
          enfocado: e.textContent.trim(),
          visible: r.width > 100 && r.top >= 0 && r.left >= 0 && e.contains(encima),
        };
      });
      await pagina.keyboard.press('Enter');
      await new Promise((r) => setTimeout(r, 1500));
      const despues = await pagina.evaluate(() => ({
        ruta: location.pathname,
        hash: location.hash,
        foco: document.activeElement.id || document.activeElement.tagName,
        recargada: !window.marca,
        h1: document.querySelector('main h1')?.textContent.trim(),
      }));
      // Tab desde el contenido: el siguiente foco tiene que estar dentro de <main>.
      await pagina.keyboard.press('Tab');
      const siguiente = await pagina.evaluate(() => !!document.activeElement.closest('main'));
      await pagina.close();

      const igual = (r) => r.replace(/(?<=.)\/$/, '');
      const bien =
        enfocado === 'Saltar al contenido principal' &&
        igual(despues.ruta) === igual(antes.ruta) &&
        despues.h1 === antes.h1 &&
        despues.foco === 'contenido' &&
        siguiente &&
        visible &&
        (js
          ? despues.ruta === antes.ruta && despues.hash === '' && !despues.recargada
          : !despues.recargada);
      if (!bien) fallos++;
      resultados.push(
        `${bien ? 'bien ' : 'FALLA'} js=${js} ${ruta} href=${antes.href} -> ${despues.ruta}${despues.hash} foco=${despues.foco} recargada=${despues.recargada} tabEnMain=${siguiente} visible=${visible} h1=${despues.h1}`,
      );
    }
  }
} finally {
  await navegador.close();
}

console.log(resultados.join('\n'));
console.log(`::notice title=Salto (${nombre})::${resultados.join('%0A')}`);
// «antes» solo documenta el fallo previo.
process.exitCode = nombre === 'ahora' && fallos ? 1 : 0;
