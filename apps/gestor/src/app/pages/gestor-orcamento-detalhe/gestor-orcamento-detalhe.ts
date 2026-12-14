import { isGenericQuoteName, quoteLeadLabel } from '../../utils/quote-identity';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Dialog } from 'primeng/dialog';
import { Select } from 'primeng/select';
import { ButtonModule } from 'primeng/button';
import { CustomerService } from '../../services/customer.service';
import type { Customer } from '../../interfaces/customer';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideArrowLeft as ArrowLeft, LucideClipboardList as ClipboardList, LucideDownload as Download, LucideFilePenLine as FilePenLine, LucideFileText as FileText, LucideDynamicIcon } from "@lucide/angular";

import type { CompanyProfile } from '../../interfaces/company-profile';
import { leadOriginLabel } from '../../interfaces/lead';
import type { RentalBillingPeriod } from '../../interfaces/rental-contract';
import type { RentalQuote, RentalQuoteStatus } from '../../interfaces/rental-quote';
import { CompanyProfileService } from '../../services/company-profile.service';
import { RentalQuoteService } from '../../services/rental-quote.service';
import { formatCurrencyCents } from '../../../../../../packages/catalogo/prices';
import { exportStandaloneQuotePdf } from '../../utils/rental-contract-pdf';

const PERIOD_LABELS: Record<RentalBillingPeriod, string> = {
  daily: 'Diária',
  weekly: 'Semanal',
  fortnightly: 'Quinzenal',
  monthly: 'Mensal',
};

const STATUS_LABELS: Record<RentalQuoteStatus, string> = {
  draft: 'Rascunho',
  sent: 'Enviado',
  approved: 'Aprovado',
  rejected: 'Recusado',
  expired: 'Expirado',
};

@Component({
  selector: 'app-gestor-orcamento-detalhe',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideDynamicIcon, Dialog, Select, ButtonModule],
  templateUrl: './gestor-orcamento-detalhe.html',
})
export class GestorOrcamentoDetalhePage implements OnInit {
  protected readonly leadLabel = quoteLeadLabel;
  protected readonly isGeneric = isGenericQuoteName;
  protected readonly ArrowLeft = ArrowLeft;
  protected readonly ClipboardList = ClipboardList;
  protected readonly Download = Download;
  protected readonly FilePenLine = FilePenLine;
  protected readonly FileText = FileText;

  protected quote: RentalQuote | null = null;
  protected loading = true;
  protected exporting = false;
  protected converting = false;
  /** Janela "Para quem é o contrato?" */
  protected choosing = false;
  protected target: 'lead' | 'customer' = 'lead';
  protected customerId: number | null = null;
  protected people: Customer[] = [];
  protected errorMessage = '';
  protected successMessage = '';

  constructor(
    private readonly changeDetector: ChangeDetectorRef,
    private readonly companyProfileService: CompanyProfileService,
    private readonly quoteService: RentalQuoteService,
    private readonly customerService: CustomerService,
    private readonly route: ActivatedRoute,
    private readonly router: Router
  ) {}

  async ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('id'));

    try {
      const quotes = await this.quoteService.listQuotes();
      this.quote = quotes.find((item) => item.id === id) ?? null;

      if (!this.quote) {
        this.errorMessage = 'Orçamento não encontrado.';
      }
    } catch (error) {
      this.errorMessage =
        error instanceof Error && error.message ? error.message : 'Não foi possível carregar o orçamento.';
    } finally {
      this.loading = false;
      this.changeDetector.detectChanges();
    }
  }

  protected async exportPdf() {
    if (!this.quote || this.exporting) {
      return;
    }

    this.exporting = true;
    this.errorMessage = '';

    try {
      await exportStandaloneQuotePdf(this.quote, await this.getCompanyProfile());
    } catch (error) {
      this.errorMessage =
        error instanceof Error && error.message ? error.message : 'Não foi possível exportar o orçamento.';
    } finally {
      this.exporting = false;
      this.changeDetector.detectChanges();
    }
  }

  protected async openConvert() {
    if (!this.quote || !this.canConvertQuote(this.quote)) return;
    const generic = isGenericQuoteName(this.quote.leadName || this.quote.customerName);
    this.target = generic ? 'customer' : 'lead';
    this.customerId = null;
    this.choosing = true;
    if (!this.people.length) {
      try {
        this.people = (await this.customerService.listPeople())
          .filter(p => p.status === 'active' && !isGenericQuoteName(p.nome));
      } catch {
        this.errorMessage = 'Não foi possível carregar os clientes.';
      }
      this.changeDetector.detectChanges();
    }
  }

  protected async convertToContract() {
    if (!this.quote || this.converting || !this.canConvertQuote(this.quote)) {
      return;
    }
    if (this.target === 'customer' && !this.customerId) {
      this.errorMessage = 'Escolha o cliente do contrato.';
      return;
    }

    this.converting = true;
    this.errorMessage = '';
    this.successMessage = '';

    try {
      const contract = await this.quoteService.convertToContract(this.quote.id,
        this.target === 'customer' ? this.customerId ?? undefined : undefined);
      this.choosing = false;
      this.successMessage = `Orçamento ${this.quote.quoteNumber} transformado no contrato ${contract.contractNumber}.`;
      void this.router.navigate(['/contratos', contract.id, 'editar']);
    } catch (error) {
      this.errorMessage =
        error instanceof Error && error.message
          ? error.message
          : 'Não foi possível transformar o orçamento em contrato.';
    } finally {
      this.converting = false;
      this.changeDetector.detectChanges();
    }
  }

  protected canConvertQuote(quote: RentalQuote): boolean {
    return Boolean(quote.leadName && quote.sellerId && quote.items.length);
  }

  protected formatDate(value?: string): string {
    if (!value) {
      return '-';
    }

    const [year, month, day] = value.split('-');
    return year && month && day ? `${day}/${month}/${year}` : value;
  }

  protected formatMoney(value: number): string {
    return formatCurrencyCents(value);
  }

  protected periodLabel(period: RentalBillingPeriod): string {
    return PERIOD_LABELS[period];
  }

  protected rentalDurationLabel(quote: RentalQuote): string {
    return formatRentalDuration(quote.billingPeriod, quote.rentalPeriodCount);
  }

  protected statusLabel(status: RentalQuoteStatus): string {
    return STATUS_LABELS[status];
  }

  protected leadOrigin(value?: RentalQuote['leadOrigin']): string {
    return value ? leadOriginLabel(value) : '-';
  }

  protected value(value?: string | number | null): string {
    return value === undefined || value === null || value === '' ? '-' : String(value);
  }

  private async getCompanyProfile(): Promise<CompanyProfile | undefined> {
    try {
      return await this.companyProfileService.getCompanyProfile();
    } catch (error) {
      console.error('company profile for quote pdf failed', error);
      return undefined;
    }
  }
}

function formatRentalDuration(period: RentalBillingPeriod, countValue: unknown): string {
  const count = normalizeRentalPeriodCount(countValue);
  const units: Record<RentalBillingPeriod, [string, string]> = {
    daily: ['diária', 'diárias'],
    weekly: ['semana', 'semanas'],
    fortnightly: ['quinzena', 'quinzenas'],
    monthly: ['mês', 'meses'],
  };
  const [singular, plural] = units[period];

  return `${count} ${count === 1 ? singular : plural}`;
}

function normalizeRentalPeriodCount(value: unknown): number {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? Math.max(1, Math.trunc(numberValue)) : 1;
}
