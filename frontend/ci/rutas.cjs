/*
  Páginas que ha generado el build, como rutas («/», «/ramas/»…). Salen de
  dist/ y no de una lista a mano: una página nueva se comprueba sola.

  Se salta el backoffice, que es una aplicación de terceros (Sveltia CMS).
*/
const { readdirSync } = require('node:fs');
const { join, relative, sep } = require('node:path');

const SALIDA = join(__dirname, '..', 'dist', 'analog', 'public');

function rutas() {
  const encontradas = readdirSync(SALIDA, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && f.name === 'index.html')
    .map((f) => relative(SALIDA, f.parentPath).split(sep).join('/'))
    .filter((carpeta) => carpeta !== 'backoffice' && !carpeta.startsWith('backoffice/'))
    .map((carpeta) => (carpeta ? `/${carpeta}/` : '/'))
    .sort();

  if (encontradas.length === 0) throw new Error(`No hay páginas en ${SALIDA}`);
  return encontradas;
}

module.exports = { rutas, SALIDA };
