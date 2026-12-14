import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { Skeleton } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';

import { leadOriginLabel } from '../../interfaces/lead';
import type { RentalBillingPeriod } from '../../interfaces/rental-contract';
import type { RentalQuote, RentalQuoteStatus } from '../../interfaces/rental-quote';
import { CompanyProfileService } from '../../services/company-profile.service';
import { RentalQuoteService } from '../../services/rental-quote.service';
import { formatCurrencyCents } from '../../../../../../packages/catalogo/prices';
import { isGenericQuoteName, quoteLeadLabel } from '../../utils/quote-identity';
import { formatDateBr, isOverdue, PERIOD_LABELS, QUOTE_STATUS_LABELS, quoteWhatsappLink, rentalDuration, statusView, todayIso } from '../../utils/quote-utils';
import { exportStandaloneQuotePdf } from '../../utils/rental-contract-pdf';
import { matchesSearchQuery } from '../../utils/search';

type StatusFilter = RentalQuoteStatus | 'all' | 'open' | 'overdue';

@Component({
  selector: 'app-gestor-orcamentos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, ButtonModule, Dialog, Message, Select, Skeleton, TableModule, Tag],
  templateUrl: './gestor-orcamentos.html',
  styleUrl: './gestor-orcamentos.css',
})
export class GestorOrcamentosPage implements OnInit {
  private readonly quotesApi = inject(RentalQuoteService);
  private readonly company = inject(CompanyProfileService);
  private readonly router = inject(Router);

  protected readonly money = formatCurrencyCents;
  protected readonly date = formatDateBr;
  protected readonly leadLabel = quoteLeadLabel;
  protected readonly isGeneric = isGenericQuoteName;
  protected readonly duration = rentalDuration;
  protected readonly view = statusView;
  protected readonly whatsapp = quoteWhatsappLink;

  protected readonly quotes = signal<RentalQuote[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly busy = signal<number | null>(null);
  protected readonly query = signal('');
  protected readonly status = signal<StatusFilter>('open');
  protected readonly period = signal<RentalBillingPeriod | 'all'>('all');
  protected readonly confirmExpire = signal(false);

  protected readonly statusOptions: { label: string; value: StatusFilter }[] = [
    { label: 'Em aberto', value: 'open' }, { label: 'Vencidos', value: 'overdue' }, { label: 'Todos', value: 'all' },
    ...(Object.entries(QUOTE_STATUS_LABELS) as [RentalQuoteStatus, string][]).map(([value, label]) => ({ label, value })),
  ];
  protected readonly periodOptions = [{ label: 'Todos os períodos', value: 'all' },
    ...(Object.entries(PERIOD_LABELS) as [RentalBillingPeriod, string][]).map(([value, label]) => ({ label, value }))];

  private readonly today = todayIso();
  protected readonly overdueCount = computed(() => this.quotes().filter(q => isOverdue(q, this.today)).length);
  protected readonly rows = computed(() => {
    const status = this.status(), period = this.period(), q = this.query();
    return this.quotes().filter(quote =>
      (status === 'all' || (status === 'open' ? quote.status === 'draft' || quote.status === 'sent'
        : status === 'overdue' ? isOverdue(quote, this.today) : quote.status === status))
      && (period === 'all' || quote.billingPeriod === period)
      && matchesSearchQuery(q, [quote.quoteNumber, quote.leadName, quote.leadDocument, quote.leadPhone, quote.leadEmail,
        quote.sellerName, quote.worksiteAddress, quote.deliveryAddress, leadOriginLabel(quote.leadOrigin),
        ...quote.items.map(i => i.equipmentName)]));
  });

  async ngOnInit() {
    await this.load();
  }

  protected async sendWhatsapp(quote: RentalQuote) {
    const url = quoteWhatsappLink(quote);
    if (!url) return;
    window.open(url, '_blank', 'noopener');
    if (quote.status === 'draft') await this.run(quote, () => this.quotesApi.setStatus(quote.id, 'sent'), `${quote.quoteNumber} marcado como enviado.`);
  }

  protected renew(quote: RentalQuote) {
    return this.run(quote, () => this.quotesApi.renew(quote.id), `Validade de ${quote.quoteNumber} renovada por 7 dias.`);
  }

  protected async duplicate(quote: RentalQuote) {
    this.busy.set(quote.id);
    try {
      const copy = await this.quotesApi.duplicate(quote.id);
      void this.router.navigate(['/orcamentos', copy.id, 'editar']);
    } catch (e) {
      this.fail(e, 'Não foi possível duplicar.');
    } finally {
      this.busy.set(null);
    }
  }

  protected async pdf(quote: RentalQuote) {
    this.busy.set(quote.id);
    try {
      await exportStandaloneQuotePdf(quote, await this.company.getCompanyProfile().catch(() => undefined));
    } catch (e) {
      this.fail(e, 'Não foi possível exportar o PDF.');
    } finally {
      this.busy.set(null);
    }
  }

  protected async expireOverdue() {
    this.busy.set(-1);
    try {
      const { expired } = await this.quotesApi.expireOverdue();
      this.confirmExpire.set(false);
      this.notice.set(`${expired} orçamentos vencidos marcados como expirados.`);
      await this.load();
    } catch (e) {
      this.fail(e, 'Não foi possível expirar os vencidos.');
    } finally {
      this.busy.set(null);
    }
  }

  private async run(quote: RentalQuote, action: () => Promise<RentalQuote>, message: string) {
    this.busy.set(quote.id);
    this.error.set('');
    try {
      const updated = await action();
      this.quotes.update(list => list.map(q => (q.id === updated.id ? updated : q)));
      this.notice.set(message);
    } catch (e) {
      this.fail(e, 'Não foi possível atualizar o orçamento.');
    } finally {
      this.busy.set(null);
    }
  }

  private fail(e: unknown, fallback: string) {
    this.error.set(e instanceof Error && e.message ? e.message : fallback);
  }

  private async load() {
    this.loading.set(true);
    try {
      this.quotes.set(await this.quotesApi.listQuotes());
    } catch (e) {
      this.fail(e, 'Não foi possível carregar os orçamentos.');
    } finally {
      this.loading.set(false);
    }
  }
}
