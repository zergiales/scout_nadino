// QA: casos límite de contenido. Muta src/content, pasa tests, compila y mira el HTML.
import { execSync, spawn } from 'node:child_process';
import { readFileSync, writeFileSync, rmSync, existsSync, cpSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const require = createRequire(join(process.cwd(), 'package.json'));
const fm = require('front-matter');
const { JSDOM } = require('jsdom');
const P = 'src/content/paginas/';
const sh = (c) => {
  try { return { ok: true, out: execSync(c, { encoding: 'utf8', stdio: 'pipe', maxBuffer: 1e8 }) }; }
  catch (e) { return { ok: false, out: `${e.stdout}\n${e.stderr}` }; }
};
const limpio = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
const sustituir = (f, a, b) => {
  const t = readFileSync(f, 'utf8');
  if (!t.includes(a)) throw new Error(`no está «${a}» en ${f}`);
  writeFileSync(f, t.replace(a, b));
};
const transformar = (f, fn) => {
  const d = fm(readFileSync(f, 'utf8')).attributes;
  writeFileSync(f, `---\n${JSON.stringify(fn(d), null, 2)}\n---\n`);
};
const mapear = (v, hoja, lista) =>
  Array.isArray(v) ? lista(v).map((x) => mapear(x, hoja, lista))
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mapear(x, hoja, lista)]))
  : hoja(v);

const escenarios = {
  'A borrar portada.md': () => rmSync(P + 'portada.md'),
  'B borrar paginas/joti-2026.md': () => rmSync(P + 'joti-2026.md'),
  'C borrar privacidad.md': () => rmSync(P + 'privacidad.md'),
  'D todos los textos vacíos en las 9 páginas': () => {
    for (const p of ['portada','conocenos','contacto','preinscripcion','joti-2026','aviso-legal','privacidad','cookies','accesibilidad'])
      transformar(`${P}${p}.md`, (d) => mapear(d, () => '', (l) => l));
  },
  'E todas las listas vacías': () => {
    for (const p of ['portada','conocenos','contacto','preinscripcion','joti-2026'])
      transformar(`${P}${p}.md`, (d) => mapear(d, (x) => x, () => []));
  },
  'F YAML roto en cookies.md': () => sustituir(P + 'cookies.md', 'titulo: ', 'titulo: Cookies: '),
  'G borrar el evento del Jota-Joti del calendario': () => rmSync('src/content/eventos/2026-10-16-joti-2026.md'),
  'H borrar el único álbum': () => rmSync('src/content/albumes/2026-campamento-frente-al-teja.md'),
  'I borrar el único documento': () => rmSync('src/content/documentos/autorizacion-generica.md'),
  'J url de modalidad y de cierre vacías o mal escritas': () => {
    sustituir(P + 'portada.md', 'url: https://www.jotajoti.info/jota\n', "url: ''\n");
    sustituir(P + 'joti-2026.md', 'url: https://www.jotajoti.info/\n', 'url: www.jotajoti.info\n');
    sustituir(P + 'joti-2026.md', 'url: https://chat.jotajoti.info', "url: 'javascript:alert(1)'");
  },
  'K enlaces de texto mal escritos en Contacto': () => transformar(P + 'contacto.md', (d) => ({ ...d,
    intro: 'Sin barra [uno](preinscripcion), espacio [dos] (/preinscripcion), http [tres](http://ejemplo.org), inexistente [cuatro](/no-existe), consulta [cinco](/contacto?x=1), ancla [seis](#titulo-mapa), paréntesis [siete](https://es.wikipedia.org/wiki/Scout_(grupo)), anidado **[ocho](/contacto)** y [**nueve**](/contacto), www [diez](www.ejemplo.org)' })),
  'L campo ausente y sin valor': () => {
    sustituir(P + 'joti-2026.md', 'titulo: Así fue el Jota-Joti 2026\n', 'titulo:\n');
    sustituir(P + 'conocenos.md', 'titulo:', 'tituloo:');
  },
};

function mirar(dir) {
  const rutas = execSync(`cd ${dir} && find . -name index.html -not -path './backoffice*' | sort`, { encoding: 'utf8' }).trim().split('\n');
  const salida = [`páginas generadas: ${rutas.length}`];
  for (const r of rutas) {
    const doc = new JSDOM(readFileSync(join(dir, r), 'utf8')).window.document;
    const m = doc.querySelector('main');
    if (!m) { salida.push(`${r}: sin <main>`); continue; }
    const t = (e) => e.textContent.replace(/\s+/g, ' ').trim();
    const h1 = [...m.querySelectorAll('h1')].map(t);
    const vacios = {};
    for (const sel of ['h1','h2','h3','dt','dd','p','li','a','summary'])
      for (const e of m.querySelectorAll(sel))
        if (!t(e) && !e.getAttribute('aria-label') && !e.querySelector('img,svg[aria-label]') && !e.closest('svg,[aria-hidden=true]'))
          vacios[sel] = (vacios[sel] ?? 0) + 1;
    const raros = (t(m).match(/\[[^\]]*\]\s?\([^)]*\)?|\*\*|\{[^}]*\}|undefined|\[object/g) ?? []);
    if (h1.length !== 1 || !h1[0] || Object.keys(vacios).length || raros.length)
      salida.push(`${r}: h1=${JSON.stringify(h1)} vacíos=${JSON.stringify(vacios)} literales=${JSON.stringify(raros)}`);
  }
  return salida;
}

const restaurar = () => sh('git checkout -q -- src && git clean -qfd src');
for (const [nombre, mutar] of Object.entries(escenarios)) {
  console.log(`\n===== ${nombre}`);
  restaurar();
  mutar();
  const t = sh('npx vitest --run');
  const l = limpio(t.out).split('\n');
  console.log(`tests: ${t.ok ? 'pasan' : 'FALLAN'}`);
  console.log([...new Set(l.filter((x) => /^\s*(×|FAIL)|^\s*Tests /.test(x)))].slice(0, 20).join('\n'));
  rmSync('dist', { recursive: true, force: true });
  const b = sh('timeout 300 npm run build');
  const dist = 'dist/analog/public';
  console.log(`build: ${b.ok ? 'termina bien' : 'FALLA'}`);
  if (!b.ok || /error/i.test(limpio(b.out)))
    console.log(limpio(b.out).split('\n').filter((x) => /error|YAML|exception/i.test(x)).slice(0, 12).join('\n'));
  if (existsSync(join(dist, 'index.html'))) {
    console.log(mirar(dist).join('\n'));
    if (nombre.startsWith('K')) {
      const d = new JSDOM(readFileSync(join(dist, 'contacto/index.html'), 'utf8')).window.document;
      const p = d.querySelector('h1 + p');
      console.log('texto:', p.textContent);
      for (const a of p.querySelectorAll('a')) console.log('  enlace', JSON.stringify(a.textContent), a.getAttribute('href'));
    }
    if (nombre.startsWith('J')) for (const f of ['index.html', 'eventos/joti-2026/index.html']) {
      const d = new JSDOM(readFileSync(join(dist, f), 'utf8')).window.document;
      for (const a of d.querySelectorAll('main a[rel]')) console.log(`  ${f} href=${JSON.stringify(a.getAttribute('href'))} «${a.textContent.replace(/\s+/g, ' ').trim().slice(0, 50)}»`);
    }
    if (/^[ABDEJL]/.test(nombre)) cpSync(dist, `/tmp/dist-${nombre[0]}`, { recursive: true });
  } else console.log('no hay index.html en dist');
}
restaurar();
