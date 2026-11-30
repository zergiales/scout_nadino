import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { PaginaPreinscripcion } from '../core/models/pagina';
import { PaginasService } from '../core/services/paginas.service';
import PreinscripcionPage from './preinscripcion.page';

const textos: PaginaPreinscripcion = {
  etiqueta: 'Ronda de prueba',
  titulo: 'Título de prueba',
  intro: 'Esto **no** es la inscripción.',
  pasos: {
    titulo: 'Pasos de prueba',
    lista: [{ titulo: 'Primer paso', texto: 'Texto del paso.' }],
    nota: 'Nota de prueba.',
  },
};

describe('PreinscripcionPage', () => {
  let pagina: any;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PreinscripcionPage],
      providers: [
        provideRouter([]),
        { provide: PaginasService, useValue: { preinscripcion: signal(textos) } },
      ],
    }).compileComponents();

    pagina = TestBed.createComponent(PreinscripcionPage).componentInstance;
  });

  it('pinta los textos que le da el servicio', () => {
    const fixture = TestBed.createComponent(PreinscripcionPage);
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;

    expect(elemento.querySelector('h1')?.textContent?.trim()).toBe('Título de prueba');
    expect(elemento.querySelector('strong')?.textContent).toBe('no');
    expect(elemento.textContent).toContain('Esto no es la inscripción.');
    expect(elemento.querySelectorAll('aside li')).toHaveLength(1);
    expect(elemento.textContent).toContain('Nota de prueba.');
  });

  it('con el formulario vacío lista un error por cada campo obligatorio', () => {
    pagina.enviar();

    expect(pagina.errores().map((e: { campo: string }) => e.campo)).toEqual([
      'adulto',
      'email',
      'telefono',
      'anyoNacimiento',
      'privacidad',
    ]);
    expect(pagina.enviado()).toBe(false);
  });

  it('rechaza un correo sin arroba', () => {
    pagina.formulario.patchValue({
      adulto: 'Ana Pérez',
      email: 'ana.ejemplo.com',
      telefono: '600000000',
      anyoNacimiento: '2016',
      privacidad: true,
    });
    pagina.enviar();

    expect(pagina.errores().length).toBe(1);
    expect(pagina.errores()[0].campo).toBe('email');
  });

  it('no da por enviado nada si no se acepta la privacidad', () => {
    pagina.formulario.patchValue({
      adulto: 'Ana Pérez',
      email: 'ana@ejemplo.com',
      telefono: '600000000',
      anyoNacimiento: '2016',
      privacidad: false,
    });
    pagina.enviar();

    expect(pagina.errores()[0].campo).toBe('privacidad');
    expect(pagina.enviado()).toBe(false);
  });

  it('con todo relleno no quedan errores', () => {
    pagina.formulario.patchValue({
      adulto: 'Ana Pérez',
      email: 'ana@ejemplo.com',
      telefono: '600000000',
      anyoNacimiento: '2016',
      observaciones: 'Viene con una amiga.',
      privacidad: true,
    });
    pagina.enviar();

    expect(pagina.errores()).toEqual([]);
    expect(pagina.enviado()).toBe(true);
  });
});
