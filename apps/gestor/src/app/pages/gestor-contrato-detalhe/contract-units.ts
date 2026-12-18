import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Message } from 'primeng/message';
import { MultiSelect } from 'primeng/multiselect';
import { GestorApiService } from '../../services/gestor-api.service';

export interface ContractUnitItem {
  itemId: number; equipmentId: number; equipmentName: string; quantity: number;
  assigned: { unitId: number; assetTag: string; outAt: string }[];
  returned: { unitId: number; assetTag: string; outAt: string; returnedAt: string }[];
  options: { unitId: number; assetTag: string; serialNumber: string }[];
}

/** Quais unidades (patrimônio) saíram em cada item de equipamento controlado por unidade. */
@Component({
  selector: 'app-contract-units',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, ButtonModule, Message, MultiSelect],
  template: `
    @if (items().length) {
      <section class="card" aria-labelledby="units-title">
        <h2 id="units-title">Unidades entregues</h2>
        @if (error()) { <p-message severity="error">{{ error() }}</p-message> }
        @for (item of items(); track item.itemId) {
          <div class="item">
            <div class="label">
              <b>{{ item.equipmentName }}</b>
              <small>{{ item.assigned.length }} de {{ item.quantity }} indicada(s)</small>
            </div>
            @if (editable()) {
              <div class="pick">
                <p-multiselect [options]="item.options" optionLabel="assetTag" optionValue="unitId" display="chip"
                  [selectionLimit]="item.quantity" [showToggleAll]="false" [filter]="item.options.length > 8"
                  placeholder="Escolha o patrimônio" emptyMessage="Nenhuma unidade disponível"
                  [ngModel]="picked()[item.itemId]" (ngModelChange)="pick(item.itemId, $event)"
                  [attr.aria-label]="'Unidades de ' + item.equipmentName" />
                @if (changed(item)) {
                  <button pButton type="button" size="small" [loading]="saving() === item.itemId" (click)="save(item)">
                    <span pButtonLabel>Salvar</span></button>
                }
              </div>
            } @else {
              <p class="tags">{{ item.assigned.length ? joinTags(item.assigned) : 'Nenhuma unidade com o cliente.' }}</p>
            }
            @if (item.returned.length) {
              <small class="back">Já devolvidas: {{ joinTags(item.returned) }}</small>
            }
          </div>
        }
        <small class="note">A unidade volta a ficar disponível quando o contrato é devolvido, encerrado ou cancelado.
          Cadastre unidades em <a routerLink="/equipamentos/unidades">Equipamentos › Unidades</a>.</small>
      </section>
    }
  `,
  styles: `
    .item { display: grid; gap: .375rem; padding: .75rem 0; border-bottom: 1px solid #f1f5f9; }
    .label { display: flex; flex-wrap: wrap; gap: .5rem; align-items: baseline; }
    .label small, .back, .note { color: #64748b; font-size: .8125rem; }
    .pick { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; }
    .pick p-multiselect { min-width: 16rem; flex: 1 1 16rem; }
    .tags { color: #334155; }
    .note { display: block; margin-top: .75rem; }
    .note a { color: #004aad; font-weight: 600; }
  `,
})
export class ContractUnits {
  private readonly api = inject(GestorApiService);
  readonly contractId = input.required<number>();
  /** Contrato ativo ou em rascunho e usuário com permissão de editar contratos. */
  readonly editable = input(false);

  protected readonly items = signal<ContractUnitItem[]>([]);
  protected readonly picked = signal<Record<number, number[]>>({});
  protected readonly saving = signal<number | null>(null);
  protected readonly error = signal('');

  constructor() {
    effect(() => void this.load(this.contractId()));
  }

  protected joinTags(list: { assetTag: string }[]) {
    return [...new Set(list.map(u => u.assetTag))].join(', ');
  }

  protected pick(itemId: number, unitIds: number[] | null) {
    this.picked.set({ ...this.picked(), [itemId]: unitIds ?? [] });
  }

  protected changed(item: ContractUnitItem) {
    const now = [...(this.picked()[item.itemId] ?? [])].sort();
    const before = item.assigned.map(u => u.unitId).sort();
    return now.join() !== before.join();
  }

  protected async save(item: ContractUnitItem) {
    this.saving.set(item.itemId);
    this.error.set('');
    try {
      this.apply(await this.api.request<ContractUnitItem[]>(`/rental-contracts/${this.contractId()}/units`, {
        method: 'POST', body: { itemId: item.itemId, unitIds: this.picked()[item.itemId] ?? [] },
      }));
    } catch (e) {
      this.error.set(e instanceof Error && e.message ? e.message : 'Não foi possível salvar as unidades.');
    } finally {
      this.saving.set(null);
    }
  }

  private apply(items: ContractUnitItem[]) {
    this.items.set(items);
    this.picked.set(Object.fromEntries(items.map(i => [i.itemId, i.assigned.map(u => u.unitId)])));
  }

  private async load(id: number) {
    if (!id) return;
    try {
      this.apply(await this.api.request<ContractUnitItem[]>(`/rental-contracts/${id}/units`));
    } catch {
      this.items.set([]);
    }
  }
}
