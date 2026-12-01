const { createRequire } = require('node:module');
const puppeteer = createRequire(process.env.HERRAMIENTAS + '/package.json')('puppeteer-core');
const [dir, base] = process.argv.slice(2);
const { rutas } = require(dir + '/ci/rutas.cjs');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
// Sin recursos externos (el mapa de OpenStreetMap no deja la red en reposo).
async function nueva(nav) {
  const p = await nav.newPage(); await p.setRequestInterception(true);
  p.on('request', (q) => (new URL(q.url()).host === new URL(base).host ? q.continue() : q.abort()));
  return p;
}
const sin = (r) => r.replace(/(?<=.)\/$/, '');
let total = 0, fallos = 0;
async function comprobar(p, etiqueta, conTab) {
  const antes = await p.evaluate(() => { window.marca = 1; return { ruta: location.pathname, q: location.search,
    h1: document.querySelector('main h1')?.textContent.trim(),
    enfocables: document.querySelectorAll('main a[href],main button,main input,main select,main textarea,main summary,main iframe').length }; });
  if (conTab) await p.keyboard.press('Tab');
  else await p.evaluate(() => document.querySelector('a[href$="#contenido"]').focus());
  await espera(150);
  const foco = await p.evaluate(() => { const e = document.activeElement, r = e.getBoundingClientRect();
    return { texto: e.textContent.trim(), href: e.getAttribute('href'),
      visible: r.width > 100 && r.top >= 0 && r.left >= 0 && r.right <= innerWidth && e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }; });
  await p.keyboard.press('Enter'); await espera(800);
  const d = await p.evaluate(() => ({ ruta: location.pathname, q: location.search, hash: location.hash,
    id: document.activeElement.id, recargada: !window.marca, h1: document.querySelector('main h1')?.textContent.trim() }));
  await p.keyboard.press('Tab');
  const enMain = await p.evaluate(() => !!document.activeElement.closest('main'));
  const bien = foco.texto === 'Saltar al contenido principal' && foco.visible && !!antes.h1 && d.h1 === antes.h1 &&
    sin(d.ruta) === sin(antes.ruta) && d.q === antes.q && d.id === 'contenido' && !d.recargada && (antes.enfocables === 0 || enMain);
  total++; if (!bien) fallos++;
  console.log(`${bien ? 'bien ' : 'FALLA'} ${etiqueta} ${antes.ruta}${antes.q} href=${foco.href} -> ${d.ruta}${d.q}${d.hash} foco=${d.id} recargada=${d.recargada} visible=${foco.visible} enfocables=${antes.enfocables} tabEnMain=${enMain} h1=${d.h1}`);
}
(async () => {
  const nav = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome' });
  const todas = rutas();
  console.log('Rutas', todas.length, todas.join(' '));
  for (const [ancho, alto] of [[1280, 800], [320, 640]]) {
    for (const js of [true, false]) {
      for (const r of [...todas, '/pagina-que-no-existe/']) {
        const variantes = js ? [...new Set([r, sin(r), r + '?x=1'])] : [r];
        // Sin JS, vite preview no sirve un 404 propio: no es comprobable aquí.
        if (!js && r === '/pagina-que-no-existe/') continue;
        for (const v of variantes) {
          const p = await nueva(nav); await p.setViewport({ width: ancho, height: alto }); await p.setJavaScriptEnabled(js);
          await p.goto(base + v, { waitUntil: 'networkidle0' }); await espera(300);
          await comprobar(p, `${ancho}px js=${js} directa`, true); await p.close();
        }
      }
    }
  }
  // Tras navegar dentro de la aplicación, sin recargar.
  const p = await nueva(nav); await p.setViewport({ width: 1280, height: 800 });
  await p.goto(base + '/', { waitUntil: 'networkidle0' }); await espera(500);
  for (const r of todas.map(sin)) {
    const hecho = await p.evaluate((r) => { window.sigue = 1; const a = [...document.querySelectorAll('a')].find((a) => a.getAttribute('href') === r); a?.click(); return !!a; }, r);
    if (!hecho) { console.log(`sin enlace desde la página actual: ${r}`); continue; }
    await espera(900);
    if (!(await p.evaluate(() => window.sigue))) console.log(`(recargó al navegar a ${r})`);
    await comprobar(p, 'navegación interna', false);
  }
  await nav.close();
  console.log(`TOTAL ${total} comprobaciones, ${fallos} fallos`);
  process.exitCode = fallos ? 1 : 0;
})();
