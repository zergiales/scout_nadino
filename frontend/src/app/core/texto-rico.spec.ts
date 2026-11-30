import { trocear } from './texto-rico';

describe('trocear()', () => {
  it('separa texto, negrita y enlaces sin perder los espacios', () => {
    expect(trocear('Esto **no** es la [inscripción](/preinscripcion).')).toEqual([
      { tipo: 'texto', texto: 'Esto ' },
      { tipo: 'negrita', texto: 'no' },
      { tipo: 'texto', texto: ' es la ' },
      { tipo: 'interno', texto: 'inscripción', ruta: '/preinscripcion', ancla: undefined },
      { tipo: 'texto', texto: '.' },
    ]);
  });

  it('distingue el ancla de la ruta y los enlaces externos', () => {
    expect(trocear('[Lobatos](/ramas#lobatos)')).toEqual([
      { tipo: 'interno', texto: 'Lobatos', ruta: '/ramas', ancla: 'lobatos' },
    ]);
    expect(trocear('[Web](https://www.jotajoti.info/)')).toEqual([
      { tipo: 'externo', texto: 'Web', url: 'https://www.jotajoti.info/' },
    ]);
  });

  it('un destino que no se reconoce se queda en texto', () => {
    for (const destino of ['javascript:alert', '//otra.web', 'http://sin-cifrar.es']) {
      expect(trocear(`[pulsa](${destino})`)).toEqual([{ tipo: 'texto', texto: 'pulsa' }]);
    }
  });

  it('el HTML no se interpreta', () => {
    expect(trocear('<b>hola</b>')).toEqual([{ tipo: 'texto', texto: '<b>hola</b>' }]);
    expect(trocear('')).toEqual([]);
  });
});
