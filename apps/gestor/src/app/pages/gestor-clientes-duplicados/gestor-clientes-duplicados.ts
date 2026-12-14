import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LucideArrowLeft as ArrowLeft, LucideArrowLeftRight as Swap, LucideDynamicIcon } from '@lucide/angular';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { SelectButton } from 'primeng/selectbutton';
import { Tag } from 'primeng/tag';
import { FormsModule } from '@angular/forms';

import { CustomerService, type DuplicatePair } from '../../services/customer.service';

type ReasonFilter = 'todos' | DuplicatePair['reason'];

@Component({
  selector: 'app-gestor-clientes-duplicados',
  imports: [DatePipe, FormsModule, RouterLink, LucideDynamicIcon, Button, Message, SelectButton, Tag],
  templateUrl: './gestor-clientes-duplicados.html',
  styleUrl: './gestor-clientes-duplicados.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GestorClientesDuplicadosPage implements OnInit {
  private readonly customers = inject(CustomerService);
  protected readonly ArrowLeft = ArrowLeft;
  protected readonly Swap = Swap;
  protected readonly reasonLabel = { documento: 'Mesmo CPF/CNPJ', telefone: 'Mesmo telefone', nome: 'Mesmo nome' } as const;

  protected readonly pairs = signal<DuplicatePair[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal<string | null>(null);
  protected readonly error = signal('');
  protected readonly done = signal(0);
  protected filter: ReasonFilter = 'todos';
  protected readonly filterValue = signal<ReasonFilter>('todos');
  protected readonly visible = computed(() => {
    const f = this.filterValue();
    return this.pairs().filter(p => f === 'todos' || p.reason === f);
  });
  protected readonly filterOptions = computed(() => {
    const all = this.pairs();
    const n = (r: DuplicatePair['reason']) => all.filter(p => p.reason === r).length;
    return [
      { value: 'todos', label: `Todos (${all.length})` },
      { value: 'documento', label: `CPF/CNPJ (${n('documento')})` },
      { value: 'telefone', label: `Telefone (${n('telefone')})` },
      { value: 'nome', label: `Nome (${n('nome')})` },
    ];
  });

  async ngOnInit() {
    try {
      this.pairs.set(await this.customers.listDuplicates());
    } catch {
      this.error.set('Não foi possível carregar os cadastros duplicados.');
    } finally {
      this.loading.set(false);
    }
  }

  protected key(pair: DuplicatePair) {
    return `${Math.min(pair.keep.id, pair.drop.id)}-${Math.max(pair.keep.id, pair.drop.id)}`;
  }

  protected swap(pair: DuplicatePair) {
    this.pairs.update(list => list.map(p => p === pair ? { ...p, keep: p.drop, drop: p.keep } : p));
  }

  protected async merge(pair: DuplicatePair) {
    const ok = confirm(`Mesclar "${pair.drop.nome}" (#${pair.drop.id}) em "${pair.keep.nome}" (#${pair.keep.id})?\n\n`
      + `Leads, orçamentos e contratos passam para #${pair.keep.id}, os campos vazios são completados e o cadastro #${pair.drop.id} é removido. `
      + 'Uma cópia dele fica guardada no histórico de mesclas.');
    if (!ok) return;
    await this.run(pair, () => this.customers.mergePeople(pair.keep.id, pair.drop.id), () => {
      const { keep, drop } = pair;
      // Pares com o cadastro removido passam a apontar para o mantido.
      this.pairs.update(list => list
        .filter(p => p !== pair)
        .map(p => p.keep.id === drop.id ? { ...p, keep } : p.drop.id === drop.id ? { ...p, drop: keep } : p)
        .filter(p => p.keep.id !== p.drop.id)
        .filter((p, i, all) => all.findIndex(q => this.key(q) === this.key(p)) === i));
    });
  }

  protected async distinct(pair: DuplicatePair) {
    await this.run(pair, () => this.customers.markDistinct(pair.keep.id, pair.drop.id),
      () => this.pairs.update(list => list.filter(p => p !== pair)));
  }

  private async run(pair: DuplicatePair, action: () => Promise<void>, after: () => void) {
    this.busy.set(this.key(pair));
    this.error.set('');
    try {
      await action();
      after();
      this.done.update(n => n + 1);
    } catch (e) {
      this.error.set(e instanceof Error && e.message ? e.message : 'Não foi possível concluir. Tente de novo.');
    } finally {
      this.busy.set(null);
    }
  }
}
