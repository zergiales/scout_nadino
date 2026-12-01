// La política del backoffice permite cada paquete que Sveltia pide a unpkg.com
// con su versión exacta (despliegue/Caddyfile). Comprueba que esas versiones son
// las que pide la Sveltia fijada en backoffice/index.html. Necesita red.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8');
const pedir = async (url) => {
  const respuesta = await fetch(url);
  if (!respuesta.ok) throw new Error(`${respuesta.status} en ${url}`);
  return Buffer.from(await respuesta.arrayBuffer());
};

const pagina = leer('../../frontend/public/backoffice/index.html');
const [, url, cms] = /src="(https:\/\/unpkg\.com\/@sveltia\/cms@([\d.]+)\/[^"]+)"/.exec(pagina);
const huella = /integrity="sha384-([^"]+)"/.exec(pagina)[1];
const codigo = await pedir(url);
if (createHash('sha384').update(codigo).digest('base64') !== huella) {
  throw new Error('La huella de backoffice/index.html no es la del fichero');
}
const texto = codigo.toString('utf8');

// Las versiones van dentro del propio fichero: Sveltia pide «paquete@versión»
// quitando el «^» de sus dependencias.
const inicio = texto.indexOf('dependencies:{"@cfworker');
if (inicio < 0) throw new Error('No encuentro las dependencias dentro de Sveltia');
const dependencias = texto.slice(inicio, texto.indexOf('}', inicio));
const version = (paquete) => {
  const nombre = paquete.replace(/[/.]/g, '\\$&');
  const hallada = new RegExp(`[{,]"?${nombre}"?:\`\\D?([\\d.]+)\``).exec(dependencias);
  if (hallada) return hallada[1];
  throw new Error(`Sveltia no declara ${paquete}`);
};
const publicadas = JSON.parse(
  await pedir(`https://unpkg.com/@sveltia/cms@${cms}/package.json`),
).dependencies;

const jsquash = version('@jsquash/webp');
const codificador = (
  await pedir(`https://unpkg.com/@jsquash/webp@${jsquash}/encode.js?module`)
).toString('utf8');
const detector = /unpkg\.com\/wasm-feature-detect@\^([\d.]+)\?module/.exec(codificador)?.[1];
if (!detector) throw new Error('@jsquash/webp ya no pide wasm-feature-detect como antes');

const esperadas = [
  `@sveltia/cms@${cms}/`,
  `@sveltia/ui@${version('@sveltia/ui')}/`,
  `@shikijs/langs@${publicadas['@shikijs/langs']}/`,
  `@shikijs/themes@${publicadas['@shikijs/themes']}/`,
  `pdfjs-dist@${version('pdfjs-dist')}/`,
  `@discourse/heic@${version('@discourse/heic')}/`,
  `@jsquash/webp@${jsquash}/`,
  `wasm-feature-detect@%5E${detector}`,
  `exifr@${version('exifr')}/`,
  `turndown@${version('turndown')}/`,
].map((ruta) => `https://unpkg.com/${ruta}`);

const politica = /header @backoffice .*?script-src ([^;]+);/.exec(leer('../Caddyfile'))[1];
const permitidas = politica.split(' ').filter((origen) => !origen.startsWith("'"));
const faltan = esperadas.filter((ruta) => !permitidas.includes(ruta));
const sobran = permitidas.filter((ruta) => !esperadas.includes(ruta));
console.log(esperadas.join('\n'));
if (faltan.length || sobran.length) {
  console.error(`En el Caddyfile faltan: ${faltan.join(' ') || 'ninguna'}`);
  console.error(`En el Caddyfile sobran: ${sobran.join(' ') || 'ninguna'}`);
  process.exit(1);
}

// TEMPORAL: cuándo se cargan immutable y react.
for (const m of texto.matchAll(/\b(nQ|rQ|n4|r4)\(\)/g)) {
  console.log(`--- ${m[0]} @${m.index}\n${texto.slice(m.index - 250, m.index + 80)}`);
}
