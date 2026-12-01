import { Component, inject } from '@angular/core';
import { RouteMeta } from '@analogjs/router';

import { PaginasService } from '../../core/services/paginas.service';
import { TextoRico } from '../../shared/ui/texto-rico';

export const routeMeta: RouteMeta = {
  title: 'Cookies · Grupo Scout Nadino',
};

@Component({
  selector: 'app-cookies',
  imports: [TextoRico],
  template: `
    @let p = pagina();
    <h1 class="m-0 text-3xl font-bold text-marca">{{ p.titulo }}</h1>

    <p class="mt-4 max-w-2xl text-lg text-tinta-suave" [appTextoRico]="p.texto"></p>
  `,
})
export default class CookiesPage {
  protected readonly pagina = inject(PaginasService).legal('cookies');
}
