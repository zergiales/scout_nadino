import { trocear } from './texto-rico';

describe('trocear()', () => {
  it('separa texto, negrita y enlaces sin perder los espacios', () => {
    expect(trocear('Esto **no** es la [inscripción](/preinscripcion).')).toEqual([
      { tipo: 'texto', texto: 'Esto ' },
      { tipo: 'negrita', texto: 'no' },
      { tipo: 'texto', texto: ' es la ' },
      { tipo: 'interno', texto: 'inscripción', ruta: '/preinscripcion' },
      { tipo: 'texto', texto: '.' },
    ]);
  });

  it('los ficheros y los destinos con «?» o «#» no pasan por el router', () => {
    for (const url of [
      '/documentos/autorizacion-generica.pdf',
      '/img/portada/foto.webp',
      '/ramas#lobatos',
      '/eventos?rama=lobatos',
    ]) {
      expect(trocear(`[Ver](${url})`)).toEqual([{ tipo: 'directo', texto: 'Ver', url }]);
    }
  });

  it('admite paréntesis en el nombre de un fichero', () => {
    expect(trocear('[Ficha](/documentos/ficha(1).pdf).')).toEqual([
      { tipo: 'directo', texto: 'Ficha', url: '/documentos/ficha(1).pdf' },
      { tipo: 'texto', texto: '.' },
    ]);
  });

  it('reconoce los enlaces externos', () => {
    expect(trocear('[Web](https://www.jotajoti.info/)')).toEqual([
      { tipo: 'externo', texto: 'Web', url: 'https://www.jotajoti.info/' },
    ]);
  });

  it('un destino que no se reconoce se queda en texto', () => {
    for (const destino of ['javascript:alert', '//otra.web', '/\\otra.web', '#ancla', 'http://sin-cifrar.es']) {
      expect(trocear(`[pulsa](${destino})`)).toEqual([{ tipo: 'texto', texto: 'pulsa' }]);
    }
  });

  it('el HTML no se interpreta', () => {
    expect(trocear('<b>hola</b>')).toEqual([{ tipo: 'texto', texto: '<b>hola</b>' }]);
    expect(trocear('')).toEqual([]);
  });
});
