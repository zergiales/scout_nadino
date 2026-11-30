import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TextoRico } from './shared/ui/texto-rico';

const casos = [
  '[a](/contacto)', '[a](/legal/accesibilidad#x)', '[a](/contacto?x=1)', '[a](/no-existe)', '[a](preinscripcion)',
  '[a] (/contacto)', '[a](/con espacio)', '[a](http://x.org)', '[a](HTTPS://x.org)', '[a](www.x.org)', '[a](#x)',
  '[a](tel:+34000000000)', '[a](mailto:info@scoutsnadino.es)', '[a](javascript:alert(1))', '[a](//evil.example)',
  '[a](/\\evil.example)', '[a](https://x.org/A_(b))', '**[a](/contacto)**', '[**a**](/contacto)', '**sin cerrar',
  '<img src=x onerror=alert(1)>', '[](/contacto)', '[ ](/contacto)', '[a]()',
];

@Component({ imports: [TextoRico], template: `@for (c of casos; track $index) {<p [appTextoRico]="c"></p>}` })
class Anfitrion { casos = casos; }

describe('QA: enlaces mal escritos', () => {
  it('muestra cómo sale cada caso', () => {
    TestBed.configureTestingModule({ imports: [Anfitrion], providers: [provideRouter([])] });
    const f = TestBed.createComponent(Anfitrion);
    f.detectChanges();
    f.nativeElement.querySelectorAll('p').forEach((p: HTMLElement, i: number) =>
      console.log(JSON.stringify(casos[i]), '->', p.innerHTML.replace(/<!--.*?-->| class="[^"]*"| _ng[\w-]+(="")?/g, '')));
  });
});
