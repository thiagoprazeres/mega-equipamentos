import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { LeadAttentionCount } from '../../services/review-count';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  LucideArchive as Archive,
  LucideDynamicIcon,
  LucideEye as Eye,
  LucidePencil as Pencil,
  LucidePlus as Plus,
  LucideReceiptText as ReceiptText,
  LucideRotateCcw as RotateCcw,
  LucideSearch as Search,
  LucideChevronsUpDown as ChangeStage,
  LucideColumns3 as Board, LucideTable2 as Grid, LucideMessageCircle as Chat, LucideChartColumn as ChartIcon,
} from '@lucide/angular';
import { ButtonModule } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { Skeleton } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Tooltip } from 'primeng/tooltip';

import type { CatalogStatus } from '../../../../../../packages/catalogo/equipamento';
import { LEAD_STAGE_OPTIONS, LEAD_LOSS_REASONS, leadStageLabel, isClosedLead, leadOriginLabel, type Lead, type LeadStage } from '../../interfaces/lead';
import { CatalogService } from '../../services/catalog.service';
import { LeadService } from '../../services/lead.service';
import { matchesSearchQuery } from '../../utils/search';
import { daysBetween, leadAttention, STALE_DAYS, whatsappLink, type LeadAttention, leadQuoteValue } from './lead-attention';
import { displayCase, sentenceCase } from '../../utils/text-case';

const formatBRL = new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL'});

@Component({
  selector: 'app-gestor-leads',
  imports: [
    ButtonModule, CurrencyPipe, Dialog, FormsModule, IconField, InputIcon, InputText, LucideDynamicIcon,
    Message, RouterLink, Select, SelectButton, Skeleton, TableModule, Tag, Tooltip,
  ],
  templateUrl: './gestor-leads.html',
  styleUrl: './gestor-leads.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GestorLeadsPage implements OnInit {
  private readonly catalogService = inject(CatalogService);
  private readonly leadService = inject(LeadService);
  private readonly navCount = inject(LeadAttentionCount);
  // Mantém o badge do menu igual à contagem desta tela depois de cada mudança.
  private readonly syncNav = effect(() => { if (!this.loading()) this.navCount.count.set(this.attentionCount()); });
  private readonly categoryNames = signal(new Map<number, string>());
  private readonly leads = signal<Lead[]>([]);

  protected readonly nice = displayCase;
  protected readonly sentence = sentenceCase;
  protected readonly icons = { Archive, Eye, Pencil, Plus, ReceiptText, RotateCcw, Search, ChangeStage, Board, Grid, Chat, Chart: ChartIcon };
  protected readonly staleDays = STALE_DAYS;
  protected readonly whatsapp = whatsappLink;
  /** "hoje": só o que pede ação (retorno vencido, sem retorno ou parado). */
  protected readonly view = signal<'hoje' | 'funil'>('hoje');
  protected viewValue: 'hoje' | 'funil' = 'hoje';
  protected readonly closeStaleOpen = signal(false);
  protected readonly viewMode = signal<'table' | 'board'>('table');
  protected readonly cardLimits = signal<Record<string, number>>({});
  protected readonly stages = LEAD_STAGE_OPTIONS;
  protected readonly reasons = LEAD_LOSS_REASONS;
  protected readonly stageLabel = leadStageLabel;
  protected readonly isClosed = isClosedLead;
  protected ownerValue = '';
  protected readonly ownerFilter = signal('');
  protected readonly owners = computed(() => [{ label: 'Todos', value: '' },
    ...[...new Set(this.rows().map(r => r.ownerName).filter((n): n is string => !!n))].sort().map(n => ({ label: n, value: n }))]);
  protected readonly moveTarget = signal<Lead | null>(null);
  protected draftStage = '';
  protected draftReturn = '';
  protected draftReason = '';
  protected moveError = '';
  private readonly today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Recife' }).format(new Date());
  protected readonly stageFilter = signal('');
  protected readonly query = signal('');
  protected readonly status = signal<CatalogStatus>('active');
  protected readonly first = signal(0);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly feedback = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  protected readonly updating = signal(false);
  protected readonly archiveTarget = signal<Lead | null>(null);
  protected readonly totalLeads = computed(() => this.leads().length);

  private readonly rows = computed(() => {
    const categoryNames = this.categoryNames();
    return this.leads().map((lead) => ({
      ...lead,
      status: lead.status ?? 'active',
      newest: (lead.createdAt ? Date.parse(lead.createdAt) || 0 : 0) + lead.id / 1_000_000,
      contact: lead.whatsapp || lead.phone || '',
      stage: lead.stage || 'Novo',
      ownerName: lead.ownerName || lead.history?.originalOwner,
      interest: lead.equipmentName || lead.interestCategoryName || categoryNames.get(lead.interestCategoryId ?? 0) || lead.history?.originalInterest || 'Não informado',
      quoteNumbers: lead.documents?.length
        ? lead.documents.map(d => d.quoteNumber).join('; ') : lead.history?.confirmedQuote,
      quoteValues: lead.documents?.length
        ? lead.documents.map(d => formatBRL.format(d.totalCents / 100)).join('; ') : undefined,
      contractNumbers: lead.documents?.length
        ? lead.documents.map(d => d.contractNumber || '—').join('; ') : lead.history?.confirmedContract,
      originLabel: leadOriginLabel(lead.origin),
      attention: leadAttention(lead, this.today),
      quoteTotalCents: leadQuoteValue(lead),
    }));
  });

  private readonly scope = computed(() => {
    const status = this.status();
    const query = this.query();
    return this.rows().filter((lead) =>
      (!this.ownerFilter() || (lead.ownerName || '') === this.ownerFilter()) &&
      (this.view() === 'funil' || (lead.attention !== null && lead.status === 'active')) &&
      lead.status === status &&
      matchesSearchQuery(query, [
        lead.id, lead.nome, lead.contactName, lead.document, lead.email, lead.phone, lead.whatsapp,
        lead.personType ?? '',
        lead.city, lead.state, lead.interest, lead.originLabel, lead.quoteNumbers, lead.quoteValues,
        lead.contractNumbers, lead.history?.originalReference, lead.history?.confirmedQuote,
        lead.history?.confirmedContract, lead.ownerName, leadStageLabel(lead.stage),
      ]),
    );
  });

  protected readonly funnel = computed(() => {
    const counts = new Map<string, number>();
    for (const lead of this.scope()) counts.set(lead.stage, (counts.get(lead.stage) || 0) + 1);
    return this.stages.map(stage => ({ ...stage, count: counts.get(stage.value) || 0 }));
  });
  protected readonly scopeCount = computed(() => this.scope().length);
  protected readonly attentionCount = computed(() => this.rows().filter(r => r.status === 'active' && r.attention).length);
  protected readonly staleCount = computed(() => this.rows().filter(r => r.status === 'active' && r.attention === 'parado').length);
  protected readonly viewOptions = computed(() => [
    { value: 'hoje', label: `Para hoje (${this.attentionCount()})` },
    { value: 'funil', label: 'Funil completo' },
  ]);
  protected readonly attentionLabel: Record<LeadAttention, string> = {
    vencido: 'Retorno vencido', 'sem-retorno': 'Sem retorno agendado', parado: `Parado há mais de ${STALE_DAYS} dias`,
  };
  protected readonly filteredLeads = computed(() => this.scope().filter(r => !this.stageFilter() || r.stage === this.stageFilter()));
  protected readonly lanes = computed(() => {
    const sorted = [...this.filteredLeads()].sort((a,b) => b.newest - a.newest);
    return this.funnel().filter(s => !this.stageFilter() || s.value === this.stageFilter()).map(s => ({
      ...s, cards: sorted.filter(r => r.stage === s.value).slice(0, this.cardLimits()[s.value] || 10),
    }));
  });

  protected moreCards(stage: string): void {
    this.cardLimits.update(limits => ({ ...limits, [stage]: (limits[stage] || 10) + 10 }));
  }

  /** Linhas falsas para o skeleton enquanto a lista carrega. */
  protected readonly skeletonRows = Array.from({ length: 8 }, (_, i) => ({ id: -1 - i }));
  protected readonly showSkeleton = computed(() => this.loading() && this.leads().length === 0);

  /**
   * Coluna "Próxima ação", como na planilha: o texto da ação em destaque e,
   * embaixo, o prazo. Encerrados mostram o motivo da perda ou a data do ganho.
   */
  protected nextStep(lead: Lead): { action: string; when: string; tone: 'due' | 'soon' | 'muted' | '' } {
    const action = sentenceCase(lead.nextAction || '');
    const date = (iso?: string) => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + (iso.slice(0, 4) === this.today.slice(0, 4) ? '' : '/' + iso.slice(2, 4)) : '';
    if (isClosedLead(lead.stage)) {
      const won = lead.stage === 'Fechado';
      return {
        action: won ? (action || 'Ganho') : (sentenceCase(lead.lossReason || '') || action || 'Perdido'),
        when: lead.closedOn ? (won ? 'Ganho em ' : 'Perdido em ') + date(lead.closedOn) : '', tone: 'muted',
      };
    }
    if (!lead.followUpOn) return { action, when: 'Sem data', tone: 'muted' };
    const days = daysBetween(this.today, lead.followUpOn);
    if (days < 0) return { action, when: `Atrasado há ${-days} ${days === -1 ? 'dia' : 'dias'}`, tone: 'due' };
    if (days === 0) return { action, when: 'Hoje', tone: 'due' };
    if (days === 1) return { action, when: 'Amanhã', tone: 'soon' };
    return { action, when: date(lead.followUpOn), tone: '' };
  }

  protected attentionText(attention: LeadAttention | null): string {
    return attention ? this.attentionLabel[attention] : '';
  }

  protected isText(value: unknown): boolean {
    return typeof value === 'string' && value.length > 0;
  }

  protected openMove(lead: Lead): void {
    this.draftStage = lead.stage || 'Novo';
    this.draftReturn = lead.followUpOn || '';
    this.draftReason = lead.lossReason || '';
    this.moveError = '';
    this.moveTarget.set(lead);
  }

  /** Arrastar no Quadro: soltar em outra coluna abre a movimentação já com a etapa de destino. */
  protected readonly dragged = signal<Lead | null>(null);
  protected readonly dragOver = signal<LeadStage | null>(null);

  protected startDrag(event: DragEvent, lead: Lead): void {
    this.dragged.set(lead);
    event.dataTransfer?.setData('text/plain', String(lead.id));
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  protected allowDrop(event: DragEvent, stage: LeadStage): void {
    const lead = this.dragged();
    if (!lead || lead.stage === stage) return;
    event.preventDefault();
    this.dragOver.set(stage);
  }

  protected dropCard(event: DragEvent, stage: LeadStage): void {
    event.preventDefault();
    const lead = this.dragged();
    this.dragged.set(null);
    this.dragOver.set(null);
    if (!lead || lead.stage === stage) return;
    this.openMove(lead);
    this.draftStage = stage;
  }

  protected async saveMove(): Promise<void> {
    const target = this.moveTarget();
    if (!target || this.updating()) return;
    if (this.draftStage === 'Perdido' && !this.draftReason && target.stage !== 'Perdido') {
      this.moveError = 'Selecione o motivo da perda.';
      return;
    }
    if (!isClosedLead(this.draftStage) && !this.draftReturn) {
      this.moveError = 'Agende a data do próximo retorno.';
      return;
    }
    this.updating.set(true);
    try {
      const saved = await this.leadService.moveLead(target.id, {
        stage: this.draftStage, expectedStage: target.stage || 'Novo', followUpOn: this.draftReturn,
        closedOn: this.draftStage === target.stage ? target.closedOn : undefined, lossReason: this.draftReason,
      });
      this.leads.update(rows => rows.map(row => row.id !== target.id ? row : {
        ...row, stage: saved.stage, closedOn: saved.closedOn, followUpOn: saved.followUpOn,
        lossReason: saved.lossReason, movements: saved.movements,
      }));
      this.moveTarget.set(null);
      this.feedback.set({severity: 'success', text: 'Negociação atualizada.'});
    } catch (error) {
      this.moveError = error instanceof Error ? error.message : 'Não foi possível atualizar a negociação.';
    } finally {
      this.updating.set(false);
    }
  }

  ngOnInit(): void {
    void this.loadLeads();
  }

  protected async loadLeads(): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      const [leads, categories] = await Promise.all([
        this.leadService.listLeads(true),
        this.catalogService.listCategories({ includeArchived: true }),
      ]);
      this.categoryNames.set(new Map(categories.map((category) => [category.id, category.nome])));
      this.leads.set(leads);
    } catch {
      this.loadError.set('Não foi possível carregar os atendimentos.');
    } finally {
      this.loading.set(false);
    }
  }

  protected setQuery(query: string): void {
    this.query.set(query);
    this.first.set(0);
  }

  protected setStatus(status: CatalogStatus): void {
    this.status.set(status);
    this.stageFilter.set('');
    this.setView(status === 'archived' ? 'funil' : this.view());
    this.first.set(0);
  }

  protected setView(view: 'hoje' | 'funil'): void {
    this.viewValue = view;
    this.view.set(view);
    this.first.set(0);
  }

  protected setOwner(owner: string): void {
    this.ownerFilter.set(owner ?? '');
    this.first.set(0);
  }

  protected async closeStale(): Promise<void> {
    if (this.updating()) return;
    this.updating.set(true);
    try {
      const { closed } = await this.leadService.closeStale();
      this.closeStaleOpen.set(false);
      this.feedback.set({ severity: 'success', text: `${closed} atendimento(s) encerrado(s) como perdidos por falta de retorno.` });
      await this.loadLeads();
    } catch (error) {
      this.feedback.set({ severity: 'error', text: error instanceof Error ? error.message : 'Não foi possível encerrar os atendimentos parados.' });
      this.closeStaleOpen.set(false);
    } finally {
      this.updating.set(false);
    }
  }

  protected async updateStatus(lead: Lead, status: CatalogStatus): Promise<void> {
    if (this.updating()) return;
    this.updating.set(true);
    this.feedback.set(null);
    try {
      if (status === 'archived') {
        await this.leadService.archiveLead(lead.id);
      } else {
        await this.leadService.restoreLead(lead.id);
      }
      this.leads.update((leads) => leads.map((item) => item.id === lead.id ? { ...item, status } : item));
      this.first.set(0);
      this.feedback.set({ severity: 'success', text: status === 'archived' ? 'Atendimento arquivado.' : 'Atendimento restaurado.' });
    } catch {
      this.feedback.set({ severity: 'error', text: 'Não foi possível atualizar o status do atendimento.' });
    } finally {
      this.archiveTarget.set(null);
      this.updating.set(false);
    }
  }
}
