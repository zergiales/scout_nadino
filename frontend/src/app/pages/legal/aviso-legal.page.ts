import { Component, inject } from '@angular/core';
import { RouteMeta } from '@analogjs/router';

import { PaginasService } from '../../core/services/paginas.service';
import { TextoRico } from '../../shared/ui/texto-rico';

export const routeMeta: RouteMeta = {
  title: 'Aviso legal · Grupo Scout Nadino',
};

@Component({
  selector: 'app-aviso-legal',
  imports: [TextoRico],
  template: `
    @let p = pagina();
    <h1 class="m-0 text-3xl font-bold text-marca">{{ p.titulo }}</h1>

    <p class="mt-4 max-w-2xl text-lg text-tinta-suave" [appTextoRico]="p.texto"></p>
  `,
})
export default class AvisoLegalPage {
  protected readonly pagina = inject(PaginasService).legal('aviso-legal');
}
