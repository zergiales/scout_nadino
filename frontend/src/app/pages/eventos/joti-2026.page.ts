import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RouteMeta } from '@analogjs/router';

import { PaginasService } from '../../core/services/paginas.service';
import { MapaConexiones } from '../../shared/ui/mapa-conexiones';
import { TextoRico } from '../../shared/ui/texto-rico';

export const routeMeta: RouteMeta = {
  title: 'Jota-Joti 2026 · Grupo Scout Nadino',
};

/**
 * Página del Jota-Joti 2026, ya celebrado (16-18 de octubre de 2026).
 *
 * Los textos vienen de `src/content/paginas/joti-2026.md`. No van en
 * `content/eventos/` porque ese `.md` es el del calendario, y ninguno puede
 * dar la misma ruta que esta página (ver `app/rutas.spec.ts`).
 */
@Component({
  selector: 'app-joti-2026',
  imports: [RouterLink, MapaConexiones, TextoRico],
  template: `
    @let p = pagina();
    <section class="relative isolate">
      <div
        aria-hidden="true"
        class="absolute -top-10 -left-20 -z-10 h-72 w-72 rounded-full bg-marca/25 blur-3xl"
      ></div>
      <p
        class="m-0 inline-block rounded-full bg-marca-suave px-3 py-1 text-sm font-bold text-marca"
      >
        {{ p.fechas }}
      </p>
      <h1 class="mt-4 mb-0 text-4xl font-extrabold text-marca sm:text-5xl">
        {{ p.titulo }}
      </h1>
      <p class="mt-4 max-w-2xl text-lg text-tinta-suave sm:text-xl">
        {{ p.intro }}
      </p>
    </section>

    <div class="mt-10 grid items-start gap-10 md:grid-cols-2">
      <div>
        @for (apartado of p.apartados; track $index) {
          <h2
            class="text-2xl font-extrabold text-marca"
            [class]="$first ? 'm-0' : 'mt-10 mb-0'"
          >
            {{ apartado.titulo }}
          </h2>
          @for (parrafo of apartado.parrafos; track $index) {
            <p
              class="text-tinta-suave"
              [class.mt-3]="$first"
              [appTextoRico]="parrafo"
              claseNegrita="text-tinta"
            ></p>
          }
        }
      </div>

      <div class="relative">
        <div
          aria-hidden="true"
          class="absolute inset-8 -z-10 rounded-full bg-marca/30 blur-3xl"
        ></div>
        <div
          class="rounded-3xl border border-superficie/70 bg-superficie/50 p-4 shadow-xl shadow-marca/10 backdrop-blur-xl sm:p-6"
        >
          <app-mapa-conexiones />
        </div>
      </div>
    </div>

    <section
      aria-labelledby="titulo-siguiente"
      class="mt-16 rounded-3xl bg-marca-suave px-6 py-10 sm:px-10"
    >
      <h2 id="titulo-siguiente" class="m-0 text-2xl font-extrabold text-marca">
        {{ p.cierre.titulo }}
      </h2>
      <p class="mt-3 max-w-2xl text-tinta-suave">
        {{ p.cierre.texto }}
      </p>
      <ul class="mt-4 mb-0 flex list-none flex-col gap-3 p-0 sm:flex-row sm:gap-6">
        @for (enlace of p.cierre.enlaces; track $index) {
          <li>
            <a [href]="enlace.url" rel="noopener noreferrer" class="font-bold text-marca">
              {{ enlace.titulo }}
            </a>
          </li>
        }
      </ul>
      <p class="mt-8 mb-0">
        <a
          routerLink="/preinscripcion"
          class="inline-block rounded-lg bg-marca px-6 py-3 font-bold text-sobre-marca no-underline shadow-lg shadow-marca/25 transition hover:bg-marca-oscuro motion-safe:hover:-translate-y-0.5"
        >
          {{ p.cierre.boton }}
        </a>
      </p>
    </section>
  `,
})
export default class Joti2026Page {
  protected readonly pagina = inject(PaginasService).joti2026;
}
