import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Dialog } from 'primeng/dialog';
import { Select } from 'primeng/select';
import { LucideArrowLeft, LucideDynamicIcon } from '@lucide/angular';
import { ButtonModule } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { GestorApiService } from '../../services/gestor-api.service';
import { StaffAccessService } from '../../services/staff-access.service';
import { SettleDialog, type DayReceivable } from '../../components/settle-dialog/settle-dialog';
import { ReviewCount } from '../../services/review-count';
import { matchesSearchQuery } from '../../utils/search';

interface Receivable {
  id?: number | null;
  sheet: string;
  kind: 'open' | 'review' | 'paid';
  customer: string;
  customerId: number | null;
  contract: string;
  dueDate: string;
  amountCents: number;
  source: 'ATRASADOS' | 'ENTRADAS';
  sourceRow: number;
  related: string | null;
  reason: string;
  details: string;
  suggestion?: {
    customerId: number | null;
    customer: string | null;
    contractId: number | null;
    number: string | null;
    total: number | null;
    due: string | null;
    evidence: string;
  };
}

interface ContractOption {
  id: number;
  number: string;
  customerId: number;
  customer: string;
  document: string;
  startDate: string;
}

@Component({
  selector: 'app-receivables',
  imports: [CurrencyPipe, DatePipe, RouterLink, FormsModule, Dialog, Select, ButtonModule, InputText, TableModule, LucideDynamicIcon, SettleDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './receivables.html',
  styleUrl: './receivables.css',
})
export class ReceivablesPage implements OnInit {
  private readonly api = inject(GestorApiService);
  private readonly reviews = inject(ReviewCount);
  protected readonly access = inject(StaffAccessService);
  protected readonly settling = signal<DayReceivable | null>(null);
  private readonly rows = signal<Receivable[]>([]);
  protected readonly back = LucideArrowLeft;
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly kind = signal<Receivable['kind']>('open');
  protected readonly query = signal('');
  protected readonly source = signal('');
  protected readonly first = signal(0);
  protected readonly target = signal<Receivable | null>(null);
  protected readonly options = signal<ContractOption[]>([]);
  protected readonly customerId = signal<number | null>(null);
  protected readonly contract = signal<ContractOption | null>(null);
  protected readonly outcome = signal<'open' | 'paid' | null>(null);
  protected readonly saving = signal(false);
  protected readonly fetching = signal(false);
  protected readonly error = signal('');
  protected readonly feedback = signal('');
  protected note = '';
  protected readonly customers = computed(() => Array.from(new Map(
    this.options().map(o => [o.customerId, {
      id: o.customerId, label: [o.customer, o.document].filter(Boolean).join(' · '),
      digits: o.document?.replace(/\D/g, ''),
    }])
  ).values()).sort((a,b) => a.label.localeCompare(b.label,'pt-BR')));
  protected readonly contracts = computed(() => this.options()
    .filter(o => o.id != null && (!this.customerId() || o.customerId === this.customerId()))
    .map(o => ({...o, digits: o.number.replace(/\D/g,''),
      label: [o.number, o.customer, o.startDate.split('-').reverse().join('/')].join(' · ')})));
  protected readonly components = computed(() => {
    const item = this.target();
    const parts = item?.related?.split(',').map(Number) ?? [];
    return this.rows().filter(r => r.sheet === item?.sheet && r.source === 'ENTRADAS' && parts.includes(r.sourceRow));
  });
  protected readonly today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Recife' }).format(new Date());
  protected readonly tabs = computed(() => [
    { key: 'open', title: 'Em aberto' },
    { key: 'review', title: 'Revisão' },
    { key: 'paid', title: 'Pagas' },
  ] as const);
  protected readonly groups = computed(() => ({
    open: this.rows().filter(r => r.kind === 'open'),
    review: this.rows().filter(r => r.kind === 'review'),
    paid: this.rows().filter(r => r.kind === 'paid'),
  }));
  protected readonly balance = computed(() => this.groups().open.reduce((sum, r) => sum + r.amountCents, 0));
  protected readonly visible = computed(() => this.groups()[this.kind()].filter(r =>
    (!this.source() || r.source === this.source()) &&
    matchesSearchQuery(this.query(), [r.customer, r.contract, r.sourceRow, r.reason, r.related,
      r.suggestion?.customer, r.suggestion?.number, r.suggestion?.evidence])
  ));

  ngOnInit() { void this.load(); }

  protected async review(row: Receivable) {
    this.target.set(row);
    this.error.set('');
    this.feedback.set('');
    this.customerId.set(row.suggestion?.customerId ?? null);
    this.contract.set(null);
    this.outcome.set(null);
    this.note = '';
    if (row.related?.includes(',') || !row.amountCents || this.fetching()) return;
    if (this.options().length) {
      this.applySuggestion(row);
      return;
    }
    this.fetching.set(true);
    try {
      this.options.set(await this.api.request<ContractOption[]>('/receivables/options'));
      const current = this.target();
      if (current) this.applySuggestion(current);
    } catch {
      this.error.set('Não foi possível consultar os contratos. Feche e tente novamente.');
    } finally {
      this.fetching.set(false);
    }
  }

  private applySuggestion(row: Receivable) {
    const hint = row.suggestion;
    if (!hint?.contractId || !hint.customerId) return;
    this.contract.set(this.contracts().find(c => c.id === hint.contractId && c.customerId === hint.customerId) ?? null);
  }

  protected async confirm() {
    const row = this.target();
    const contract = this.contract();
    const outcome = this.outcome();
    if (!row || !contract || !outcome || this.saving() || contract.customerId !== this.customerId()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.api.request('/receivables/resolve', {method: 'POST', body: {
        sheet: row.sheet, source: row.source, sourceRow: row.sourceRow,
        customerId: contract.customerId, contractId: contract.id, outcome, note: this.note.trim(),
      }});
      this.target.set(null);
      this.feedback.set('Contrato ' + contract.number + ': parcela confirmada ' + (outcome === 'paid' ? 'como paga.' : 'em aberto.'));
      await this.load();
      if (this.first() >= this.visible().length) this.first.set(0);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Não foi possível confirmar a parcela.');
    } finally {
      this.saving.set(false);
    }
  }

  protected settle(row: Receivable) {
    if (row.id == null) return;
    this.feedback.set('');
    this.settling.set({ id: row.id, contract: row.contract, customerId: row.customerId, customer: row.customer,
      dueDate: row.dueDate, cents: row.amountCents });
  }

  protected async settled(r: DayReceivable) {
    this.settling.set(null);
    this.feedback.set('Contrato ' + r.contract + ': parcela baixada como paga.');
    await this.load();
  }

  protected async load() {
    this.failed.set(false);
    this.loading.set(true);
    try {
      this.rows.set(await this.api.request<Receivable[]>('/receivables'));
      this.reviews.count.set(this.rows().filter(row=>row.kind==='review').length);
    } catch {
      this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  protected select(key: Receivable['kind']) {
    this.kind.set(key);
    this.query.set('');
    this.source.set('');
    this.first.set(0);
  }
}
