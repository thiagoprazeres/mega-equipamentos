import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  LucideArrowLeft as ArrowLeft, LucideDynamicIcon, LucideFileSignature as ContractIcon, LucideFileText as QuoteIcon,
  LucideHandshake as LeadIcon, LucideMessageCircle as Chat, LucidePlus as Plus, LucideQrCode as PixIcon,
  LucideReceipt as ReceivableIcon,
} from '@lucide/angular';
import { ButtonModule } from 'primeng/button';
import { Message } from 'primeng/message';
import { SelectButton } from 'primeng/selectbutton';
import { Skeleton } from 'primeng/skeleton';
import { Tag } from 'primeng/tag';
import { FormsModule } from '@angular/forms';

import type { Customer, CustomerSituation } from '../../interfaces/customer';
import { CustomerService, type CustomerTimeline, type TimelineKind } from '../../services/customer.service';
import { eventLink, eventStatus, eventTitle, groupByYear } from './timeline';

type KindFilter = 'todos' | 'comercial' | 'contratos' | 'financeiro';
const FILTER_KINDS: Record<KindFilter, TimelineKind[] | null> = {
  todos: null, comercial: ['lead', 'quote'], contratos: ['contract'], financeiro: ['charge', 'receivable'],
};

@Component({
  selector: 'app-gestor-cliente-detalhe',
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink, LucideDynamicIcon, ButtonModule, Message, SelectButton, Skeleton, Tag],
  templateUrl: './gestor-cliente-detalhe.html',
  styleUrl: './gestor-cliente-detalhe.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GestorClienteDetalhePage implements OnInit {
  private readonly customers = inject(CustomerService);
  private readonly route = inject(ActivatedRoute);

  protected readonly ArrowLeft = ArrowLeft;
  protected readonly Plus = Plus;
  protected readonly Chat = Chat;
  protected readonly icons: Record<TimelineKind, unknown> = {
    lead: LeadIcon, quote: QuoteIcon, contract: ContractIcon, charge: PixIcon, receivable: ReceivableIcon,
  };
  protected readonly situationLabel: Record<CustomerSituation, string> = { ativo: 'Ativo', inativo: 'Inativo', 'sem-contrato': 'Sem contrato' };
  protected readonly situationSeverity: Record<CustomerSituation, 'success' | 'secondary' | 'contrast'> = {
    ativo: 'success', inativo: 'secondary', 'sem-contrato': 'contrast',
  };
  protected readonly today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Recife' });
  protected readonly status = eventStatus;
  protected readonly title = eventTitle;
  protected readonly link = eventLink;

  protected readonly data = signal<CustomerTimeline | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected filter: KindFilter = 'todos';
  protected readonly filterValue = signal<KindFilter>('todos');

  protected readonly filterOptions = computed(() => {
    const events = this.data()?.events ?? [];
    const count = (f: KindFilter) => events.filter(e => !FILTER_KINDS[f] || FILTER_KINDS[f]!.includes(e.kind)).length;
    return ([['todos', 'Tudo'], ['comercial', 'Comercial'], ['contratos', 'Contratos'], ['financeiro', 'Financeiro']] as const)
      .map(([value, label]) => ({ value, label: `${label} (${count(value)})` }));
  });
  protected readonly groups = computed(() => {
    const kinds = FILTER_KINDS[this.filterValue()];
    return groupByYear((this.data()?.events ?? []).filter(e => !kinds || kinds.includes(e.kind)));
  });
  protected readonly whatsappUrl = computed(() => {
    const c = this.data()?.customer;
    let digits = (c?.whatsapp || c?.phone || '').replace(/\D/g, '');
    if (digits.length === 10 || digits.length === 11) digits = '55' + digits;
    return digits.length >= 12 ? `https://wa.me/${digits}` : null;
  });

  protected address(c: Customer) {
    return [c.address, c.city, c.state].filter(Boolean).join(' · ');
  }

  protected contactNames(c: Customer) {
    return (c.contacts ?? []).map(x => x.name).join(', ');
  }

  async ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    try {
      this.data.set(await this.customers.getTimeline(id));
    } catch (e) {
      this.error.set(e instanceof Error && e.message ? e.message : 'Não foi possível carregar o cliente.');
    } finally {
      this.loading.set(false);
    }
  }
}
