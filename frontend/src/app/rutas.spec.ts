/// <reference types="vite/client" />

/*
  Analog convierte en ruta cada `.md` de `src/content`, además de las páginas.
  Si un `.md` y un `.page.ts` dan la misma ruta, gana el `.md`: la página queda
  en blanco, sin ningún error. Le pasó a /eventos/joti-2026.
*/
const paginas = Object.keys(import.meta.glob('/src/app/pages/**/*.page.ts'));
const contenidos = Object.keys(import.meta.glob('/src/content/**/*.md'));

const rutaDe = (fichero: string, carpeta: RegExp, extension: RegExp) =>
  fichero.replace(carpeta, '').replace(extension, '').replace(/(^|\/)index$/, '');

describe('Rutas', () => {
  it('ningún fichero de contenido tapa una página', () => {
    const dePaginas = paginas.map((f) => rutaDe(f, /^\/src\/app\/pages\//, /\.page\.ts$/));
    const tapadas = contenidos.filter((f) =>
      dePaginas.includes(rutaDe(f, /^\/src\/content\//, /\.md$/)),
    );

    expect(dePaginas.length).toBeGreaterThan(0);
    expect(contenidos.length).toBeGreaterThan(0);
    expect(tapadas).toEqual([]);
  });
});
