import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { Skeleton } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import type { Equipamento } from '../../../../../../packages/catalogo/equipamento';
import { EquipamentosTabs } from '../../components/equipamentos-tabs/equipamentos-tabs';
import { GestorApiService } from '../../services/gestor-api.service';
import { StaffAccessService } from '../../services/staff-access.service';

export type UnitStatus = 'available' | 'maintenance' | 'retired';
export type UnitSituation = UnitStatus | 'rented';

export interface EquipmentUnit {
  id: number; equipmentId: number; equipmentName: string; category: string;
  assetTag: string; serialNumber: string; status: UnitStatus; situation: UnitSituation;
  acquiredOn: string | null; assetValueCents: number; notes: string;
  contract: { id: number; number: string; customer: string; outAt: string; endDate: string } | null;
}
export interface UnitHistoryEntry {
  contractId: number; contractNumber: string; customer: string; status: string; outAt: string; returnedAt: string | null;
}
interface UnitDraft {
  id?: number; equipmentId: number; assetTag: string; serialNumber: string; status: UnitStatus;
  acquiredOn: string; assetValue: number | null; notes: string;
}

export const SITUATIONS: Record<UnitSituation, { label: string; severity: 'success' | 'info' | 'warn' | 'secondary' }> = {
  available: { label: 'Disponível', severity: 'success' },
  rented: { label: 'Locada', severity: 'info' },
  maintenance: { label: 'Manutenção', severity: 'warn' },
  retired: { label: 'Baixada', severity: 'secondary' },
};

/** Busca por patrimônio, nº de série, equipamento ou cliente do contrato atual. */
export function unitMatches(unit: EquipmentUnit, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [unit.assetTag, unit.serialNumber, unit.equipmentName, unit.contract?.customer ?? '', unit.contract?.number ?? '']
    .some(v => v.toLowerCase().includes(q));
}

@Component({
  selector: 'app-gestor-unidades',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink, ButtonModule, Dialog, InputNumber, InputText, Message,
    Select, Skeleton, TableModule, Tag, Textarea, EquipamentosTabs],
  templateUrl: './gestor-unidades.html',
  styleUrl: './gestor-unidades.css',
})
export class GestorUnidadesPage implements OnInit {
  private readonly api = inject(GestorApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly access = inject(StaffAccessService);
  protected situationOf(u: EquipmentUnit) { return SITUATIONS[u.situation]; }

  protected readonly units = signal<EquipmentUnit[]>([]);
  protected readonly equipments = signal<Equipamento[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly query = signal('');
  protected readonly equipmentId = signal<number | null>(null);
  protected readonly situation = signal<UnitSituation | ''>('');

  protected readonly draft = signal<UnitDraft | null>(null);
  protected readonly saving = signal(false);
  protected readonly dialogError = signal('');
  protected readonly history = signal<{ unit: EquipmentUnit; entries: UnitHistoryEntry[] | null } | null>(null);
  protected readonly switching = signal(false);

  protected readonly statusOptions = (['available', 'maintenance', 'retired'] as const)
    .map(value => ({ value, label: SITUATIONS[value].label }));
  protected readonly situationOptions = [{ value: '', label: 'Todas as situações' },
    ...(['available', 'rented', 'maintenance', 'retired'] as const).map(value => ({ value, label: SITUATIONS[value].label }))];
  protected readonly equipmentOptions = computed(() => [{ value: null as number | null, label: 'Todos os equipamentos' },
    ...this.equipments().map(e => ({ value: e.id as number | null, label: `${e.nome}${e.tracking === 'unit' ? '' : ' (por quantidade)'}` }))]);
  protected readonly selected = computed(() => this.equipments().find(e => e.id === this.equipmentId()) ?? null);

  protected readonly rows = computed(() => this.units().filter(u =>
    (!this.equipmentId() || u.equipmentId === this.equipmentId())
    && (!this.situation() || u.situation === this.situation())
    && unitMatches(u, this.query())));
  protected readonly summary = computed(() => {
    const scope = this.units().filter(u => !this.equipmentId() || u.equipmentId === this.equipmentId());
    const count = (s: UnitSituation) => scope.filter(u => u.situation === s).length;
    return { total: scope.length - count('retired'), available: count('available'), rented: count('rented'), maintenance: count('maintenance') };
  });
  protected readonly unitModels = computed(() => this.equipments().filter(e => e.tracking === 'unit').length);

  ngOnInit() {
    this.route.queryParamMap.subscribe(p => {
      const id = Number(p.get('equipamento'));
      this.equipmentId.set(Number.isSafeInteger(id) && id > 0 ? id : null);
    });
    void this.load();
  }

  protected selectEquipment(id: number | null) {
    void this.router.navigate([], { queryParams: { equipamento: id }, replaceUrl: true });
  }

  protected newUnit() {
    const eq = this.selected();
    if (!eq) return;
    this.dialogError.set('');
    this.draft.set({ equipmentId: eq.id, assetTag: '', serialNumber: '', status: 'available', acquiredOn: '',
      assetValue: (eq.assetValueCents ?? 0) / 100 || null, notes: '' });
  }

  protected editUnit(u: EquipmentUnit) {
    this.dialogError.set('');
    this.draft.set({ id: u.id, equipmentId: u.equipmentId, assetTag: u.assetTag, serialNumber: u.serialNumber,
      status: u.status, acquiredOn: u.acquiredOn ?? '', assetValue: u.assetValueCents / 100 || null, notes: u.notes });
  }

  protected patch(change: Partial<UnitDraft>) {
    const d = this.draft();
    if (d) this.draft.set({ ...d, ...change });
  }

  protected async saveUnit() {
    const d = this.draft();
    if (!d) return;
    this.saving.set(true);
    this.dialogError.set('');
    const body = { assetTag: d.assetTag, serialNumber: d.serialNumber, status: d.status, acquiredOn: d.acquiredOn || null,
      assetValueCents: Math.round((d.assetValue ?? 0) * 100), notes: d.notes };
    try {
      const saved = await this.api.request<EquipmentUnit>(
        d.id ? `/equipments/units/${d.id}` : `/equipments/${d.equipmentId}/units`, { method: d.id ? 'PATCH' : 'POST', body });
      this.units.set(d.id ? this.units().map(u => u.id === saved.id ? saved : u) : [...this.units(), saved]);
      this.notice.set(`Unidade ${saved.assetTag} salva.`);
      this.draft.set(null);
    } catch (err) {
      this.dialogError.set(message(err, 'Não foi possível salvar a unidade.'));
    } finally {
      this.saving.set(false);
    }
  }

  protected async deleteUnit() {
    const d = this.draft();
    if (!d?.id) return;
    this.saving.set(true);
    this.dialogError.set('');
    try {
      await this.api.request(`/equipments/units/${d.id}`, { method: 'DELETE' });
      this.units.set(this.units().filter(u => u.id !== d.id));
      this.notice.set(`Unidade ${d.assetTag} excluída.`);
      this.draft.set(null);
    } catch (err) {
      this.dialogError.set(message(err, 'Não foi possível excluir a unidade.'));
    } finally {
      this.saving.set(false);
    }
  }

  protected async openHistory(u: EquipmentUnit) {
    this.history.set({ unit: u, entries: null });
    try {
      const entries = await this.api.request<UnitHistoryEntry[]>(`/equipments/units/${u.id}`);
      if (this.history()?.unit.id === u.id) this.history.set({ unit: u, entries });
    } catch (err) {
      this.history.set(null);
      this.error.set(message(err, 'Não foi possível carregar o histórico.'));
    }
  }

  /** Passa o modelo selecionado para controle por unidade (ou de volta para quantidade). */
  protected async switchTracking(tracking: 'unit' | 'quantity') {
    const eq = this.selected();
    if (!eq) return;
    this.switching.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const r = await this.api.request<{ tracking: string; created: number }>(`/equipments/${eq.id}/tracking`, {
        method: 'PATCH', body: { tracking },
      });
      await this.load();
      this.notice.set(tracking === 'unit'
        ? r.created ? `${r.created} unidades criadas com patrimônio sugerido. Confira e ajuste os números.` : 'Equipamento passou a ser controlado por unidade.'
        : 'Equipamento voltou a ser controlado por quantidade.');
    } catch (err) {
      this.error.set(message(err, 'Não foi possível mudar o controle.'));
    } finally {
      this.switching.set(false);
    }
  }

  private async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      const [units, equipments] = await Promise.all([
        this.api.request<EquipmentUnit[]>('/equipments/units'),
        this.api.request<Equipamento[]>('/equipments'),
      ]);
      this.units.set(units);
      this.equipments.set([...equipments].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
    } catch (err) {
      this.error.set(message(err, 'Não foi possível carregar as unidades.'));
    } finally {
      this.loading.set(false);
    }
  }
}

function message(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}
