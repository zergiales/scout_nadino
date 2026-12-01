const { createRequire } = require('node:module');
const puppeteer = createRequire(process.env.HERRAMIENTAS + '/package.json')('puppeteer-core');
const [caso, base] = process.argv.slice(2);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const nav = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome' });
  const p = await nav.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  for (const r of ['/', '/conocenos/', '/contacto/', '/preinscripcion/', '/documentos/', '/eventos/', '/eventos/joti-2026/']) {
    await p.goto(base + r, { waitUntil: 'networkidle0' }); await espera(300);
    const h1 = await p.$$eval('main h1', (h) => h.map((e) => e.textContent.trim()));
    console.log(`NAV ${caso} ${r} h1=${JSON.stringify(h1)}`);
  }
  if (caso === 'base' || caso === 'entradillas') {
    for (const origen of caso === 'base' ? ['/documentos/', '/contacto/'] : ['/contacto/']) {
      await p.goto(base + origen, { waitUntil: 'networkidle0' });
      const hrefs = await p.$$eval('main a', (a) => a.map((e) => e.getAttribute('href')).filter((h) => h.startsWith('/')));
      for (const h of hrefs) {
        const q = await nav.newPage();
        await q.goto(base + origen, { waitUntil: 'networkidle0' }); await espera(300);
        const pedidas = [];
        q.on('response', (r) => pedidas.push(`${r.status()} ${new URL(r.url()).pathname} ${r.headers()['content-type']}`));
        const sel = `main a[href="${h}"]`;
        await q.click(sel).catch((e) => console.log('click', e.message)); await espera(1500);
        let fin = '';
        if (/\.pdf$/.test(h)) {
          const f = await fetch(base + h); const c = Buffer.from(await f.arrayBuffer());
          fin = `fetch=${f.status} ${f.headers.get('content-type')} magia=${c.subarray(0, 4)} peticiones=${JSON.stringify(pedidas.filter((x) => x.includes('.pdf')))}`;
        }
        const estado = await q.evaluate(() => {
          const id = location.hash.slice(1); const e = id && document.getElementById(id);
          return `url=${location.pathname}${location.hash} h1=${document.querySelector('main h1')?.textContent.trim()} ancla=${e ? Math.round(e.getBoundingClientRect().top) : '-'}`;
        }).catch(() => 'url=(descarga o visor)');
        console.log(`ENLACE ${caso} ${origen} ${h} -> ${estado} ${fin}`);
        await q.close();
      }
    }
  }
  console.log(`NAV ${caso} excepciones=${JSON.stringify(errores)}`);
  await nav.close();
})();
