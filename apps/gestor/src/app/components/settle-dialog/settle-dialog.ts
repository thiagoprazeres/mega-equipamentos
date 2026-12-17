import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { GestorApiService } from '../../services/gestor-api.service';

export interface DayReceivable {
  id: number; contract: string; contractId?: number | null; customerId: number | null; customer: string;
  dueDate: string; cents: number;
  paid?: boolean; paidOn?: string | null; paidCents?: number | null; paymentMethod?: string | null;
}

export const SETTLE_METHODS = [
  { value: 'pix', label: 'PIX' },
  { value: 'cash', label: 'Dinheiro' },
  { value: 'bank_transfer', label: 'Transferência' },
  { value: 'boleto', label: 'Boleto' },
  { value: 'credit_card', label: 'Cartão de crédito' },
  { value: 'debit_card', label: 'Cartão de débito' },
  { value: 'other', label: 'Outro' },
] as const;

export function methodLabel(value: string | null | undefined): string {
  return SETTLE_METHODS.find((m) => m.value === value)?.label ?? '';
}

/** Diálogo de baixa de uma parcela: data, valor recebido, forma e observação. */
@Component({
  selector: 'app-settle-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, FormsModule, ButtonModule, Dialog, InputNumber, InputText, Message, Select],
  template: `
    <p-dialog header="Dar baixa na parcela" [modal]="true" [visible]="!!receivable()"
      (visibleChange)="!$event && close()" [closable]="!saving()"
      [style]="{ width: '30rem', maxWidth: 'calc(100vw - 2rem)' }">
      @if (receivable(); as r) {
        <p class="lead">Contrato <strong>{{ r.contract }}</strong> de {{ r.customer || 'cliente' }} ·
          parcela de {{ r.cents / 100 | currency:'BRL' }}.</p>
        @if (error()) { <p-message severity="error">{{ error() }}</p-message> }
        <div class="fields">
          <label for="settle-date">Data do pagamento</label>
          <input pInputText id="settle-date" type="date" [max]="today()" [ngModel]="paidOn()" (ngModelChange)="paidOn.set($event)" />
          <label for="settle-value">Valor recebido</label>
          <p-inputnumber inputId="settle-value" mode="currency" currency="BRL" locale="pt-BR"
            [ngModel]="amount()" (ngModelChange)="amount.set($event)" [min]="0" />
          <label for="settle-method">Forma de pagamento</label>
          <p-select inputId="settle-method" [options]="methods" optionLabel="label" optionValue="value"
            [ngModel]="method()" (ngModelChange)="method.set($event)" placeholder="Escolha" />
          <label for="settle-note">Observação</label>
          <input pInputText id="settle-note" maxlength="500" [ngModel]="note()" (ngModelChange)="note.set($event)"
            placeholder="Opcional" />
        </div>
        @if (differs()) { <small class="warn">O valor recebido é diferente do valor da parcela.</small> }
      }
      <ng-template #footer>
        <p-button label="Cancelar" severity="secondary" [disabled]="saving()" (onClick)="close()" />
        <p-button label="Confirmar baixa" [loading]="saving()" [disabled]="!valid()" (onClick)="save()" />
      </ng-template>
    </p-dialog>`,
  styles: `
    .lead { margin-bottom: .75rem; }
    .fields { display: grid; grid-template-columns: 1fr; gap: .25rem; margin-top: .75rem; }
    .fields label { font-size: .8125rem; font-weight: 600; color: #334155; margin-top: .5rem; }
    .fields input, .fields p-select, .fields p-inputnumber { width: 100%; }
    .warn { display: block; margin-top: .75rem; color: #92400e; }
  `,
})
export class SettleDialog {
  private readonly api = inject(GestorApiService);
  readonly receivable = input<DayReceivable | null>(null);
  readonly today = input.required<string>();
  readonly closed = output<void>();
  readonly settled = output<DayReceivable>();

  protected readonly methods = [...SETTLE_METHODS];
  protected readonly paidOn = signal('');
  protected readonly amount = signal<number | null>(null);
  protected readonly method = signal<string | null>(null);
  protected readonly note = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  protected readonly cents = computed(() => Math.round((this.amount() ?? 0) * 100));
  protected readonly differs = computed(() => !!this.receivable() && this.cents() > 0 && this.cents() !== this.receivable()!.cents);
  protected readonly valid = computed(() =>
    !!this.paidOn() && this.paidOn() <= this.today() && this.cents() > 0 && !!this.method() && !this.saving());

  constructor() {
    effect(() => {
      const r = this.receivable();
      if (!r) return;
      this.paidOn.set(this.today());
      this.amount.set(r.cents / 100);
      this.method.set('pix');
      this.note.set('');
      this.error.set('');
    });
  }

  protected close() {
    if (!this.saving()) this.closed.emit();
  }

  protected async save() {
    const r = this.receivable();
    if (!r || !this.valid()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.api.request(`/receivables/${r.id}/settle`, {
        method: 'POST',
        body: { paidOn: this.paidOn(), cents: this.cents(), method: this.method(), note: this.note().trim() },
      });
      this.settled.emit({ ...r, paid: true, paidOn: this.paidOn(), paidCents: this.cents(), paymentMethod: this.method() });
    } catch (e) {
      this.error.set(e instanceof Error && e.message ? e.message : 'Não foi possível dar baixa.');
    } finally {
      this.saving.set(false);
    }
  }
}
