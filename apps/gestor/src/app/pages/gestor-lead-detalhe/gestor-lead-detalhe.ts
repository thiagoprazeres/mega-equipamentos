import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideArrowLeft as ArrowLeft, LucidePencil as Pencil, LucideReceiptText as ReceiptText, LucideDynamicIcon } from '@lucide/angular';
import { ButtonModule } from 'primeng/button';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';

import type { EquipamentoCategoria } from '../../../../../../packages/catalogo/equipamento-categoria';
import { leadOriginLabel, leadStageLabel, type Lead, type LeadOrigin } from '../../interfaces/lead';
import { CatalogService } from '../../services/catalog.service';
import { LeadService } from '../../services/lead.service';
import type { RentalQuoteStatus } from '../../interfaces/rental-quote';
import { QUOTE_STATUS_LABELS } from '../../utils/quote-utils';
import { leadAttention, STALE_DAYS, whatsappLink } from '../gestor-leads/lead-attention';

@Component({
  selector: 'app-gestor-lead-detalhe',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideDynamicIcon, ButtonModule, Message, Tag],
  templateUrl: './gestor-lead-detalhe.html',
  styleUrl: './gestor-lead-detalhe.css',
})
export class GestorLeadDetalhePage implements OnInit {
  protected readonly ArrowLeft = ArrowLeft;
  protected readonly Pencil = Pencil;
  protected readonly ReceiptText = ReceiptText;
  protected readonly stageLabel = leadStageLabel;

  protected lead: Lead | null = null;
  protected readonly whatsapp = whatsappLink;
  private readonly today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Recife' }).format(new Date());
  protected attention(lead: Lead): string {
    const a = lead.status === 'archived' ? null : leadAttention(lead, this.today);
    return a === 'vencido' ? 'Vencido' : a === 'sem-retorno' ? 'Sem retorno agendado' : a === 'parado' ? `Parado há mais de ${STALE_DAYS} dias` : '';
  }
  protected isText(value: unknown): boolean {
    return typeof value === 'string' && value.length > 0;
  }
  protected interestCategories: EquipamentoCategoria[] = [];
  protected loading = true;
  protected errorMessage = '';

  constructor(
    private readonly catalogService: CatalogService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly leadService: LeadService,
    private readonly route: ActivatedRoute
  ) {}

  async ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('id'));

    try {
      const [leads, categories] = await Promise.all([
        this.leadService.listLeads(true),
        this.catalogService.listCategories({ includeArchived: true }),
      ]);
      this.lead = leads.find((item) => item.id === id) ?? null;
      this.interestCategories = categories;

      if (!this.lead) {
        this.errorMessage = 'Atendimento não encontrado.';
      }
    } catch (error) {
      this.errorMessage =
        error instanceof Error && error.message ? error.message : 'Não foi possível carregar o atendimento.';
    } finally {
      this.loading = false;
      this.changeDetector.detectChanges();
    }
  }

  protected formatDateTime(value?: string | Date): string {
    if (!value) {
      return '-';
    }

    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/Recife',
    }).format(new Date(value));
  }

  protected leadInterestGroup(lead: Lead): string {
    if (lead.interestCategoryName) {
      return lead.interestCategoryName;
    }

    const category = this.interestCategories.find((item) => item.id === lead.interestCategoryId);
    return category?.nome ?? '-';
  }

  protected leadOrigin(value?: LeadOrigin): string {
    return leadOriginLabel(value);
  }

  protected quoteStatus(status: RentalQuoteStatus): string {
    return QUOTE_STATUS_LABELS[status];
  }

  protected value(value?: string | number | null): string {
    return value === undefined || value === null || value === '' ? '-' : String(value);
  }
}
