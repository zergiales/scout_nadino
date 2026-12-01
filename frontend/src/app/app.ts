import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { Header } from './layout/header';
import { Footer } from './layout/footer';

/**
 * Shell de la web: skip link, cabecera, contenido y pie. Cada página pone su
 * propio `<h1>` dentro del `<main>`; aquí no hay ninguno.
 *
 * El skip link lleva delante la ruta actual: con `<base href="/">`, un
 * `#contenido` a secas apunta a la portada. Con JavaScript, además, solo mueve
 * el foco, sin tocar la URL; sin él, el enlace funciona como un ancla normal.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Header, Footer],
  // Sin bloque `styles:` a propósito: los estilos en línea de un componente se
  // compilan como módulo virtual y vitest no sabe resolverlos, así que el
  // layout va con utilidades de Tailwind como el resto del proyecto.
  template: `
    <!-- overflow-x-clip: los fondos difuminados de las páginas no deben
         provocar scroll horizontal. clip, no hidden, para no romper el
         sticky de la cabecera. -->
    <div class="flex min-h-dvh flex-col overflow-x-clip">
      <app-header>
        <!-- Va dentro de la cabecera (landmark «banner»): con la ruta delante,
             axe ya no lo reconoce como skip link y exige que esté en uno. -->
        <a
          [attr.href]="destinoSalto()"
          (click)="saltar($event, contenido)"
          class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-marca focus:px-4 focus:py-2 focus:font-semibold focus:text-sobre-marca"
        >
          Saltar al contenido principal
        </a>
      </app-header>

      <main
        #contenido
        id="contenido"
        tabindex="-1"
        class="mx-auto w-full max-w-5xl grow px-4 py-8"
      >
        <router-outlet />
      </main>

      <app-footer />
    </div>
  `,
})
export class App {
  private readonly router = inject(Router);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((evento) => evento instanceof NavigationEnd),
      map((evento) => evento.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /*
    Con barra final («/ramas/#contenido»): es como se sirve cada página
    prerenderizada (ramas/index.html), así que sin JavaScript es un salto
    dentro de la misma página, sin volver a cargarla.
  */
  protected readonly destinoSalto = computed(
    () => `${this.url().split('#')[0].replace(/^([^?]*?)\/?(\?|$)/, '$1/$2')}#contenido`,
  );

  protected saltar(evento: MouseEvent, contenido: HTMLElement): void {
    // Con Ctrl, Mayús, etc. se abre en otra pestaña o ventana, como cualquier enlace.
    if (evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
    evento.preventDefault();
    contenido.focus();
    contenido.scrollIntoView();
  }
}
