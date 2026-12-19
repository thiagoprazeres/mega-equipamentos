import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { SelectButton } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { Tooltip } from 'primeng/tooltip';
import { GestorApiService } from '../../services/gestor-api.service';
import { StaffAccessService } from '../../services/staff-access.service';
import { whatsappLink } from '../gestor-leads/lead-attention';
import { matchesSearchQuery } from '../../utils/search';

export interface LateReturn {
  id: number; number: string; customerId: number | null; customer: string; endDate: string; daysLate: number;
  /** Nulo quando o perfil não pode ver o financeiro. */
  totalCents: number | null; phone: string | null; address: string; items: string; laterContract: string | null;
}
type Age = 'todos' | 'semana' | 'mes' | 'trimestre' | 'antigos';
type Outcome = 'returned' | 'renewed';

const AGES: { value: Age; label: string; min: number; max: number }[] = [
  { value: 'todos', label: 'Todos', min: 1, max: Infinity },
  { value: 'semana', label: 'Até 7 dias', min: 1, max: 7 },
  { value: 'mes', label: '8 a 30 dias', min: 8, max: 30 },
  { value: 'trimestre', label: '31 a 90 dias', min: 31, max: 90 },
  { value: 'antigos', label: 'Mais de 90 dias', min: 91, max: Infinity },
];

@Component({
  selector: 'app-gestor-devolucoes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink, ButtonModule, Dialog, InputText, Message, SelectButton,
    TableModule, Tag, ToggleSwitch, Tooltip],
  templateUrl: './gestor-devolucoes.html',
  styleUrl: './gestor-devolucoes.css',
})
export class GestorDevolucoesPage implements OnInit {
  private readonly api = inject(GestorApiService);
  protected readonly whatsapp = whatsappLink;
  protected readonly access = inject(StaffAccessService);
  protected readonly canAct = computed(() => this.access.can('logistics.write'));

  protected readonly rows = signal<LateReturn[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly feedback = signal('');
  protected readonly saving = signal(false);
  protected readonly age = signal<Age>('todos');
  protected readonly onlyLater = signal(false);
  protected readonly query = signal('');
  protected selected: LateReturn[] = [];
  protected readonly confirm = signal<{ outcome: Outcome; items: LateReturn[] } | null>(null);

  protected readonly ageOptions = computed(() => AGES.map(a => ({
    value: a.value, label: `${a.label} (${this.rows().filter(r => r.daysLate >= a.min && r.daysLate <= a.max).length})`,
  })));
  protected readonly laterCount = computed(() => this.rows().filter(r => r.laterContract).length);
  protected readonly visible = computed(() => {
    const range = AGES.find(a => a.value === this.age())!;
    const q = this.query();
    return this.rows().filter(r => r.daysLate >= range.min && r.daysLate <= range.max
      && (!this.onlyLater() || !!r.laterContract)
      && matchesSearchQuery(q, [r.customer, r.number, r.items, r.address, r.phone, r.laterContract]));
  });

  async ngOnInit() {
    await this.load();
  }

  protected severity(days: number): 'warn' | 'danger' | 'secondary' {
    return days <= 7 ? 'warn' : days <= 90 ? 'danger' : 'secondary';
  }

  protected setAge(value: Age) {
    this.age.set(value);
    this.selected = [];
  }

  protected ask(outcome: Outcome, items: LateReturn[]) {
    if (items.length) this.confirm.set({ outcome, items });
  }

  protected async resolve() {
    const c = this.confirm();
    if (!c) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const { updated } = await this.api.request<{ updated: number }>('/rental-contracts/late/resolve', {
        method: 'POST', body: { ids: c.items.map(i => i.id), outcome: c.outcome },
      });
      const done = new Set(c.items.map(i => i.id));
      this.rows.update(rows => rows.filter(r => !done.has(r.id)));
      this.selected = [];
      this.feedback.set(`${updated} contrato(s) marcado(s) como ${c.outcome === 'returned' ? 'coletado(s)' : 'renovado(s)'}.`);
      this.confirm.set(null);
    } catch (e) {
      this.error.set(e instanceof Error && e.message ? e.message : 'Não foi possível dar baixa.');
    } finally {
      this.saving.set(false);
    }
  }

  private async load() {
    this.loading.set(true);
    try {
      this.rows.set(await this.api.request<LateReturn[]>('/rental-contracts/late'));
    } catch (e) {
      this.error.set(e instanceof Error && e.message ? e.message : 'Não foi possível carregar as devoluções.');
    } finally {
      this.loading.set(false);
    }
  }
}
