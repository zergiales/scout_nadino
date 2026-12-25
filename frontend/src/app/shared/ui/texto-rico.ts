import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { trocear } from '../../core/texto-rico';

/**
 * Pinta un texto con `**negrita**` y `[enlaces](/ruta)` dentro del propio
 * elemento (`<p [appTextoRico]="…">`), sin envoltorios.
 *
 * La plantilla va en una sola línea a propósito: un salto de línea entre los
 * bloques metería espacios que no están en el texto (p. ej. antes de un punto).
 */
@Component({
  // De atributo a propósito: el texto va dentro del <p>, <dd>… de la página.
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: '[appTextoRico]',
  imports: [RouterLink],
  template: `@for (trozo of trozos(); track $index) {@switch (trozo.tipo) {@case ('negrita') {<strong [class]="claseNegrita()">{{ trozo.texto }}</strong>}@case ('interno') {<a [routerLink]="trozo.ruta" [class]="claseEnlace()">{{ trozo.texto }}</a>}@case ('directo') {<a [href]="trozo.url" [class]="claseEnlace()">{{ trozo.texto }}</a>}@case ('externo') {<a [href]="trozo.url" rel="noopener noreferrer" [class]="claseEnlace()">{{ trozo.texto }}</a>}@default {<ng-container>{{ trozo.texto }}</ng-container>}}}`,
})
export class TextoRico {
  readonly appTextoRico = input.required<string>();
  readonly claseNegrita = input('');
  readonly claseEnlace = input('font-bold text-marca');

  protected readonly trozos = computed(() => trocear(this.appTextoRico()));
}
