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

// Recorrido completo con Tab, comparando píxeles con y sin foco.
for (const [tema, w, h] of [['oscuro', 1280, 800], ['claro', 1280, 800], ['oscuro', 320, 640], ['claro', 320, 640]]) {
  console.log(`\n== Tab ${tema} ${w}x${h}`);
  const p = await abrir(tema, w, h);
  const vistos = [];
  for (let i = 1; i <= 60; i++) {
    await p.keyboard.press('Tab'); await espera();
    const a = await activo(p);
    if (a.n === 'body') { console.log(`${i}: vuelve al documento (sin trampa)`); break; }
    const [x, y, ww, hh] = a.r;
    const clip = { x: Math.max(0, x - 8), y: Math.max(0, y - 8), width: Math.min(w - Math.max(0, x - 8), ww + 16), height: Math.min(h - Math.max(0, y - 8), hh + 16) };
    let cambia = 'sin medir';
    if (clip.width > 0 && clip.height > 0) {
      const sy = await p.evaluate(() => scrollY);
      const zona = { ...clip, y: clip.y + sy };
      const con = await p.screenshot({ clip: zona, encoding: 'base64' });
      if (w === 320 || tema === 'oscuro') await p.screenshot({ path: `qa-capturas/foco-${tema}-${w}-${String(i).padStart(2, '0')}.png`, clip: zona });
      await p.evaluate(() => { window.__f = document.activeElement; window.__f.blur(); }); await espera();
      const sin = await p.screenshot({ clip: zona, encoding: 'base64' });
      await p.evaluate(() => window.__f.focus({ preventScroll: true, focusVisible: true })); await espera(150);
      cambia = con !== sin ? 'sí' : 'NO';
    }
    console.log(`${i}: ${a.n} | outline ${a.outline} | cambia al enfocar: ${cambia} | en pantalla: ${a.visible} | tapado: ${a.tapado}`);
    vistos.push(a.n);
  }
  const total = await p.evaluate(() => [...document.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]:not([tabindex="-1"])')].filter((e) => e.tabIndex >= 0 && (e.checkVisibility?.() ?? true)).length);
  console.log(`alcanzados ${vistos.length}; elementos enfocables visibles en el DOM ${total}`);
  const inverso = [];
  await p.evaluate(() => document.activeElement?.blur());
  await p.close();
  const q = await abrir(tema, w, h);
  for (let i = 0; i < 60; i++) { await q.keyboard.down('Shift'); await q.keyboard.press('Tab'); await q.keyboard.up('Shift'); await espera(80); const a = await activo(q); if (a.n === 'body') break; inverso.push(a.n); }
  console.log(`Mayús+Tab recorre ${inverso.length}; orden inverso exacto: ${JSON.stringify(inverso.reverse()) === JSON.stringify(vistos)}`);
  await q.close();
}

console.log('\n== Enlace de salto');
for (const ruta of ['/eventos/joti-2026', '/']) {
  const p = await abrir('oscuro', 1280, 800, 1, base + ruta);
  await p.evaluate(() => (window.__marca = 1));
  await p.keyboard.press('Tab'); await espera();
  console.log(ruta, 'primer foco:', (await activo(p)).n);
  await p.keyboard.press('Enter'); await espera(1500);
  console.log('  tras Intro: URL', p.url().replace(base, ''), '| foco', (await activo(p)).n, '| sin recarga:', await p.evaluate(() => window.__marca === 1), '| h1:', await p.$eval('main h1', (e) => e.textContent.trim()));
  await p.keyboard.press('Tab'); await espera();
  console.log('  siguiente Tab:', (await activo(p)).n);
  await p.close();
}

console.log('\n== Mapa con teclado');
{
  const p = await abrir('oscuro', 1280, 800);
  await p.focus('[data-punto][tabindex="0"]');
  const estado = () => p.evaluate(() => ({ foco: document.activeElement.getAttribute('aria-label'), pulsado: document.activeElement.getAttribute('aria-pressed'), panel: document.querySelector('figcaption').textContent.replace(/\s+/g, ' ').trim(), paradas: document.querySelectorAll('[data-punto][tabindex="0"]').length }));
  console.log('inicio', JSON.stringify(await estado()));
  for (const k of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'End', 'Home', 'ArrowLeft', 'Enter', 'Space']) {
    const y = await p.evaluate(() => scrollY);
    await p.keyboard.press(k); await espera();
    console.log(k, JSON.stringify(await estado()), 'desplazó la página:', (await p.evaluate(() => scrollY)) !== y);
  }
  await (await p.$('figure')).screenshot({ path: 'qa-capturas/mapa-foco.png' });
  await p.close();
}

console.log('\n== Intro en enlaces propios de la página');
{
  const p = await abrir('oscuro', 1280, 800);
  await p.focus('main a[href="/preinscripcion"]'); await p.keyboard.press('Enter'); await espera(1500);
  console.log('botón de preinscripción ->', p.url().replace(base, ''));
  await p.close();
}

console.log('\n== Menú móvil y tema a 320 px');
{
  const p = await abrir('oscuro', 320, 640);
  const boton = 'button[aria-controls="menu-principal"]';
  const est = () => p.evaluate((b) => ({ exp: document.querySelector(b).getAttribute('aria-expanded'), menu: document.querySelector('#menu-principal').checkVisibility() }), boton);
  await p.focus(boton); await p.keyboard.press('Enter'); await espera();
  console.log('Intro', JSON.stringify(await est()));
  await p.screenshot({ path: 'qa-capturas/320-menu.png' });
  for (let i = 0; i < 3; i++) { await p.keyboard.press('Tab'); await espera(); console.log('  Tab', (await activo(p)).n); }
  await p.keyboard.press('Escape'); await espera();
  console.log('Escape', JSON.stringify(await est()), '| foco queda en', (await activo(p)).n);
  await p.focus('header button[aria-pressed]'); await p.keyboard.press('Space'); await espera();
  console.log('tema tras Espacio:', await p.evaluate(() => document.documentElement.dataset.tema));
  await p.close();
}

console.log('\n== Reflujo (320 px = 400 %), 200 % emulado y texto al 200 %');
const rutas = ['/eventos/joti-2026'];
for (const [nombre, w, h, dsf, texto] of [['320px', 320, 640, 1, false], ['zoom200 (640x400 @2x)', 640, 400, 2, false], ['texto 200% a 1280', 1280, 800, 1, true], ['texto 200% a 640', 640, 400, 1, true], ['texto 200% a 320', 320, 640, 1, true]]) {
  for (const tema of ['oscuro', 'claro']) for (const ruta of rutas) {
    const p = await abrir(tema, w, h, dsf, base + ruta);
    if (texto) { await p.evaluate(() => (document.documentElement.style.fontSize = '200%')); await espera(700); }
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
    console.log(`${nombre} ${tema} ${ruta}: scrollWidth ${r.ancho} | cabecera fija ${r.cab} de ${r.alto}px | alto rótulos del mapa ${r.svgTxt} | fuera de pantalla: ${r.fuera.join('; ') || 'nada'} | recortado: ${r.cortado.join('; ') || 'nada'}`);
    const f = `qa-capturas/${nombre.replace(/[^a-z0-9]+/gi, '-')}-${tema}.png`;
    await p.screenshot({ path: f, fullPage: true });
    // Foco tapado por la cabecera fija en esta vista
    const tapados = [];
    for (let i = 0; i < 60; i++) { await p.keyboard.press('Tab'); await espera(120); const a = await activo(p); if (a.n === 'body') break; if (a.tapado || !a.visible) tapados.push(`${a.n} ${JSON.stringify(a.r)}`); }
    console.log(`  foco tapado o fuera de pantalla: ${tapados.join('; ') || 'ninguno'}`);
    await p.close();
  }
}
await nav.close();
