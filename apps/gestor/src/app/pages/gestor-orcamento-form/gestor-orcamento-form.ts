import { isGenericQuoteName } from '../../utils/quote-identity';
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MaskitoDirective } from '@maskito/angular';
import { type MaskitoOptions, type MaskitoElement, maskitoUpdateElement } from '@maskito/core';
import { maskitoEventHandler } from '@maskito/kit';

import type { Equipamento } from '../../../../../../packages/catalogo/equipamento';
import { leadOriginLabel, type Lead } from '../../interfaces/lead';
import type { RentalBillingPeriod } from '../../interfaces/rental-contract';
import type { RentalQuote, RentalQuoteItem, RentalQuoteStatus } from '../../interfaces/rental-quote';
import type { StaffUser } from '../../interfaces/staff-user';
import { AuthService } from '../../services/auth.service';
import { CatalogService } from '../../services/catalog.service';
import { LeadService } from '../../services/lead.service';
import {
  RentalQuoteEditorInput,
  RentalQuoteService,
} from '../../services/rental-quote.service';
import { StaffUserService } from '../../services/staff-user.service';
import {
  centsToDecimalInput,
  digitsToCurrencyInput,
  formatCurrencyCents,
  parseCurrencyToCents,
} from '../../../../../../packages/catalogo/prices';
import { matchesSearchQuery } from '../../utils/search';
import { GestorApiService } from '../../services/gestor-api.service';
import type { AvailabilityDay, AvailabilityItem } from '../gestor-disponibilidade/gestor-disponibilidade';
import { ButtonModule } from 'primeng/button';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { Tag } from 'primeng/tag';

const PERIOD_DAYS: Record<RentalBillingPeriod, number> = { daily: 1, weekly: 7, fortnightly: 15, monthly: 30 };

/** Último dia da locação: início + (dias do período × quantidade) − 1. */
export function quoteEndDate(startDate: string, period: RentalBillingPeriod, count: number): string {
  const [y, m, d] = startDate.split('-').map(Number);
  const end = new Date(Date.UTC(y!, m! - 1, d!));
  end.setUTCDate(end.getUTCDate() + PERIOD_DAYS[period] * Math.max(1, Math.trunc(count) || 1) - 1);
  return end.toISOString().slice(0, 10);
}

/** Aviso quando a quantidade passa do disponível no período; nada se o total do estoque não é confiável. */
export function shortageNote(item: AvailabilityItem | undefined, quantity: number): string {
  if (!item || item.suspectTotal || quantity <= item.available) return '';
  return item.available <= 0 ? 'Sem peças livres no período' : `Só ${item.available} livres no período`;
}

const QUOTE_FORM_LOAD_TIMEOUT_MS = 6500;
type PriceCentsField =
  | 'dailyPriceCents'
  | 'weeklyPriceCents'
  | 'fortnightlyPriceCents'
  | 'monthlyPriceCents';
const PRICE_FIELD_BY_PERIOD: Record<RentalBillingPeriod, PriceCentsField> = {
  daily: 'dailyPriceCents',
  weekly: 'weeklyPriceCents',
  fortnightly: 'fortnightlyPriceCents',
  monthly: 'monthlyPriceCents',
};

const formattingCurrencyElements = new WeakSet<MaskitoElement>();
const CURRENCY_CENTS_MASK: MaskitoOptions = {
  mask: /^.*$/,
  plugins: [
    maskitoEventHandler('input', normalizeCurrencyCentsInput),
    maskitoEventHandler('blur', normalizeCurrencyCentsInput),
    maskitoEventHandler('focus', normalizeCurrencyCentsInput),
  ],
};

function normalizeCurrencyCentsInput(element: MaskitoElement): void {
  if (formattingCurrencyElements.has(element)) {
    return;
  }

  const formatted = digitsToCurrencyInput(element.value);

  if (element.value === formatted) {
    return;
  }

  formattingCurrencyElements.add(element);

  try {
    maskitoUpdateElement(element, {
      value: formatted,
      selection: [formatted.length, formatted.length],
    });
  } finally {
    formattingCurrencyElements.delete(element);
  }
}

@Component({
  selector: 'app-gestor-orcamento-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    MaskitoDirective,
    ButtonModule,
    Message,
    Skeleton,
    Tag,
  ],
  templateUrl: './gestor-orcamento-form.html',
  styleUrl: './gestor-orcamento-form.css',
})
export class GestorOrcamentoFormPage implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly api = inject(GestorApiService);
  protected availability = new Map<number, AvailabilityItem>();
  protected availabilityRange = '';
  protected readonly shortage = shortageNote;

  protected readonly currencyMask: MaskitoOptions = CURRENCY_CENTS_MASK;
  protected readonly periodOptions: Array<{ value: RentalBillingPeriod; label: string }> = [
    { value: 'daily', label: 'Diária' },
    { value: 'weekly', label: 'Semanal' },
    { value: 'fortnightly', label: 'Quinzenal' },
    { value: 'monthly', label: 'Mensal' },
  ];
  protected readonly statusOptions: Array<{ value: RentalQuoteStatus; label: string }> = [
    { value: 'draft', label: 'Rascunho' },
    { value: 'sent', label: 'Enviado' },
    { value: 'approved', label: 'Aprovado' },
    { value: 'rejected', label: 'Recusado' },
    { value: 'expired', label: 'Expirado' },
  ];

  protected leads: Lead[] = [];
  protected sellers: StaffUser[] = [];
  protected equipments: Equipamento[] = [];
  protected quoteItems: RentalQuoteItem[] = [];
  protected loading = true;
  protected loadFailed = false;
  protected saving = false;
  protected editingQuote: RentalQuote | null = null;
  protected errorMessage = '';
  protected successMessage = '';

  protected readonly form = this.formBuilder.nonNullable.group({
    leadQuery: [''],
    leadId: [0],
    leadName: ['', Validators.required],
    leadDocument: [''],
    leadEmail: ['', Validators.email],
    leadPhone: [''],
    leadAddress: [''],
    leadCity: [''],
    leadState: [''],
    sellerId: [0],
    billingPeriod: ['daily' as RentalBillingPeriod, Validators.required],
    rentalPeriodCount: [1, [Validators.required, Validators.min(1)]],
    startDate: [todayInputValue(), Validators.required],
    validUntil: [dateInputValue(addDays(new Date(), 7))],
    deliveryAddress: [''],
    worksiteAddress: [''],
    shipping: [centsToDecimalInput(0), Validators.required],
    discount: [centsToDecimalInput(0), Validators.required],
    surcharge: [centsToDecimalInput(0), Validators.required],
    notes: [''],
    status: ['draft' as RentalQuoteStatus, Validators.required],
  });
  protected readonly itemForm = this.formBuilder.nonNullable.group({
    equipmentQuery: [''],
    equipmentId: [0, [Validators.required, Validators.min(1)]],
    quantity: [1, [Validators.required, Validators.min(1)]],
  });

  constructor(
    private readonly authService: AuthService,
    private readonly catalogService: CatalogService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly leadService: LeadService,
    private readonly quoteService: RentalQuoteService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly staffUserService: StaffUserService
  ) {}

  async ngOnInit() {
    if (isBrowserRuntime()) {
      await this.loadPageData();
    }
  }

  protected get pageTitle(): string {
    return this.editingQuote ? `Editar orçamento ${this.editingQuote.quoteNumber}` : 'Novo orçamento';
  }

  protected changeQuoteBillingPeriod() {
    this.repriceQuoteItemsForBillingPeriod(this.form.controls.billingPeriod.value);
    void this.loadAvailability();
  }

  protected changeQuoteRentalPeriodCount() {
    this.recalculateItemTotals();
    void this.loadAvailability();
  }

  protected changeQuoteLead() {
    const lead = this.leads.find((item) => item.id === Number(this.form.controls.leadId.value)) ?? null;

    if (lead) {
      this.patchLeadSnapshot(lead);
    }
  }

  protected filteredLeadOptions(): Lead[] {
    const query = this.form.controls.leadQuery.value;
    const selectedLeadId = Number(this.form.controls.leadId.value);
    const selectedLead = this.leads.find((lead) => lead.id === selectedLeadId) ?? null;
    const filtered = this.leads.filter((lead) => !isGenericQuoteName(lead.nome) &&
      matchesSearchQuery(query, [
        lead.id,
        lead.nome,
        lead.document,
        lead.email,
        lead.phone,
        lead.whatsapp,
        lead.address,
        lead.city,
        lead.state,
        lead.interestCategoryName,
        leadOriginLabel(lead.origin),
      ])
    );

    if (selectedLead && !filtered.some((lead) => lead.id === selectedLead.id)) {
      return [selectedLead, ...filtered];
    }

    return filtered;
  }

  protected leadOptionLabel(lead: Lead): string {
    const contact = lead.whatsapp || lead.phone || lead.email || 'sem contato';
    return `#${lead.id} - ${lead.nome} | ${contact}`;
  }

  protected addItem() {
    if (this.itemForm.invalid) {
      this.itemForm.markAllAsTouched();
      return;
    }

    const value = this.itemForm.getRawValue();
    const equipment = this.equipments.find((item) => item.id === Number(value.equipmentId));

    if (!equipment) {
      this.errorMessage = 'Selecione um equipamento válido.';
      return;
    }

    const quantity = Math.max(1, Math.trunc(Number(value.quantity) || 1));
    const billingPeriod = this.form.controls.billingPeriod.value;
    const rentalPeriodCount = this.currentRentalPeriodCount();
    const unitPriceCents = equipment.precos?.[PRICE_FIELD_BY_PERIOD[billingPeriod]] ?? 0;
    const assetValueCents = Math.max(0, Math.trunc(Number(equipment.assetValueCents) || 0));
    this.quoteItems = [
      ...this.quoteItems,
      {
        equipmentId: equipment.id,
        equipmentName: equipment.nome,
        quantity,
        billingPeriod,
        unitPriceCents,
        totalPriceCents: quantity * unitPriceCents * rentalPeriodCount,
        assetValueCents,
        sortOrder: this.quoteItems.length + 1,
      },
    ];
    this.errorMessage = '';
    this.itemForm.reset({
      equipmentQuery: '',
      equipmentId: 0,
      quantity: 1,
    });
  }

  protected removeItem(index: number) {
    this.quoteItems = this.quoteItems.filter((_, itemIndex) => itemIndex !== index);
  }

  protected selectedEquipmentStockLabel(): string {
    const equipmentId = Number(this.itemForm.controls.equipmentId.value);
    if (!equipmentId) return 'Selecione um equipamento';
    const item = this.availability.get(equipmentId);
    if (!item) return 'Disponibilidade não carregada';
    if (item.suspectTotal) return 'Estoque a conferir';
    return `${Math.max(0, item.available)} livres no período`;
  }

  protected availabilityOf(equipmentId: number): AvailabilityItem | undefined {
    return this.availability.get(equipmentId);
  }

  /** Recarrega o disponível quando muda o início, a tabela ou a quantidade de períodos. */
  protected async loadAvailability() {
    const v = this.form.getRawValue();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.startDate)) return;
    const end = quoteEndDate(v.startDate, v.billingPeriod, Number(v.rentalPeriodCount));
    try {
      const data = await this.api.request<AvailabilityDay>(`/equipments/availability?date=${v.startDate}&end=${end}`);
      this.availability = new Map(data.items.map(i => [i.id, i]));
      this.availabilityRange = `${formatBr(v.startDate)} a ${formatBr(end)}`;
    } catch {
      this.availability = new Map();
      this.availabilityRange = '';
    } finally {
      this.changeDetector.detectChanges();
    }
  }

  protected selectedEquipmentPriceLabel(): string {
    const equipmentId = Number(this.itemForm.controls.equipmentId.value);
    const equipment = this.equipments.find((item) => item.id === equipmentId);

    if (!equipment?.precos) {
      return formatCurrencyCents(0);
    }

    const period = this.form.controls.billingPeriod.value;
    return formatCurrencyCents(equipment.precos[PRICE_FIELD_BY_PERIOD[period]] ?? 0);
  }

  protected filteredEquipmentOptions(): Equipamento[] {
    const query = this.itemForm.controls.equipmentQuery.value;
    return [...this.equipments]
      .filter((equipment) =>
        matchesSearchQuery(query, [
          equipment.codigoInterno,
          equipment.codigo,
          equipment.equipamentoCategoria.codigo,
          equipment.equipamentoCategoria.nome,
          equipment.nome,
          equipment.nomeTecnico,
          equipment.slug,
        ])
      )
      .sort(compareEquipmentByInternalCode);
  }

  protected equipmentOptionLabel(equipment: Equipamento): string {
    const code = equipment.codigoInterno || equipment.codigo || String(equipment.id);
    const category = equipment.equipamentoCategoria.codigo
      ? ` | ${equipment.equipamentoCategoria.codigo} - ${equipment.equipamentoCategoria.nome}`
      : '';

    return `${code} - ${equipment.nome}${category}`;
  }

  protected periodLabel(period: RentalBillingPeriod): string {
    return this.periodOptions.find((option) => option.value === period)?.label ?? period;
  }

  protected rentalDurationLabel(): string {
    return formatRentalDuration(
      this.form.controls.billingPeriod.value,
      this.currentRentalPeriodCount()
    );
  }

  protected formatMoney(value: number): string {
    return formatCurrencyCents(value);
  }

  protected quoteSubtotal(): number {
    return this.quoteItems.reduce((total, item) => total + item.totalPriceCents, 0);
  }

  protected quoteTotal(): number {
    return rentalTotalCents(
      this.quoteSubtotal(),
      this.quoteShipping(),
      this.quoteDiscount(),
      this.quoteSurcharge()
    );
  }

  protected quoteShipping(): number {
    return parseCurrencyToCents(this.form.controls.shipping.value);
  }

  protected quoteDiscount(): number {
    return parseCurrencyToCents(this.form.controls.discount.value);
  }

  protected quoteSurcharge(): number {
    return parseCurrencyToCents(this.form.controls.surcharge.value);
  }

  protected async saveQuote() {
    if (this.form.invalid || this.saving) {
      this.form.markAllAsTouched();
      return;
    }

    if (!this.quoteItems.length) {
      this.errorMessage = 'Adicione pelo menos um equipamento ao orçamento.';
      return;
    }

    const value = this.form.getRawValue();
    const lead = this.leads.find((item) => item.id === Number(value.leadId)) ?? null;
    const seller = this.sellers.find((item) => item.id === Number(value.sellerId)) ?? null;

    if (!value.leadName.trim() || (!lead && !this.editingQuote && isGenericQuoteName(value.leadName))) {
      this.errorMessage = 'Informe o nome do lead ou escolha um atendimento.';
      return;
    }
    if (!lead && !this.editingQuote && !value.leadPhone.trim() && !value.leadEmail.trim()) {
      this.errorMessage = 'Informe um contato do lead: WhatsApp, telefone ou e-mail.';
      return;
    }

    this.saving = true;
    this.errorMessage = '';
    this.successMessage = '';

    try {
      const payload: RentalQuoteEditorInput = {
        id: this.editingQuote?.id,
        lead,
        leadName: value.leadName,
        leadDocument: value.leadDocument,
        leadEmail: value.leadEmail,
        leadPhone: value.leadPhone,
        leadAddress: value.leadAddress,
        leadCity: value.leadCity,
        leadState: value.leadState,
        seller,
        billingPeriod: value.billingPeriod,
        rentalPeriodCount: normalizeRentalPeriodCount(value.rentalPeriodCount),
        startDate: value.startDate,
        validUntil: value.validUntil,
        deliveryAddress: value.deliveryAddress,
        worksiteAddress: value.worksiteAddress,
        notes: value.notes,
        status: value.status,
        items: this.itemsForQuoteBillingPeriod(value.billingPeriod),
        shippingCents: parseCurrencyToCents(value.shipping),
        discountCents: parseCurrencyToCents(value.discount),
        surchargeCents: parseCurrencyToCents(value.surcharge),
      };

      await this.quoteService.saveQuote(payload);
      this.successMessage = 'Orçamento salvo com sucesso.';
      void this.router.navigateByUrl('/orcamentos');
    } catch (error) {
      this.errorMessage =
        error instanceof Error && error.message ? error.message : 'Não foi possível salvar o orçamento.';
    } finally {
      this.saving = false;
      this.changeDetector.detectChanges();
    }
  }

  protected async signOut() {
    await this.authService.signOut();
    void this.router.navigateByUrl('/login');
  }

  private async loadPageData() {
    this.loading = true;
    this.loadFailed = false;
    this.errorMessage = '';

    try {
      const editingId = this.editingQuoteId();
      const [leads, sellers, equipments, quotes] = await withTimeout(
        Promise.all([
          this.leadService.listLeads(true),
          this.staffUserService.listSellers(),
          this.catalogService.listEquipments(),
          editingId ? this.quoteService.listQuotes() : Promise.resolve([]),
        ]),
        QUOTE_FORM_LOAD_TIMEOUT_MS
      );

      this.leads = leads;
      this.sellers = sellers;
      this.equipments = equipments;

      if (editingId) {
        const quote = quotes.find((item) => item.id === editingId) ?? null;

        if (!quote) {
          this.loadFailed = true;
          this.errorMessage = 'Orçamento não encontrado.';
          return;
        }

        this.populateEditForm(quote);
      } else {
        this.populateCreateForm(this.requestedLead());
      }
      void this.loadAvailability();
    } catch (error) {
      console.error('quote form load failed', error);
      this.loadFailed = true;
      this.errorMessage = 'Não foi possível carregar os dados do orçamento.';
    } finally {
      this.loading = false;
      this.changeDetector.detectChanges();
    }
  }

  private editingQuoteId(): number | null {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    return Number.isFinite(id) && id > 0 ? id : null;
  }

  private requestedLead(): Lead | null {
    const leadId = Number(this.route.snapshot.queryParamMap.get('leadId'));

    if (!Number.isFinite(leadId) || leadId <= 0) {
      return null;
    }

    return this.leads.find((lead) => lead.id === leadId) ?? null;
  }

  private populateCreateForm(lead: Lead | null = null) {
    this.editingQuote = null;
    this.quoteItems = [];
    this.form.reset({
      leadQuery: '',
      leadId: lead?.id ?? 0,
      leadName: lead?.nome ?? '',
      leadDocument: lead?.document ?? '',
      leadEmail: lead?.email ?? '',
      leadPhone: lead ? lead.whatsapp || lead.phone || '' : '',
      leadAddress: lead?.address ?? '',
      leadCity: lead?.city ?? '',
      leadState: lead?.state ?? '',
      sellerId: this.sellers[0]?.id ?? 0,
      billingPeriod: 'daily',
      rentalPeriodCount: 1,
      startDate: todayInputValue(),
      validUntil: dateInputValue(addDays(new Date(), 7)),
      deliveryAddress: '',
      worksiteAddress: '',
      shipping: centsToDecimalInput(0),
      discount: centsToDecimalInput(0),
      surcharge: centsToDecimalInput(0),
      notes: '',
      status: 'draft',
    });
    this.itemForm.reset({
      equipmentQuery: '',
      equipmentId: 0,
      quantity: 1,
    });
  }

  private populateEditForm(quote: RentalQuote) {
    this.editingQuote = quote;
    this.quoteItems = quote.items;
    this.form.reset({
      leadQuery: '',
      leadId: quote.leadId ?? 0,
      leadName: quote.leadName ?? quote.customerName ?? '',
      leadDocument: quote.leadDocument ?? quote.customerDocument ?? '',
      leadEmail: quote.leadEmail ?? quote.customerEmail ?? '',
      leadPhone: quote.leadPhone ?? quote.customerPhone ?? '',
      leadAddress: quote.leadAddress ?? quote.customerAddress ?? '',
      leadCity: quote.leadCity ?? quote.customerCity ?? '',
      leadState: quote.leadState ?? quote.customerState ?? '',
      sellerId: quote.sellerId ?? 0,
      billingPeriod: quote.billingPeriod,
      rentalPeriodCount: normalizeRentalPeriodCount(quote.rentalPeriodCount),
      startDate: quote.startDate,
      validUntil: quote.validUntil ?? '',
      deliveryAddress: quote.deliveryAddress ?? '',
      worksiteAddress: quote.worksiteAddress ?? '',
      shipping: centsToDecimalInput(quote.shippingCents),
      discount: centsToDecimalInput(quote.discountCents ?? 0),
      surcharge: centsToDecimalInput(quote.surchargeCents ?? 0),
      notes: quote.notes ?? '',
      status: quote.status,
    });
    this.itemForm.reset({
      equipmentQuery: '',
      equipmentId: 0,
      quantity: 1,
    });
  }

  /** Preço da tabela do equipamento para o período atual. */
  protected tablePrice(item: RentalQuoteItem): number | null {
    const equipment = this.equipments.find((candidate) => candidate.id === item.equipmentId);
    return equipment?.precos?.[PRICE_FIELD_BY_PERIOD[this.form.controls.billingPeriod.value]] ?? null;
  }

  /** Muda o preço só neste orçamento; o cadastro do equipamento não é alterado. */
  protected setItemPrice(index: number, text: string) {
    const cents = parsePriceCents(text);
    if (cents === null) {
      this.quoteItems = [...this.quoteItems];
      return;
    }
    this.quoteItems = this.quoteItems.map((item, i) => (i === index ? { ...item, unitPriceCents: cents } : item));
    this.recalculateItemTotals();
  }

  protected resetItemPrice(index: number) {
    const price = this.tablePrice(this.quoteItems[index]!);
    if (price !== null) this.setItemPrice(index, String(price / 100).replace('.', ','));
  }

  protected priceInput(cents: number): string {
    return (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  private recalculateItemTotals() {
    const count = this.currentRentalPeriodCount();
    this.quoteItems = this.quoteItems.map((item) => ({ ...item, totalPriceCents: item.unitPriceCents * item.quantity * count }));
  }

  private repriceQuoteItemsForBillingPeriod(billingPeriod: RentalBillingPeriod) {
    this.quoteItems = this.itemsForQuoteBillingPeriod(billingPeriod);
  }

  private itemsForQuoteBillingPeriod(billingPeriod: RentalBillingPeriod): RentalQuoteItem[] {
    const rentalPeriodCount = this.currentRentalPeriodCount();
    return this.quoteItems.map((item, index) => {
      const equipment = this.equipments.find((candidate) => candidate.id === item.equipmentId);
      const unitPriceCents =
        equipment?.precos?.[PRICE_FIELD_BY_PERIOD[billingPeriod]] ?? item.unitPriceCents;
      const quantity = Math.max(1, Math.trunc(Number(item.quantity) || 1));

      return {
        ...item,
        billingPeriod,
        quantity,
        unitPriceCents,
        totalPriceCents: unitPriceCents * quantity * rentalPeriodCount,
        sortOrder: index + 1,
      };
    });
  }

  private currentRentalPeriodCount(): number {
    return normalizeRentalPeriodCount(this.form.controls.rentalPeriodCount.value);
  }

  private patchLeadSnapshot(lead: Lead) {
    this.form.patchValue({
      leadName: lead.nome,
      leadDocument: lead.document ?? '',
      leadEmail: lead.email ?? '',
      leadPhone: lead.whatsapp || lead.phone || '',
      leadAddress: lead.address ?? '',
      leadCity: lead.city ?? '',
      leadState: lead.state ?? '',
    });
  }
}

function isBrowserRuntime(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

function withTimeout<Result>(promise: Promise<Result>, timeoutMs: number): Promise<Result> {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      reject(new Error('QUOTE_FORM_LOAD_TIMEOUT'));
    }, timeoutMs);

    promise.then(
      (result) => {
        clearTimeout(timeoutId);
        resolve(result);
      },
      (error) => {
        clearTimeout(timeoutId);
        reject(error);
      }
    );
  });
}

function todayInputValue(): string {
  return dateInputValue(new Date());
}

function addDays(value: Date, days: number): Date {
  const result = new Date(value);
  result.setDate(result.getDate() + days);
  return result;
}

function rentalTotalCents(
  subtotalCents: number,
  shippingCents: number,
  discountCents: number,
  surchargeCents: number
): number {
  return Math.max(0, subtotalCents + shippingCents - discountCents + surchargeCents);
}

function normalizeRentalPeriodCount(value: unknown): number {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? Math.max(1, Math.trunc(numberValue)) : 1;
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

function compareEquipmentByInternalCode(left: Equipamento, right: Equipamento): number {
  return equipmentCodeSortValue(left).localeCompare(equipmentCodeSortValue(right), 'pt-BR', {
    numeric: true,
    sensitivity: 'base',
  });
}

function equipmentCodeSortValue(equipment: Equipamento): string {
  const categoryCode = equipment.equipamentoCategoria.codigo;
  const equipmentCode = equipment.codigo;

  if (categoryCode && equipmentCode) {
    return `${categoryCode}.${equipmentCode}`;
  }

  return equipment.codigoInterno || equipmentCode || equipment.nome;
}

function dateInputValue(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatBr(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** "1.234,56", "12,5" ou "R$ 30" em centavos; null se não for um valor válido. */
export function parsePriceCents(text: string): number | null {
  const clean = text.replace(/[R$\s]/g, '');
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(clean)) return null;
  const cents = Math.round(Number(clean.replace(/\./g, '').replace(',', '.')) * 100);
  return cents <= 100_000_000 ? cents : null;
}
