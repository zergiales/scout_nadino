import { Component, DOCUMENT, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

interface EnlaceNav {
  ruta: string;
  texto: string;
  /** Solo para «Inicio»: si no, `/` quedaría activo en todas las rutas. */
  exacta?: boolean;
}

/**
 * Cabecera con la navegación principal. La lista de enlaces es la de
 * `docs/frontend/paginas.md` (máximo 6, y está lleno). El Jota-Joti salió al
 * entrar Calendario y ahora se llega a él desde allí; Contacto ocupa el hueco
 * que dejó Preinscripción. Para meter otro habrá que sacar uno.
 *
 * «Acceso Responsables» (al backoffice) no cuenta como enlace del menú: va
 * aparte, como botón con icono, y lleva a /acceso, la puerta del backoffice
 * (ADR-0003).
 *
 * El botón de tema alterna entre oscuro (por defecto) y claro: cambia
 * data-tema en <html> y lo guarda en localStorage. El primer pintado lo
 * resuelve el script en línea de index.html; aquí solo se lee lo que dejó.
 *
 * El menú móvil es un toggle propio en vez del CDK: no hace falta overlay ni
 * foco atrapado para una lista de cuatro enlaces, y así no se añade una
 * dependencia más.
 */
@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive],
  host: {
    // El sticky va en el host y no en <header>: un elemento sticky solo se
    // mueve dentro de su padre, y el host mide lo mismo que la cabecera.
    class: 'sticky top-0 z-40 block',
    '(document:keydown.escape)': 'cerrar()',
  },
  template: `
    <header
      class="border-b-2 border-marca bg-superficie/75 backdrop-blur-md"
    >
      <!-- El skip link, que lo pone el shell: es lo primero que recibe el foco. -->
      <ng-content />

      <!-- Todo en una línea: logo, menú, tema y acceso. Por debajo de lg el
           menú se pliega tras el botón «Menú» (seis enlaces no caben), y por
           debajo de sm el nombre del grupo solo lo oye el lector de pantalla
           para que logo y botones quepan a 320 px. -->
      <div
        class="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-2 gap-y-4 px-4 py-4 lg:flex-nowrap xl:max-w-6xl"
      >
        <a
          routerLink="/"
          class="flex shrink-0 items-center gap-3 text-lg font-bold whitespace-nowrap text-marca no-underline hover:underline"
        >
          <!-- alt vacío: el texto del enlace ya lo nombra -->
          <img
            src="/img/logo-nadino.jpeg"
            alt=""
            width="56"
            height="56"
            class="h-14 w-14 rounded-md"
          />
          <span class="max-sm:sr-only">Grupo Scout Nadino</span>
        </a>

        <!-- Tema, acceso y botón de menú. En escritorio van al final, a la
             derecha del menú; en móvil, junto al botón para que siempre se
             vean. -->
        <div class="flex shrink-0 items-center gap-2 lg:order-last">
          <!-- Nombre fijo con aria-pressed: el lector anuncia «Modo oscuro,
               activado/desactivado». El icono es el del tema actual: la luna
               gira y se encoge mientras el sol entra, y al revés. -->
          <button
            type="button"
            class="relative grid h-11 w-11 place-items-center rounded-full border-2 border-marca text-marca transition-colors duration-300 hover:bg-marca hover:text-sobre-marca"
            [attr.aria-pressed]="oscuro()"
            (click)="alternarTema()"
          >
            <svg
              viewBox="0 0 24 24"
              class="col-start-1 row-start-1 h-5 w-5 fill-none stroke-current transition duration-500 ease-rebote"
              [class]="oscuro() ? 'scale-100 rotate-0 opacity-100' : 'scale-0 -rotate-90 opacity-0'"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />
            </svg>
            <svg
              viewBox="0 0 24 24"
              class="col-start-1 row-start-1 h-5 w-5 fill-none stroke-current transition duration-500 ease-rebote"
              [class]="oscuro() ? 'scale-0 rotate-90 opacity-0' : 'scale-100 rotate-0 opacity-100'"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <circle cx="12" cy="12" r="4" />
              <path
                d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
              />
            </svg>
            <span class="sr-only">Modo oscuro</span>
          </button>

          <!-- Acceso al backoffice: lleva a /acceso, la puerta (ADR-0003).
               El texto se ve desde xl; antes solo el icono, con el mismo
               nombre para el lector de pantalla. -->
          <a
            routerLink="/acceso"
            routerLinkActive="bg-marca text-sobre-marca"
            ariaCurrentWhenActive="page"
            class="inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-full border-2 border-marca px-2.5 text-sm font-semibold whitespace-nowrap text-marca no-underline transition-colors duration-300 hover:bg-marca hover:text-sobre-marca xl:px-3"
            (click)="cerrar()"
          >
            <svg
              viewBox="0 0 24 24"
              class="h-5 w-5 shrink-0 fill-none stroke-current"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
              <path d="M12 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8" />
            </svg>
            <span class="max-xl:sr-only">Acceso Responsables</span>
          </a>

          <button
            type="button"
            class="rounded border-2 border-marca px-3 py-2 text-sm font-semibold text-marca transition-colors hover:bg-marca hover:text-sobre-marca lg:hidden"
            [attr.aria-expanded]="abierto()"
            aria-controls="menu-principal"
            (click)="alternar()"
          >
            {{ abierto() ? 'Cerrar' : 'Menú' }}
          </button>
        </div>

        <nav
          id="menu-principal"
          aria-label="Navegación principal"
          class="w-full max-lg:motion-safe:animate-menu-entra lg:block lg:w-auto"
          [class.hidden]="!abierto()"
        >
          <ul
            class="m-0 flex list-none flex-col gap-1 p-0 lg:flex-row lg:items-center lg:gap-0.5"
          >
            @for (enlace of enlaces; track enlace.ruta) {
              <li>
                <a
                  [routerLink]="enlace.ruta"
                  routerLinkActive="bg-marca-suave font-bold after:scale-x-100"
                  [routerLinkActiveOptions]="{ exact: !!enlace.exacta }"
                  ariaCurrentWhenActive="page"
                  class="relative block rounded px-3 py-2 whitespace-nowrap text-marca no-underline lg:px-2.5 transition-colors duration-200 after:absolute after:inset-x-3 after:bottom-1 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-marca after:transition-transform after:duration-300 hover:bg-marca-suave hover:after:scale-x-100"
                  (click)="cerrar()"
                >
                  {{ enlace.texto }}
                </a>
              </li>
            }
            <!-- Botón de Preinscripción quitado del menú por ahora: quedaba raro
                 junto a los demás. Se sigue llegando desde la portada, Ramas,
                 Conócenos y el pie. Para recuperarlo, descomenta el <li>.
            <li>
              <a
                routerLink="/preinscripcion"
                routerLinkActive="underline"
                ariaCurrentWhenActive="page"
                class="block rounded bg-marca px-3 py-2 font-semibold text-sobre-marca no-underline shadow-sm transition duration-200 hover:bg-marca-oscuro hover:shadow-md motion-safe:hover:-translate-y-0.5"
                (click)="cerrar()"
              >
                Preinscripción
              </a>
            </li>
            -->
          </ul>
        </nav>
      </div>
    </header>
  `,
})
export class Header {
  private readonly documento = inject(DOCUMENT);

  protected readonly abierto = signal(false);
  protected readonly oscuro = signal(
    this.documento.documentElement.getAttribute('data-tema') !== 'claro',
  );

  protected readonly enlaces: EnlaceNav[] = [
    { ruta: '/', texto: 'Inicio', exacta: true },
    { ruta: '/conocenos', texto: 'Conócenos' },
    { ruta: '/ramas', texto: 'Ramas' },
    { ruta: '/eventos', texto: 'Calendario' },
    { ruta: '/documentos', texto: 'Documentos' },
    { ruta: '/contacto', texto: 'Contacto' },
  ];

  protected alternarTema(): void {
    const tema = this.oscuro() ? 'claro' : 'oscuro';
    this.oscuro.set(tema === 'oscuro');
    this.documento.documentElement.setAttribute('data-tema', tema);
    try {
      localStorage.setItem('tema', tema);
    } catch {
      // Sin almacenamiento (modo privado estricto): el tema dura lo que la
      // pestaña, que también vale.
    }
  }

  protected alternar(): void {
    this.abierto.update((v) => !v);
  }

  protected cerrar(): void {
    this.abierto.set(false);
  }
}
