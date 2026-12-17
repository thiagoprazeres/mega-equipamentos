import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink, Router } from '@angular/router';
import type { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Menu } from 'primeng/menu';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';

import type { RentalContract } from '../../interfaces/rental-contract';
import { RentalContractService } from '../../services/rental-contract.service';
import { StaffAccessService } from '../../services/staff-access.service';
import { ContractDocuments, type ContractDocument } from './contract-documents';
import { ContractInvoiceDialog } from './contract-invoice-dialog';
import {
  FINANCIAL_LABELS, STATUS_LABELS, STATUS_SEVERITY, durationLabel, effectiveFinancial, formatDate, isLate,
  itemsLabel, numberSortValue, todayIso, type TagSeverity,
} from './contract-view';

interface Row {
  contract: RentalContract;
  id: number;
  number: number;
  customer: string;
  startDate: string;
  endDate: string;
  totalCents: number;
  items: string;
  late: boolean;
  financial: string;
  status: string;
  severity: TagSeverity;
}

/** Tabela de contratos com as ações de cada linha (PDFs, fatura, editar e cancelar). */
@Component({
  selector: 'app-contract-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, RouterLink, ButtonModule, Dialog, Menu, TableModule, Tag, ContractInvoiceDialog],
  templateUrl: './contract-table.html',
  styleUrl: './contract-table.css',
})
export class ContractTable {
  private readonly router = inject(Router);
  private readonly service = inject(RentalContractService);
  private readonly documents = inject(ContractDocuments);
  protected readonly access = inject(StaffAccessService);
  readonly contracts = input.required<RentalContract[]>();
  readonly loading = input(false);
  readonly emptyMessage = input('Nenhum contrato encontrado.');
  readonly changed = output<RentalContract>();
  readonly failed = output<string>();

  private readonly menu = viewChild.required<Menu>('menu');
  protected readonly menuItems = signal<MenuItem[]>([]);
  protected readonly invoice = signal<RentalContract | null>(null);
  protected readonly cancelling = signal<RentalContract | null>(null);
  protected readonly busy = signal<number | null>(null);
  protected readonly formatDate = formatDate;
  protected readonly durationLabel = durationLabel;

  protected readonly rows = computed<Row[]>(() => {
    const today = todayIso();
    return this.contracts().map((c) => ({
      contract: c, id: c.id, number: numberSortValue(c.contractNumber), customer: c.customerName,
      startDate: c.startDate, endDate: c.endDate ?? '', totalCents: c.totalCents, items: itemsLabel(c),
      late: isLate(c, today), financial: FINANCIAL_LABELS[effectiveFinancial(c, today)],
      status: STATUS_LABELS[c.status] ?? c.status, severity: STATUS_SEVERITY[c.status] ?? 'secondary',
    }));
  });

  protected openMenu(event: Event, c: RentalContract) {
    const canWrite = this.access.can('contracts.write');
    const doc = (label: string, kind: ContractDocument): MenuItem => ({ label, command: () => void this.export(kind, c) });
    this.menuItems.set([
      { label: 'Ver detalhes', command: () => void this.router.navigate(['/contratos', c.id]) },
      ...(canWrite ? [{ label: 'Editar', command: () => void this.router.navigate(['/contratos', c.id, 'editar']) }] : []),
      { separator: true },
      doc('Contrato em PDF', 'contract'),
      doc('Orçamento em PDF', 'quote'),
      doc('Comprovante de entrega', 'delivery'),
      doc('Comprovante de devolução', 'return'),
      ...(this.access.can('finance.read') ? [{ label: 'Fatura e PIX', command: () => this.invoice.set(c) }] : []),
      ...(canWrite && c.status !== 'cancelled'
        ? [{ separator: true }, { label: 'Cancelar contrato', styleClass: 'danger', command: () => this.cancelling.set(c) }]
        : []),
    ]);
    this.menu().toggle(event);
  }

  private async export(kind: ContractDocument, c: RentalContract) {
    this.busy.set(c.id);
    try {
      await this.documents.export(kind, c);
    } catch (e) {
      this.failed.emit(e instanceof Error && e.message ? e.message : 'Não foi possível gerar o PDF.');
    } finally {
      this.busy.set(null);
    }
  }

  protected async cancel() {
    const c = this.cancelling();
    if (!c) return;
    this.busy.set(c.id);
    try {
      await this.service.updateStatus(c.id, 'cancelled');
      this.changed.emit({ ...c, status: 'cancelled' });
      this.cancelling.set(null);
    } catch (e) {
      this.failed.emit(e instanceof Error && e.message ? e.message : 'Não foi possível cancelar o contrato.');
    } finally {
      this.busy.set(null);
    }
  }
}
