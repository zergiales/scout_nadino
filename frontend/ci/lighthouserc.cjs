/*
  Lighthouse del CI: solo accesibilidad, en todas las páginas del build, y
  falla si alguna baja de 95. No subas informes a servidores externos.
*/
const { rutas, SALIDA } = require('./rutas.cjs');

module.exports = {
  ci: {
    collect: {
      staticDistDir: SALIDA,
      // lhci cambia el puerto por el de su propio servidor estático.
      url: rutas().map((ruta) => `http://localhost${ruta}`),
      // La nota de accesibilidad no varía entre pasadas: con una basta.
      numberOfRuns: 1,
      settings: {
        onlyCategories: ['accessibility'],
        chromeFlags: '--headless=new --force-prefers-reduced-motion',
      },
    },
    assert: {
      assertions: {
        'categories:accessibility': ['error', { minScore: 0.95 }],
      },
    },
    upload: {
      target: 'filesystem',
      outputDir: './lighthouse-informes',
    },
  },
};
