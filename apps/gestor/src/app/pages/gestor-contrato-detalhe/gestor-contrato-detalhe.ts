import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { Menu } from 'primeng/menu';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';

import type { RentalPaymentMethod } from '../../interfaces/rental-contract';
import {
  RentalContractService, type ContractReceivable, type RentalContractDetail,
} from '../../services/rental-contract.service';
import { GestorApiService } from '../../services/gestor-api.service';
import { StaffAccessService } from '../../services/staff-access.service';
import { SettleDialog, methodLabel, type DayReceivable } from '../../components/settle-dialog/settle-dialog';
import { ContractDocuments, type ContractDocument } from '../gestor-contratos/contract-documents';
import { ContractUnits } from './contract-units';
import { ContractInvoiceDialog } from '../gestor-contratos/contract-invoice-dialog';
import {
  FINANCIAL_LABELS, OPERATIONAL_LABELS, STATUS_LABELS, STATUS_SEVERITY, durationLabel, effectiveFinancial, formatDate,
  isLate, todayIso,
} from '../gestor-contratos/contract-view';

const PAYMENT_METHOD_LABELS: Record<RentalPaymentMethod, string> = {
  not_defined: 'Não definido', pix: 'PIX', cash: 'Dinheiro', credit_card: 'Cartão de crédito', debit_card: 'Cartão de débito',
  bank_transfer: 'Transferência', boleto: 'Boleto', courtesy: 'Cortesia', other: 'Outro',
};

@Component({
  selector: 'app-gestor-contrato-detalhe',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, RouterLink, ButtonModule, Menu, Message, Skeleton, TableModule, Tag, SettleDialog,
    ContractInvoiceDialog, ContractUnits],
  templateUrl: './gestor-contrato-detalhe.html',
  styleUrl: './gestor-contrato-detalhe.css',
})
export class GestorContratoDetalhePage implements OnInit {
  private readonly service = inject(RentalContractService);
  private readonly api = inject(GestorApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly documents = inject(ContractDocuments);
  protected readonly access = inject(StaffAccessService);

  protected readonly detail = signal<RentalContractDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly exporting = signal(false);
  protected readonly invoice = signal(false);
  protected readonly settling = signal<DayReceivable | null>(null);
  protected readonly busyReceivable = signal<number | null>(null);
  protected readonly today = todayIso();

  protected readonly formatDate = formatDate;
  protected readonly durationLabel = durationLabel;
  protected readonly methodLabel = methodLabel;
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly operationalLabels = OPERATIONAL_LABELS;
  protected readonly paymentLabels = PAYMENT_METHOD_LABELS;

  protected readonly contract = computed(() => this.detail()?.contract ?? null);
  protected readonly severity = computed(() => STATUS_SEVERITY[this.contract()?.status ?? 'draft']);
  protected readonly late = computed(() => { const c = this.contract(); return !!c && isLate(c, this.today); });
  protected readonly financial = computed(() => { const c = this.contract(); return c ? FINANCIAL_LABELS[effectiveFinancial(c, this.today)] : ''; });
  protected readonly openCents = computed(() =>
    (this.detail()?.receivables ?? []).filter((r) => !r.paid).reduce((sum, r) => sum + r.cents, 0));
  protected readonly documentItems = computed<MenuItem[]>(() => {
    const doc = (label: string, kind: ContractDocument): MenuItem => ({ label, command: () => void this.export(kind) });
    return [
      doc('Contrato em PDF', 'contract'), doc('Orçamento em PDF', 'quote'),
      doc('Comprovante de entrega', 'delivery'), doc('Comprovante de devolução', 'return'),
      ...(this.access.can('finance.read') ? [{ label: 'Fatura e PIX', command: () => this.invoice.set(true) }] : []),
    ];
  });

  ngOnInit() {
    void this.load(Number(this.route.snapshot.paramMap.get('id')));
  }

  protected settle(r: ContractReceivable) {
    const c = this.contract();
    if (!c) return;
    this.settling.set({ id: r.id, contract: c.contractNumber, customerId: c.customerId, customer: c.customerName,
      dueDate: r.dueDate, cents: r.cents });
  }

  protected settled(r: DayReceivable) {
    this.settling.set(null);
    this.patchReceivable(r.id, { paid: true, paidOn: r.paidOn ?? null, paidCents: r.paidCents ?? null, paymentMethod: r.paymentMethod ?? null });
  }

  protected async undo(r: ContractReceivable) {
    this.busyReceivable.set(r.id);
    this.error.set('');
    try {
      await this.api.request(`/receivables/${r.id}/settle`, { method: 'POST', body: { undo: true } });
      this.patchReceivable(r.id, { paid: false, paidOn: null, paidCents: null, paymentMethod: null });
    } catch (e) {
      this.error.set(e instanceof Error && e.message ? e.message : 'Não foi possível desfazer a baixa.');
    } finally {
      this.busyReceivable.set(null);
    }
  }

  private patchReceivable(id: number, change: Partial<ContractReceivable>) {
    const d = this.detail();
    if (d?.receivables) this.detail.set({ ...d, receivables: d.receivables.map((r) => (r.id === id ? { ...r, ...change } : r)) });
  }

  private async export(kind: ContractDocument) {
    const c = this.contract();
    if (!c) return;
    this.exporting.set(true);
    try {
      await this.documents.export(kind, c);
    } catch (e) {
      this.error.set(e instanceof Error && e.message ? e.message : 'Não foi possível gerar o PDF.');
    } finally {
      this.exporting.set(false);
    }
  }

  private async load(id: number) {
    this.loading.set(true);
    try {
      this.detail.set(await this.service.getContract(id));
    } catch (e) {
      this.error.set(e instanceof Error && e.message ? e.message : 'Não foi possível carregar o contrato.');
    } finally {
      this.loading.set(false);
    }
  }
}
