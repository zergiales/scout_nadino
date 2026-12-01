import { Type, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import {
  Bloque,
  PaginaConocenos,
  PaginaContacto,
  PaginaJoti,
  PaginaLegal,
  PaginaPortada,
  SLUGS_LEGALES,
} from '../core/models/pagina';
import { NoticiasService } from '../core/services/noticias.service';
import { PaginasService } from '../core/services/paginas.service';
import { SeccionesService } from '../core/services/secciones.service';
import ConocenosPage from './conocenos.page';
import ContactoPage from './contacto.page';
import Joti2026Page from './eventos/joti-2026.page';
import HomePage from './index.page';
import AccesibilidadPage from './legal/accesibilidad.page';
import AvisoLegalPage from './legal/aviso-legal.page';
import CookiesPage from './legal/cookies.page';
import PrivacidadPage from './legal/privacidad.page';

/*
  Las páginas pintan lo que les da PaginasService. Todos los textos son
  inventados: si una página se quedara con alguno escrito a mano, el suyo no
  aparecería.
*/
const bloque = (nombre: string): Bloque => ({
  titulo: `Título de ${nombre}`,
  texto: `Texto de ${nombre}`,
});

const portada: PaginaPortada = {
  titulo: 'Título de portada',
  intro: 'Entradilla de portada',
  botonInscripcion: 'Botón uno',
  botonConocenos: 'Botón dos',
  noticias: { titulo: 'Título de noticias' },
  inscripciones: {
    ...bloque('inscripciones'),
    etiqueta: 'Etiqueta',
    puntos: ['Punto uno', 'Punto dos'],
    boton: 'Botón tres',
  },
  joti: {
    ...bloque('joti'),
    fechas: 'Fechas del joti',
    modalidades: [{ ...bloque('radio'), icono: 'radio', url: 'https://ejemplo.org/radio' }],
    enlace: 'Enlace del joti',
  },
  ramas: { ...bloque('ramas'), enlace: 'Enlace de ramas' },
  llamada: { ...bloque('llamada'), boton: 'Botón cuatro' },
};

const conocenos: PaginaConocenos = {
  titulo: 'Título de conócenos',
  intro: 'Entradilla de conócenos',
  metodo: { ...bloque('método'), ideas: [{ ...bloque('idea'), icono: 'valores' }] },
  grupo: {
    titulo: 'Título del grupo',
    asociacion: bloque('asociación'),
    reuniones: { ...bloque('reuniones'), enlace: 'Enlace a contacto' },
    historia: bloque('historia'),
    kraal: bloque('kraal'),
  },
  siguiente: {
    titulo: 'Título siguiente',
    ramas: bloque('tarjeta de ramas'),
    preinscripcion: bloque('tarjeta de preinscripción'),
  },
};

const contacto: PaginaContacto = {
  titulo: 'Título de contacto',
  intro: 'Mira la [otra página](/preinscripcion).',
  datos: {
    direccion: { titulo: 'Dirección de prueba', lineas: ['Línea uno', 'Línea dos'] },
    correo: { titulo: 'Correo de prueba' },
    reuniones: { titulo: 'Reuniones de prueba' },
  },
  mapa: { titulo: 'Mapa de prueba', enlace: 'Enlace del mapa' },
  necesidades: {
    titulo: 'Necesidades de prueba',
    casos: [{ pregunta: 'Pregunta de prueba', respuesta: 'Respuesta **destacada**.' }],
  },
};

const joti: PaginaJoti = {
  fechas: 'Fechas de prueba',
  titulo: 'Título de la edición',
  intro: 'Entradilla de la edición',
  apartados: [
    { titulo: 'Apartado uno', parrafos: ['Párrafo con **negrita**.', 'Segundo párrafo.'] },
    { titulo: 'Apartado dos', parrafos: ['Tercer párrafo.'] },
  ],
  cierre: {
    ...bloque('cierre'),
    enlaces: [{ titulo: 'Enlace externo', url: 'https://ejemplo.org/' }],
    boton: 'Botón del cierre',
  },
};

const legal: PaginaLegal = {
  titulo: 'Título legal',
  texto: 'Texto legal, [escríbenos](/contacto).',
};

function crear<T>(pagina: Type<T>): HTMLElement {
  TestBed.configureTestingModule({
    imports: [pagina],
    providers: [
      provideRouter([]),
      {
        provide: PaginasService,
        useValue: {
          portada: signal(portada),
          conocenos: signal(conocenos),
          contacto: signal(contacto),
          joti2026: signal(joti),
          legal: () => signal(legal),
        },
      },
      { provide: SeccionesService, useValue: { todas: signal([]), porSlug: () => undefined } },
      { provide: NoticiasService, useValue: { todas: signal([]), cuerpo: () => '' } },
    ],
  });
  const fixture = TestBed.createComponent(pagina);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

/** El texto tal como se lee: sin los saltos ni sangrías de la plantilla. */
const leido = (elemento: Element | null | undefined) =>
  elemento?.textContent?.replace(/\s+/g, ' ').trim();

describe('Textos de las páginas', () => {
  it('portada', () => {
    const pagina = crear(HomePage);

    expect(leido(pagina.querySelector('h1'))).toBe('Título de portada');
    for (const texto of [
      'Entradilla de portada',
      'Texto de inscripciones',
      'Punto dos',
      'Texto de radio',
      'Enlace de ramas',
      'Botón cuatro',
    ]) {
      expect(pagina.textContent).toContain(texto);
    }
    expect(pagina.querySelector('a[href="https://ejemplo.org/radio"] path')).not.toBeNull();
  });

  it('Conócenos', () => {
    const pagina = crear(ConocenosPage);

    expect(leido(pagina.querySelector('h1'))).toBe('Título de conócenos');
    expect(pagina.textContent).toContain('Texto de idea');
    expect(pagina.textContent).toContain('Texto de kraal');
    expect(pagina.textContent).toContain('Texto de tarjeta de preinscripción');
  });

  it('Contacto', () => {
    const pagina = crear(ContactoPage);

    expect(leido(pagina.querySelector('h1'))).toBe('Título de contacto');
    expect(pagina.querySelectorAll('address br')).toHaveLength(1);
    expect(leido(pagina.querySelector('address'))).toContain('Línea dos');
    expect(leido(pagina.querySelector('h1 + p'))).toBe('Mira la otra página.');
    expect(pagina.querySelector('h1 + p a')?.getAttribute('href')).toBe('/preinscripcion');
    expect(leido(pagina.querySelector('dd'))).toBe('Respuesta destacada.');
  });

  it('Jota-Joti', () => {
    const pagina = crear(Joti2026Page);

    expect(leido(pagina.querySelector('h1'))).toBe('Título de la edición');
    expect(pagina.textContent).toContain('Tercer párrafo.');
    expect(leido(pagina.querySelector('strong.text-tinta'))).toBe('negrita');
    expect(pagina.querySelector('a[href="https://ejemplo.org/"]')).not.toBeNull();
  });

  const legales = [AvisoLegalPage, PrivacidadPage, CookiesPage, AccesibilidadPage];

  it.each(SLUGS_LEGALES.map((slug, i) => [slug, legales[i]] as const))('%s', (_, componente) => {
    const pagina = crear(componente as Type<unknown>);

    expect(pagina.querySelectorAll('h1')).toHaveLength(1);
    expect(leido(pagina.querySelector('h1'))).toBe('Título legal');
    expect(leido(pagina.querySelector('p'))).toBe('Texto legal, escríbenos.');
    expect(pagina.querySelector('p a')?.getAttribute('href')).toBe('/contacto');
  });
});
