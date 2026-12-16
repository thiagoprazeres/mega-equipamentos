import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { Equipamento } from '../../../../../../packages/catalogo/equipamento';
import { CarrinhoService } from './carrinho.service';

/** Botão "Adicionar ao orçamento" do catálogo e da página do equipamento. */
@Component({
  selector: 'app-adicionar-orcamento',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (inCart()) {
      <a class="btn w-full" [class]="sizeClass()" routerLink="/meu-orcamento">
        {{ size() === 'sm' ? '✓ No orçamento' : '✓ No orçamento · ver pedido' }}
      </a>
    } @else {
      <button type="button" class="btn btn-primary w-full" [class]="sizeClass()" (click)="add()">
        {{ label() }}
      </button>
    }
    @if (message()) {
      <p class="text-error text-xs mt-1" role="alert">{{ message() }}</p>
    }
  `,
})
export class AdicionarOrcamento {
  private readonly carrinho = inject(CarrinhoService);

  readonly equipamento = input.required<Equipamento>();
  readonly label = input('Adicionar ao orçamento');
  readonly size = input<'sm' | 'md'>('md');

  protected readonly message = signal('');
  protected readonly sizeClass = computed(() => (this.size() === 'sm' ? 'btn-sm' : ''));
  protected readonly inCart = computed(
    () => this.carrinho.items().some((i) => i.slug === this.equipamento().slug),
  );

  protected add() {
    if (!this.carrinho.add(this.equipamento())) {
      this.message.set('O orçamento aceita até 10 equipamentos.');
      return;
    }
    this.message.set('');
  }
}
