import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { Skeleton } from 'primeng/skeleton';
import { Tag } from 'primeng/tag';

import type { Customer } from '../../interfaces/customer';
import { leadOriginLabel } from '../../interfaces/lead';
import type { RentalQuote, RentalQuoteStatus } from '../../interfaces/rental-quote';
import { CompanyProfileService } from '../../services/company-profile.service';
import { CustomerService } from '../../services/customer.service';
import { RentalQuoteService } from '../../services/rental-quote.service';
import { formatCurrencyCents } from '../../../../../../packages/catalogo/prices';
import { isGenericQuoteName, quoteLeadLabel } from '../../utils/quote-identity';
import { formatDateBr, isOverdue, PERIOD_LABELS, quoteWhatsappLink, rentalDuration, statusView } from '../../utils/quote-utils';
import { exportStandaloneQuotePdf } from '../../utils/rental-contract-pdf';

@Component({
  selector: 'app-gestor-orcamento-detalhe',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, ButtonModule, Dialog, Message, Select, Skeleton, Tag],
  templateUrl: './gestor-orcamento-detalhe.html',
  styleUrl: './gestor-orcamento-detalhe.css',
})
export class GestorOrcamentoDetalhePage implements OnInit {
  private readonly quotesApi = inject(RentalQuoteService);
  private readonly customers = inject(CustomerService);
  private readonly company = inject(CompanyProfileService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly money = formatCurrencyCents;
  protected readonly date = formatDateBr;
  protected readonly leadLabel = quoteLeadLabel;
  protected readonly isGeneric = isGenericQuoteName;
  protected readonly periods = PERIOD_LABELS;
  protected readonly originLabel = leadOriginLabel;

  protected readonly quote = signal<RentalQuote | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  /** Janela "Para quem é o contrato?" */
  protected readonly choosing = signal(false);
  protected target: 'lead' | 'customer' = 'lead';
  protected customerId: number | null = null;
  protected readonly people = signal<Customer[]>([]);

  protected readonly view = computed(() => { const q = this.quote(); return q ? statusView(q) : null; });
  protected readonly whatsapp = computed(() => { const q = this.quote(); return q ? quoteWhatsappLink(q) : null; });
  protected readonly open = computed(() => { const s = this.quote()?.status; return s === 'draft' || s === 'sent'; });
  protected readonly overdue = computed(() => { const q = this.quote(); return !!q && isOverdue(q); });
  protected readonly duration = computed(() => { const q = this.quote(); return q ? rentalDuration(q.billingPeriod, q.rentalPeriodCount) : ''; });
  protected readonly canConvert = computed(() => { const q = this.quote(); return !!q && !!q.leadName && !!q.sellerId && q.items.length > 0 && q.status !== 'approved'; });

  async ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    try {
      const found = (await this.quotesApi.listQuotes()).find(q => q.id === id) ?? null;
      this.quote.set(found);
      if (!found) this.error.set('Orçamento não encontrado.');
    } catch (e) {
      this.fail(e, 'Não foi possível carregar o orçamento.');
    } finally {
      this.loading.set(false);
    }
  }

  protected async sendWhatsapp() {
    const q = this.quote(), url = this.whatsapp();
    if (!q || !url) return;
    window.open(url, '_blank', 'noopener');
    if (q.status === 'draft') await this.setStatus('sent', 'Marcado como enviado.');
  }

  protected setStatus(status: RentalQuoteStatus, message: string) {
    const q = this.quote();
    return q ? this.run(() => this.quotesApi.setStatus(q.id, status), message) : Promise.resolve();
  }

  protected renew() {
    const q = this.quote();
    return q ? this.run(() => this.quotesApi.renew(q.id), 'Validade renovada por 7 dias.') : Promise.resolve();
  }

  protected async duplicate() {
    const q = this.quote();
    if (!q) return;
    this.busy.set(true);
    try {
      const copy = await this.quotesApi.duplicate(q.id);
      void this.router.navigate(['/orcamentos', copy.id, 'editar']);
    } catch (e) {
      this.fail(e, 'Não foi possível duplicar.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async pdf() {
    const q = this.quote();
    if (!q) return;
    this.busy.set(true);
    try {
      await exportStandaloneQuotePdf(q, await this.company.getCompanyProfile().catch(() => undefined));
    } catch (e) {
      this.fail(e, 'Não foi possível exportar o PDF.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async openConvert() {
    const q = this.quote();
    if (!q || !this.canConvert()) return;
    this.target = isGenericQuoteName(q.leadName || q.customerName) ? 'customer' : 'lead';
    this.customerId = null;
    this.choosing.set(true);
    if (!this.people().length) {
      try {
        this.people.set((await this.customers.listPeople()).filter(p => p.status === 'active' && !isGenericQuoteName(p.nome)));
      } catch {
        this.error.set('Não foi possível carregar os clientes.');
      }
    }
  }

  protected async convert() {
    const q = this.quote();
    if (!q || this.busy()) return;
    if (this.target === 'customer' && !this.customerId) {
      this.error.set('Escolha o cliente do contrato.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const contract = await this.quotesApi.convertToContract(q.id, this.target === 'customer' ? this.customerId ?? undefined : undefined);
      this.choosing.set(false);
      void this.router.navigate(['/contratos', contract.id, 'editar']);
    } catch (e) {
      this.fail(e, 'Não foi possível transformar o orçamento em contrato.');
    } finally {
      this.busy.set(false);
    }
  }

  private async run(action: () => Promise<RentalQuote>, message: string) {
    this.busy.set(true);
    this.error.set('');
    try {
      this.quote.set(await action());
      this.notice.set(message);
    } catch (e) {
      this.fail(e, 'Não foi possível atualizar o orçamento.');
    } finally {
      this.busy.set(false);
    }
  }

  private fail(e: unknown, fallback: string) {
    this.error.set(e instanceof Error && e.message ? e.message : fallback);
  }
}
