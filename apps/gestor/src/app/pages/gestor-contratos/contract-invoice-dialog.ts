import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Textarea } from 'primeng/textarea';

import type { InvoicePixCharge } from '../../interfaces/invoice-pix-charge';
import type { RentalContract } from '../../interfaces/rental-contract';
import { InvoicePixChargeService } from '../../services/invoice-pix-charge.service';
import { exportInvoicePdf } from '../../utils/rental-contract-pdf';
import { ContractDocuments } from './contract-documents';
import { todayIso } from './contract-view';

/** Fatura do contrato: vencimento, observações, cobrança PIX e PDF. */
@Component({
  selector: 'app-contract-invoice-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, FormsModule, ButtonModule, Dialog, InputText, Message, Textarea],
  templateUrl: './contract-invoice-dialog.html',
  styleUrl: './contract-invoice-dialog.css',
})
export class ContractInvoiceDialog {
  private readonly pix = inject(InvoicePixChargeService);
  private readonly documents = inject(ContractDocuments);
  readonly contract = input<RentalContract | null>(null);
  readonly closed = output<void>();

  protected readonly charge = signal<InvoicePixCharge | null>(null);
  protected readonly dueDate = signal('');
  protected readonly info = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly feedback = signal('');
  protected readonly canGenerate = computed(() => {
    const c = this.contract();
    return !!c && c.status !== 'cancelled' && !['paid', 'partial', 'cancelled'].includes(c.financialStatus) && c.totalCents > 0;
  });

  constructor() {
    effect(() => {
      const c = this.contract();
      if (c) void this.open(c);
    });
  }

  private async open(c: RentalContract) {
    this.charge.set(null);
    this.dueDate.set(c.dueDate || todayIso());
    this.info.set(c.notes ?? '');
    this.error.set('');
    this.feedback.set('');
    this.busy.set(true);
    try {
      const charge = await this.pix.getCurrentCharge(c.id);
      if (charge && this.contract()?.id === c.id) this.setCharge(charge);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Não foi possível consultar o PIX.');
    } finally {
      this.busy.set(false);
    }
  }

  private setCharge(charge: InvoicePixCharge) {
    this.charge.set(charge);
    this.dueDate.set(charge.dueDate);
    this.info.set(charge.additionalInfo ?? '');
  }

  protected close() {
    if (!this.busy()) this.closed.emit();
  }

  protected async generate() {
    const c = this.contract();
    if (!c || this.busy() || this.charge() || !this.canGenerate()) return;
    if (!this.dueDate()) { this.error.set('Informe a data de vencimento da cobrança.'); return; }
    this.busy.set(true);
    this.error.set('');
    try {
      this.setCharge(await this.pix.createCharge({ contractId: c.id, dueDate: this.dueDate(), additionalInfo: this.info() }));
      this.feedback.set('Cobrança PIX gerada para a fatura.');
    } catch (e) {
      this.error.set(e instanceof Error && e.message ? e.message : 'Não foi possível gerar a cobrança PIX.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async exportPdf() {
    const c = this.contract();
    if (!c || this.busy()) return;
    if (!this.dueDate()) { this.error.set('Informe a data de vencimento da fatura.'); return; }
    this.busy.set(true);
    this.error.set('');
    try {
      const charge = await this.pix.getCurrentCharge(c.id);
      const [y, m, d] = (charge?.dueDate ?? this.dueDate()).split('-').map(Number);
      await exportInvoicePdf(c, await this.documents.companyProfile(), {
        dueDate: new Date(y, m - 1, d), additionalInfo: this.info(), pixCharge: charge ?? undefined,
      });
      this.busy.set(false);
      this.close();
    } catch (e) {
      this.error.set(e instanceof Error && e.message ? e.message : 'Não foi possível exportar a fatura.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async copy() {
    const charge = this.charge();
    if (!charge) return;
    try {
      await navigator.clipboard.writeText(charge.brcode);
      this.feedback.set('PIX copia e cola copiado.');
    } catch {
      this.error.set('Não foi possível copiar o PIX copia e cola.');
    }
  }
}
