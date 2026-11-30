// Solo para la rama auxiliar: compara el HTML prerenderizado de antes y de ahora.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const [antes, ahora] = process.argv.slice(2);
const paginas = (raiz) =>
  readdirSync(raiz, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && f.name === 'index.html')
    .map((f) => relative(raiz, join(f.parentPath, f.name)))
    .filter((f) => !f.startsWith('backoffice'))
    .sort();

const BLOQUE = /^(address|article|aside|br|dd|details|div|dl|dt|figcaption|figure|footer|form|h[1-6]|header|li|main|nav|ol|p|section|summary|ul|label|button|title)$/;
const IGNORAR = /^(_ng|ng|jsaction|apptextorico|clasenegrita|claseenlace)/i;

function leer(fichero) {
  const html = readFileSync(fichero, 'utf8')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');
  const titulo = html.match(/<title>[\s\S]*?<\/title>/)?.[0] ?? '';
  const main = html.match(/<main\b[\s\S]*<\/main>/)?.[0] ?? '';
  let texto = '';
  const etiquetas = [];
  for (const t of (titulo + main).split(/(<[^>]*>)/)) {
    const m = t.match(/^<(\/?)([a-zA-Z][\w:-]*)([\s\S]*?)\/?>$/);
    if (!m) {
      texto += t.replace(/\s+/g, ' ');
      continue;
    }
    const [, cierre, nombre, resto] = m;
    if (BLOQUE.test(nombre)) texto += '\n';
    if (cierre) continue;
    const atributos = [...resto.matchAll(/([^\s=/]+)(?:="([^"]*)")?/g)]
      .map(([, k, v = '']) => [k, k === 'class' ? v.split(/\s+/).filter(Boolean).sort().join(' ') : v])
      .filter(([k]) => !IGNORAR.test(k))
      .sort(([a], [b]) => a.localeCompare(b));
    for (const [k, v] of atributos) {
      if (/^(alt|title|aria-label|href|src)$/.test(k)) texto += `\n[${k}=${v}]\n`;
    }
    etiquetas.push(`<${nombre} ${atributos.map(([k, v]) => `${k}="${v}"`).join(' ')}>`);
  }
  return {
    texto: texto.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean),
    etiquetas,
  };
}

// Diferencias por subsecuencia común más larga.
function diferencias(a, b) {
  const t = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const salida = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { i++; j++; }
    else if (j >= b.length || (i < a.length && t[i + 1][j] >= t[i][j + 1])) salida.push(`- ${a[i++]}`);
    else salida.push(`+ ${b[j++]}`);
  }
  return salida;
}

// Anotación: se puede leer por la API aunque no se puedan descargar los logs.
const anotar = (tipo, titulo, lineas) =>
  console.log(`::${tipo} title=${titulo}::${lineas.join('%0A').slice(0, 3500)}`);

const [a, b] = [paginas(antes), paginas(ahora)];
let distintas = 0;
const estructura = [];
if (a.join() !== b.join()) {
  distintas++;
  anotar('error', 'Páginas generadas', diferencias(a, b));
}
for (const p of a.filter((x) => b.includes(x))) {
  const [x, y] = [leer(join(antes, p)), leer(join(ahora, p))];
  const d = diferencias(x.texto, y.texto);
  const e = diferencias(x.etiquetas, y.etiquetas);
  console.log(`${p}: ${x.texto.length} líneas, texto ${d.length} diferencias, etiquetas ${e.length}`);
  if (d.length) { distintas++; console.log(d.join('\n')); anotar('error', `Texto ${p}`, d); }
  if (e.length) { console.log(e.join('\n')); estructura.push(p, ...e); }
}
anotar('notice', 'Resumen', [`${a.length} antes, ${b.length} ahora, ${distintas} con texto distinto`]);
if (estructura.length) anotar('warning', 'Etiquetas', estructura);
process.exitCode = distintas ? 1 : 0;
