import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { Tag } from 'primeng/tag';
import { GestorApiService } from '../../services/gestor-api.service';
import { StaffAccessService } from '../../services/staff-access.service';
import { SettleDialog, methodLabel, type DayReceivable } from '../../components/settle-dialog/settle-dialog';
import { whatsappLink } from '../gestor-leads/lead-attention';

export interface DayContract {
  id: number; number: string; customerId: number | null; customer: string; status: string;
  startDate: string; endDate: string; deliveredAt: string | null; returnedAt: string | null;
  totalCents: number; phone: string | null; address: string; items: string;
  /** Número do contrato que este renova: o equipamento já está na obra. */
  renewedFrom?: string | null;
  /** Contrato seguinte do mesmo cliente (renovação), para coletas. */
  nextContract?: string | null;
}

/** Entregas de verdade: renovações não levam equipamento à obra. */
export function realDeliveries(contracts: DayContract[]): DayContract[] {
  return contracts.filter((c) => !c.renewedFrom);
}
export interface OperationsDay {
  date: string; today: string; deliveries: DayContract[]; pickups: DayContract[];
  receivables: DayReceivable[];
  lateReturns: number; overdueCount: number; overdueCents: number; followUps: number;
}

/** Soma dias a uma data ISO (AAAA-MM-DD) sem depender do fuso do navegador. */
export function addDays(date: string, days: number): string {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

@Component({
  selector: 'app-gestor-hoje',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, RouterLink, ButtonModule, Dialog, Message, Skeleton, Tag, SettleDialog],
  templateUrl: './gestor-hoje.html',
  styleUrl: './gestor-hoje.css',
})
export class GestorHojePage implements OnInit {
  protected readonly realDeliveries = realDeliveries;
  private readonly api = inject(GestorApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly whatsapp = whatsappLink;
  protected readonly access = inject(StaffAccessService);
  /** Quem só consulta a Logística (financeiro) não confirma entrega nem coleta. */
  protected readonly canAct = computed(() => this.access.can('logistics.write'));
  protected readonly methodLabel = methodLabel;
  protected readonly settling = signal<DayReceivable | null>(null);

  protected readonly data = signal<OperationsDay | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly busy = signal<number | null>(null);
  protected readonly confirm = signal<{ outcome: 'returned' | 'renewed'; contract: DayContract } | null>(null);

  private readonly weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  private readonly time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Recife' });

  protected readonly title = computed(() => {
    const d = this.data();
    if (!d) return 'Hoje';
    const diff = Math.round((Date.parse(d.date) - Date.parse(d.today)) / 86400000);
    return diff === 0 ? 'Hoje' : diff === 1 ? 'Amanhã' : diff === -1 ? 'Ontem' : this.dayName(d.date);
  });
  protected readonly isPast = computed(() => { const d = this.data(); return !!d && d.date < d.today; });
  protected readonly isFuture = computed(() => { const d = this.data(); return !!d && d.date > d.today; });
  protected readonly receivableTotal = computed(() => (this.data()?.receivables ?? []).filter(r => !r.paid).reduce((a, r) => a + r.cents, 0));

  ngOnInit() {
    this.route.queryParamMap.subscribe(params => void this.load(params.get('data') ?? ''));
  }

  protected dayName(date: string) {
    const label = this.weekday.format(new Date(date + 'T12:00:00Z'));
    return label.charAt(0).toUpperCase() + label.slice(1);
  }

  protected hour(value: string) {
    return this.time.format(new Date(value));
  }

  protected go(days: number | null) {
    const d = this.data();
    const target = days === null || !d ? null : addDays(d.date, days);
    void this.router.navigate([], { queryParams: { data: target && target !== d?.today ? target : null } });
  }

  protected async toggleDelivered(c: DayContract) {
    this.busy.set(c.id);
    this.error.set('');
    try {
      const r = await this.api.request<{ deliveredAt: string | null; status: string }>(`/rental-contracts/${c.id}/delivered`, {
        method: 'POST', body: { delivered: !c.deliveredAt },
      });
      this.patch('deliveries', c.id, { deliveredAt: r.deliveredAt, status: r.status });
    } catch (e) {
      this.error.set(e instanceof Error && e.message ? e.message : 'Não foi possível registrar a entrega.');
    } finally {
      this.busy.set(null);
    }
  }

  protected async resolve() {
    const c = this.confirm();
    if (!c) return;
    this.busy.set(c.contract.id);
    this.error.set('');
    try {
      await this.api.request('/rental-contracts/late/resolve', {
        method: 'POST', body: { ids: [c.contract.id], outcome: c.outcome },
      });
      this.patch('pickups', c.contract.id, {
        status: c.outcome === 'returned' ? 'returned' : 'closed',
        returnedAt: c.outcome === 'returned' ? new Date().toISOString() : c.contract.returnedAt,
      });
      this.confirm.set(null);
    } catch (e) {
      this.error.set(e instanceof Error && e.message ? e.message : 'Não foi possível dar baixa.');
    } finally {
      this.busy.set(null);
    }
  }

  protected settled(r: DayReceivable) {
    this.settling.set(null);
    this.patchReceivable(r);
  }

  protected async undoSettle(r: DayReceivable) {
    this.busy.set(-r.id);
    this.error.set('');
    try {
      await this.api.request(`/receivables/${r.id}/settle`, { method: 'POST', body: { undo: true } });
      this.patchReceivable({ ...r, paid: false, paidOn: null, paidCents: null, paymentMethod: null });
    } catch (e) {
      this.error.set(e instanceof Error && e.message ? e.message : 'Não foi possível desfazer a baixa.');
    } finally {
      this.busy.set(null);
    }
  }

  private patchReceivable(r: DayReceivable) {
    const d = this.data();
    if (d) this.data.set({ ...d, receivables: d.receivables.map(x => (x.id === r.id ? r : x)) });
  }

  private patch(list: 'deliveries' | 'pickups', id: number, change: Partial<DayContract>) {
    const d = this.data();
    if (d) this.data.set({ ...d, [list]: d[list].map(c => (c.id === id ? { ...c, ...change } : c)) });
  }

  private async load(date: string) {
    this.loading.set(true);
    this.error.set('');
    try {
      const query = /^\d{4}-\d{2}-\d{2}$/.test(date) ? `?date=${date}` : '';
      this.data.set(await this.api.request<OperationsDay>(`/today${query}`));
    } catch (e) {
      this.error.set(e instanceof Error && e.message ? e.message : 'Não foi possível carregar o dia.');
    } finally {
      this.loading.set(false);
    }
  }
}
