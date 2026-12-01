import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideLocationMocks } from '@angular/common/testing';

import { App } from './app';

@Component({ template: '' })
class PaginaVacia {}

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([
          { path: 'conocenos', component: PaginaVacia },
          { path: 'ramas', component: PaginaVacia },
        ]),
        provideLocationMocks(),
      ],
    }).compileComponents();
    // jsdom no lo implementa.
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  async function crearEn(ruta: string) {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    await router.navigateByUrl(ruta);
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    const salto = elemento.querySelector<HTMLAnchorElement>('a[href$="#contenido"]')!;
    return { fixture, router, salto, principal: elemento.querySelector('main')! };
  }

  it('el skip link apunta a la página en la que se está', async () => {
    const { fixture, router, salto } = await crearEn('/conocenos');

    expect(salto.textContent?.trim()).toBe('Saltar al contenido principal');
    expect(salto.getAttribute('href')).toBe('/conocenos/#contenido');

    await router.navigateByUrl('/ramas#lobatos');
    fixture.detectChanges();
    expect(salto.getAttribute('href')).toBe('/ramas/#contenido');

    await router.navigateByUrl('/ramas?vista=lista');
    fixture.detectChanges();
    expect(salto.getAttribute('href')).toBe('/ramas/?vista=lista#contenido');
  });

  it('es el primer enlace de la página y está dentro de la cabecera', async () => {
    const { fixture, salto } = await crearEn('/conocenos');
    const elemento = fixture.nativeElement as HTMLElement;

    expect(elemento.querySelector('a, button')).toBe(salto);
    expect(salto.closest('header')).not.toBeNull();
  });

  it('al pulsarlo lleva el foco al contenido sin cambiar de ruta', async () => {
    const { router, salto, principal } = await crearEn('/conocenos');
    const clic = new MouseEvent('click', { bubbles: true, cancelable: true });

    salto.dispatchEvent(clic);

    expect(clic.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(principal);
    expect(principal.scrollIntoView).toHaveBeenCalled();
    expect(router.url).toBe('/conocenos');
  });

  it('con Ctrl deja que el navegador abra el enlace', async () => {
    const { salto, principal } = await crearEn('/conocenos');
    const clic = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    // jsdom intentaría navegar: se corta después de que responda la app.
    let cancelado: boolean | undefined;
    document.addEventListener(
      'click',
      (evento) => {
        cancelado = evento.defaultPrevented;
        evento.preventDefault();
      },
      { once: true },
    );

    salto.dispatchEvent(clic);

    expect(cancelado).toBe(false);
    expect(document.activeElement).not.toBe(principal);
  });
});
