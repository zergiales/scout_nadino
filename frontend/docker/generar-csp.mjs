// Escribe la parte de la política de seguridad de contenido (CSP) que depende
// de lo compilado: las huellas de los scripts en línea (el del tema de
// index.html y los que añade Angular al prerenderizar). Cambian con el
// contenido, así que viajan dentro de la imagen «web».
//
// El Caddy de entrada (despliegue/Caddyfile) añade otra cabecera con el resto
// de límites. El navegador exige cumplir las dos.
//
//   node docker/generar-csp.mjs dist/analog/public > csp.caddy
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const raiz = process.argv[2];
if (!raiz) throw new Error('Falta la carpeta compilada');

const huellas = new Set();
let paginas = 0;
for (const nombre of readdirSync(raiz, { recursive: true })) {
  const ruta = join(raiz, nombre);
  // El backoffice tiene su propia política y no lleva scripts en línea.
  if (!ruta.endsWith('.html') || relative(raiz, ruta).split(sep)[0] === 'backoffice') continue;
  paginas++;
  // El navegador convierte CRLF en LF antes de calcular la huella.
  // Sin los comentarios: lo que haya dentro no se ejecuta.
  const html = readFileSync(ruta, 'utf8')
    .replace(/\r\n?/g, '\n')
    .replace(/<!--[\s\S]*?-->/g, '');
  for (const [, atributos, codigo] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\ssrc\s*=/i.test(atributos)) continue;
    const tipo = /\stype\s*=\s*["']?([^"'\s>]+)/i.exec(atributos)?.[1].toLowerCase();
    // Los bloques de datos (p. ej. application/json) no se ejecutan.
    if (tipo && !['module', 'text/javascript'].includes(tipo)) continue;
    huellas.add(`'sha256-${createHash('sha256').update(codigo, 'utf8').digest('base64')}'`);
  }
}
if (paginas === 0) throw new Error(`No hay ninguna página HTML en ${raiz}`);
console.error(`CSP: ${huellas.size} scripts en línea distintos en ${paginas} páginas`);

console.log('@publica not path /backoffice /backoffice/*');
console.log(`header @publica Content-Security-Policy "script-src 'self' ${[...huellas].sort().join(' ')}"`);
