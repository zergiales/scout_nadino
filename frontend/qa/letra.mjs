// QA: teclado, foco, 320 px y zoom en /eventos/joti-2026 (Chrome sin interfaz).
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
const inst = createRequire(join(process.env.HERRAMIENTAS, 'package.json'));
const puppeteer = inst('puppeteer-core');
const base = process.argv[2];
const URLJ = base + '/eventos/joti-2026';
mkdirSync('qa-capturas', { recursive: true });
const nav = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome' });
const espera = (ms = 350) => new Promise((r) => setTimeout(r, ms));
async function abrir(tema, w, h, dsf = 1, ruta = URLJ) {
  const p = await nav.newPage();
  await p.setRequestInterception(true);
  p.on('request', (q) => (new URL(q.url()).hostname === 'localhost' ? q.continue() : q.abort()));
  await p.setViewport({ width: w, height: h, deviceScaleFactor: dsf });
  await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await p.evaluateOnNewDocument((t) => localStorage.setItem('tema', t), tema);
  await p.goto(ruta, { waitUntil: 'networkidle0' });
  await espera();
  return p;
}
const activo = (p) => p.evaluate(() => {
  const e = document.activeElement;
  if (!e || e === document.body) return { n: 'body' };
  const r = e.getBoundingClientRect(), s = getComputedStyle(e);
  const nombre = (e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 45);
  const encima = document.elementFromPoint(Math.min(Math.max(r.x + r.width / 2, 0), innerWidth - 1), Math.min(Math.max(r.y + r.height / 2, 0), innerHeight - 1));
  return {
    n: `${e.tagName.toLowerCase()} «${nombre}»`,
    outline: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`,
    r: [r.x, r.y, r.width, r.height].map(Math.round),
    visible: r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.x < innerWidth && r.y < innerHeight,
    tapado: !(encima && (e === encima || e.contains(encima))),
  };
});

console.log('\n== Tamaño de letra del navegador al 200 % (32 px)');
const rutas = ['/eventos/joti-2026'];
for (const [nombre, w, h, dsf, texto] of [['letra32 a 1280', 1280, 800, 1, true], ['letra32 a 640', 640, 800, 1, true], ['letra32 a 320', 320, 640, 1, true]]) {
  for (const tema of ['oscuro']) for (const [version, b] of [['PR', base], ['Develop', process.argv[3]]]) for (const ruta of version === 'PR' ? rutas : ['/conocenos']) {
    const p = await abrir(tema, w, h, dsf, b + ruta);
    if (texto) { const c = await p.createCDPSession(); await c.send('Page.enable'); await c.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } }); await p.reload({ waitUntil: 'networkidle0' }); await espera(700); console.log('letra raíz', await p.evaluate(() => getComputedStyle(document.documentElement).fontSize)); }
    const r = await p.evaluate(() => {
      const fuera = [], cortado = [];
      const it = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n; (n = it.nextNode()); ) {
        const e = n.parentElement;
        if (!n.textContent.trim() || !e.checkVisibility() || e.closest('.sr-only,.max-sm\\:sr-only,.max-xl\\:sr-only,script,style')) continue;
        const rg = document.createRange(); rg.selectNodeContents(n);
        for (const c of rg.getClientRects()) if (c.width > 1 && (c.right > innerWidth + 1 || c.left < -1)) { fuera.push(`${n.textContent.trim().slice(0, 40)} [${Math.round(c.left)}..${Math.round(c.right)}]`); break; }
      }
      for (const e of document.querySelectorAll('a,button,img,iframe,input,main svg,figure')) {
        if (!e.checkVisibility() || e.closest('.sr-only')) continue;
        const c = e.getBoundingClientRect();
        if (c.width > 1 && (c.right > innerWidth + 1 || c.left < -1)) fuera.push(`<${e.tagName.toLowerCase()}> [${Math.round(c.left)}..${Math.round(c.right)}]`);
      }
      for (const e of document.querySelectorAll('body *')) {
        const s = getComputedStyle(e);
        if (e.closest('.sr-only,.max-sm\\:sr-only,.max-xl\\:sr-only,[aria-hidden=true]') || !e.textContent.trim()) continue;
        if (/hidden|clip/.test(s.overflowX + s.overflowY) && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)) cortado.push(`${e.tagName.toLowerCase()}.${String(e.className).slice(0, 50)} ${e.scrollWidth}/${e.clientWidth} ${e.scrollHeight}/${e.clientHeight}`);
      }
      const cab = document.querySelector('app-header').getBoundingClientRect().height;
      const svgTxt = [...document.querySelectorAll('main svg text')].map((t) => Math.round(t.getBoundingClientRect().height * 10) / 10);
      return { ancho: `${document.documentElement.scrollWidth}/${innerWidth}`, cab: Math.round(cab), alto: innerHeight, svgTxt: svgTxt.slice(0, 4), fuera: [...new Set(fuera)], cortado };
    });
    console.log(`${version} ${nombre} ${tema} ${ruta}: scrollWidth ${r.ancho} | cabecera fija ${r.cab} de ${r.alto}px | alto rótulos del mapa ${r.svgTxt} | fuera de pantalla: ${r.fuera.join('; ') || 'nada'} | recortado: ${r.cortado.join('; ') || 'nada'}`);
    const f = `qa-capturas/${nombre.replace(/[^a-z0-9]+/gi, '-')}-${tema}.png`;
    await p.screenshot({ path: f, fullPage: true });
    // Foco tapado por la cabecera fija en esta vista
    const tapados = [];
    for (let i = 0; i < 60; i++) { await p.keyboard.press('Tab'); await espera(120); const a = await activo(p); if (a.n === 'body') break; if (a.tapado || !a.visible) tapados.push(`${a.n} ${JSON.stringify(a.r)}`); }
    console.log(`  foco tapado o fuera de pantalla: ${tapados.join('; ') || 'ninguno'}`);
    await p.close();
  }
}
console.log('\n== Anillo del mapa al llegar con Tab y al salir');
{
  const p = await abrir('oscuro', 1280, 800);
  const anillos = () => p.evaluate(() => ({ foco: document.activeElement.getAttribute('aria-label') || document.activeElement.textContent.trim().slice(0, 30), anillos: [...document.querySelectorAll('[data-punto]')].filter((g) => g.querySelector('circle[r="13"]')).map((g) => g.getAttribute('aria-label')) }));
  console.log('antes de enfocar', JSON.stringify(await anillos()));
  for (let i = 0; i < 14; i++) { await p.keyboard.press('Tab'); await espera(60); const a = await anillos(); if (i >= 11) console.log('Tab', i + 1, JSON.stringify(a)); }
  await p.keyboard.down('Shift'); await p.keyboard.press('Tab'); await p.keyboard.up('Shift'); await espera();
  console.log('Mayús+Tab', JSON.stringify(await anillos()));
  await (await p.$('[data-punto][aria-label="Italia"]')).hover(); await espera();
  console.log('ratón sobre Italia con el foco en el mapa', JSON.stringify(await anillos()));
  await p.close();
}
await nav.close();
