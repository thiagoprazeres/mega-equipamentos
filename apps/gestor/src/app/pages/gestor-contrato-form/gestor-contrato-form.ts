import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MaskitoDirective } from '@maskito/angular';
import { type MaskitoOptions, type MaskitoElement, maskitoUpdateElement } from '@maskito/core';
import { maskitoEventHandler } from '@maskito/kit';
import {
  LucideArrowLeft as ArrowLeft,
  LucideLogOut as LogOut,
  LucidePlus as Plus,
  LucideSave as Save,
  LucideTrash2 as Trash2,
  LucideDynamicIcon,
} from "@lucide/angular";

import type { Customer } from '../../interfaces/customer';
import type { Equipamento } from '../../../../../../packages/catalogo/equipamento';
import type { StaffUser } from '../../interfaces/staff-user';
import type {
  RentalBillingPeriod,
  RentalContract,
  RentalContractItem,
  RentalContractStatus,
  RentalFinancialStatus,
  RentalOperationalCode,
  RentalPaymentMethod,
} from '../../interfaces/rental-contract';
import { AuthService } from '../../services/auth.service';
import { CatalogService } from '../../services/catalog.service';
import { CustomerService } from '../../services/customer.service';
import { CompanyProfileService } from '../../services/company-profile.service';
import {
  RentalContractEditorInput,
  RentalContractService,
} from '../../services/rental-contract.service';
import { StaffUserService } from '../../services/staff-user.service';
import { DEFAULT_CONTRACT_TERMS, normalizeContractTerms } from '../../utils/contract-terms';
import {
  formatCurrencyCents,
  centsToDecimalInput,
  DEFAULT_SHIPPING_CENTS,
  parseCurrencyToCents,
  digitsToCurrencyInput,
} from '../../../../../../packages/catalogo/prices';
import { matchesSearchQuery } from '../../utils/search';
import { parsePriceCents, priceInput } from '../../utils/price-input';

const CONTRACT_FORM_LOAD_TIMEOUT_MS = 6500;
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
  selector: 'app-gestor-contrato-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    LucideDynamicIcon,
    MaskitoDirective,
  ],
  templateUrl: './gestor-contrato-form.html',
})
export class GestorContratoFormPage implements OnInit {
  private readonly formBuilder = inject(FormBuilder);

  protected readonly ArrowLeft = ArrowLeft;
  protected readonly LogOut = LogOut;
  protected readonly Plus = Plus;
  protected readonly Save = Save;
  protected readonly Trash2 = Trash2;
  protected readonly currencyMask: MaskitoOptions = CURRENCY_CENTS_MASK;
  protected readonly periodOptions: Array<{ value: RentalBillingPeriod; label: string }> = [
    { value: 'daily', label: 'Diária' },
    { value: 'weekly', label: 'Semanal' },
    { value: 'fortnightly', label: 'Quinzenal' },
    { value: 'monthly', label: 'Mensal' },
  ];
  protected readonly statusOptions: Array<{ value: RentalContractStatus; label: string }> = [
    { value: 'draft', label: 'Rascunho' },
    { value: 'active', label: 'Ativo' },
    { value: 'closed', label: 'Encerrado' },
    { value: 'returned', label: 'Devolvido' },
    { value: 'cancelled', label: 'Cancelado' },
  ];
  protected readonly financialStatusOptions: Array<{ value: RentalFinancialStatus; label: string }> = [
    { value: 'pending', label: 'Pendente' },
    { value: 'paid', label: 'Pago' },
    { value: 'overdue', label: 'Atrasado' },
    { value: 'partial', label: 'Parcial' },
    { value: 'cancelled', label: 'Cancelado' },
  ];
  protected readonly paymentMethodOptions: Array<{ value: RentalPaymentMethod; label: string }> = [
    { value: 'not_defined', label: 'Não definido' },
    { value: 'pix', label: 'Pix' },
    { value: 'cash', label: 'Dinheiro' },
    { value: 'credit_card', label: 'Cartão de crédito' },
    { value: 'debit_card', label: 'Cartão de débito' },
    { value: 'bank_transfer', label: 'Transferência' },
    { value: 'boleto', label: 'Boleto' },
    { value: 'courtesy', label: 'Cortesia' },
    { value: 'other', label: 'Outro' },
  ];
  protected readonly operationalCodeOptions: Array<{ value: RentalOperationalCode; label: string; description: string }> = [
    { value: 'SR', label: 'SR', description: 'Sem renovação' },
    { value: 'CR', label: 'CR', description: 'Contrato renovado' },
    { value: 'SR/C', label: 'SR/C', description: 'Sem renovação/coletado' },
  ];

  protected customers: Customer[] = [];
  protected customerQuery = '';
  protected sellers: StaffUser[] = [];
  protected equipments: Equipamento[] = [];
  protected contractItems: RentalContractItem[] = [];
  protected loading = true;
  protected loadFailed = false;
  protected saving = false;
  protected editingContract: RentalContract | null = null;
  protected deliveryAddressTouched = false;
  protected worksiteAddressTouched = false;
  protected endDateTouched = false;
  private lastCustomerAddressAutofill = '';
  protected errorMessage = '';
  protected successMessage = '';

  protected readonly form = this.formBuilder.nonNullable.group({
    customerId: [0, [Validators.required, Validators.min(1)]],
    sellerId: [0, [Validators.required, Validators.min(1)]],
    billingPeriod: ['daily' as RentalBillingPeriod, Validators.required],
    rentalPeriodCount: [1, [Validators.required, Validators.min(1)]],
    startDate: [todayInputValue(), Validators.required],
    endDate: [''],
    dueDate: [todayInputValue()],
    paymentDate: [''],
    paymentMethod: ['not_defined' as RentalPaymentMethod, Validators.required],
    financialStatus: ['pending' as RentalFinancialStatus, Validators.required],
    deliveryAddress: [''],
    worksiteAddress: [''],
    shipping: [centsToDecimalInput(DEFAULT_SHIPPING_CENTS), Validators.required],
    discount: [centsToDecimalInput(0), Validators.required],
    surcharge: [centsToDecimalInput(0), Validators.required],
    notes: [''],
    terms: [DEFAULT_CONTRACT_TERMS],
    status: ['draft' as RentalContractStatus, Validators.required],
    operationalCode: ['SR' as RentalOperationalCode, Validators.required],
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
    private readonly companyProfileService: CompanyProfileService,
    private readonly customerService: CustomerService,
    private readonly rentalContractService: RentalContractService,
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
    return this.editingContract
      ? `Editar contrato ${this.editingContract.contractNumber}`
      : 'Novo contrato';
  }

  protected syncWorksiteAddressFromDelivery() {
    if (this.worksiteAddressTouched) {
      return;
    }

    this.form.controls.worksiteAddress.setValue(this.form.controls.deliveryAddress.value, {
      emitEvent: false,
    });
  }

  protected markDeliveryAddressTouched() {
    this.deliveryAddressTouched = true;
    this.syncWorksiteAddressFromDelivery();
  }

  protected markWorksiteAddressTouched() {
    this.worksiteAddressTouched = true;
  }

  protected changeCustomer() {
    const customer = this.selectedCustomer();

    this.customerQuery = customer ? this.customerOptionLabel(customer) : '';
    this.fillContractAddressesFromCustomer(customer);
  }

  protected syncEndDateFromRentalPeriod(force = false) {
    if (this.endDateTouched && !force) {
      return;
    }

    this.form.controls.endDate.setValue(
      calculateRentalEndDate(
        this.form.controls.startDate.value,
        this.form.controls.billingPeriod.value,
        this.currentRentalPeriodCount()
      )
    );
  }

  protected markEndDateTouched() {
    this.endDateTouched = true;
  }

  protected useAutomaticEndDate() {
    this.endDateTouched = false;
    this.syncEndDateFromRentalPeriod(true);
  }

  protected syncDueDateFromStartIfEmpty() {
    if (!this.form.controls.dueDate.value) {
      this.form.controls.dueDate.setValue(this.form.controls.startDate.value);
    }
  }

  protected changeContractBillingPeriod() {
    this.repriceContractItemsForBillingPeriod(this.form.controls.billingPeriod.value);
    this.syncEndDateFromRentalPeriod();
  }

  protected changeContractRentalPeriodCount() {
    this.recalculateItemTotals();
    this.syncEndDateFromRentalPeriod();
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
    const stockQuantity = equipment.stockQuantity ?? 0;

    if (stockQuantity > 0 && quantity > stockQuantity) {
      this.errorMessage = `Estoque disponível para ${equipment.nome}: ${stockQuantity} un.`;
      return;
    }

    const billingPeriod = this.form.controls.billingPeriod.value;
    const rentalPeriodCount = this.currentRentalPeriodCount();
    const unitPriceCents = equipment.precos?.[PRICE_FIELD_BY_PERIOD[billingPeriod]] ?? 0;
    const assetValueCents = Math.max(0, Math.trunc(Number(equipment.assetValueCents) || 0));
    this.contractItems = [
      ...this.contractItems,
      {
        equipmentId: equipment.id,
        equipmentName: equipment.nome,
        quantity,
        billingPeriod,
        unitPriceCents,
        totalPriceCents: quantity * unitPriceCents * rentalPeriodCount,
        assetValueCents,
        sortOrder: this.contractItems.length + 1,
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
    this.contractItems = this.contractItems.filter((_, itemIndex) => itemIndex !== index);
  }

  protected selectedEquipmentStockLabel(): string {
    const equipmentId = Number(this.itemForm.controls.equipmentId.value);
    const equipment = this.equipments.find((item) => item.id === equipmentId);

    return equipment ? `${equipment.stockQuantity ?? 0} un. em estoque` : 'Selecione um equipamento';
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

  protected filteredCustomerOptions(): Customer[] {
    const selectedCustomer = this.selectedCustomer();
    const filtered = [...this.customers]
      .filter((customer) =>
        matchesSearchQuery(this.customerQuery, [
          customer.id,
          this.customerCode(customer),
          customer.nome,
          customer.document,
          customer.email,
          customer.phone,
          customer.whatsapp,
          customer.zipCode,
          customer.address,
          customer.city,
          customer.state,
          customerContractAddress(customer),
        ])
      )
      .sort(compareCustomersByName);

    if (selectedCustomer && !filtered.some((customer) => customer.id === selectedCustomer.id)) {
      return [selectedCustomer, ...filtered];
    }

    return filtered;
  }

  protected customerOptionLabel(customer: Customer): string {
    const contact = customer.whatsapp || customer.phone || customer.email || 'Sem contato';
    const document = customer.document ? ` | ${customer.document}` : '';

    return `${this.customerCode(customer)} - ${customer.nome}${document} | ${contact}`;
  }

  protected selectedCustomerSummary(): string {
    const customer = this.selectedCustomer();

    if (!customer) {
      return 'Busque por código, nome, CPF/CNPJ, e-mail, telefone ou cidade.';
    }

    const details = [
      customer.document,
      customer.whatsapp || customer.phone || customer.email,
      customerContractAddress(customer),
    ].filter(Boolean);

    return details.length ? details.join(' | ') : 'Cliente selecionado.';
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

  protected contractSubtotal(): number {
    return this.contractItems.reduce((total, item) => total + item.totalPriceCents, 0);
  }

  protected contractTotal(): number {
    return rentalTotalCents(
      this.contractSubtotal(),
      this.contractShipping(),
      this.contractDiscount(),
      this.contractSurcharge()
    );
  }

  protected contractShipping(): number {
    return parseCurrencyToCents(this.form.controls.shipping.value);
  }

  protected contractDiscount(): number {
    return parseCurrencyToCents(this.form.controls.discount.value);
  }

  protected contractSurcharge(): number {
    return parseCurrencyToCents(this.form.controls.surcharge.value);
  }

  protected async saveContract() {
    if (this.form.invalid || this.saving) {
      this.form.markAllAsTouched();
      return;
    }

    if (!this.contractItems.length) {
      this.errorMessage = 'Adicione pelo menos um equipamento ao contrato.';
      return;
    }

    if (!this.form.controls.endDate.value) {
      this.syncEndDateFromRentalPeriod(true);
    }

    const value = this.form.getRawValue();
    const customer = this.customers.find((item) => item.id === Number(value.customerId));
    const seller = this.sellers.find((item) => item.id === Number(value.sellerId));

    if (!customer) {
      this.errorMessage = 'Selecione um cliente válido.';
      return;
    }

    if (!seller) {
      this.errorMessage = 'Selecione um vendedor válido.';
      return;
    }

    this.saving = true;
    this.errorMessage = '';
    this.successMessage = '';

    try {
      const payload: RentalContractEditorInput = {
        id: this.editingContract?.id,
        customer,
        seller,
        billingPeriod: value.billingPeriod,
        rentalPeriodCount: normalizeRentalPeriodCount(value.rentalPeriodCount),
        startDate: value.startDate,
        endDate: value.endDate,
        dueDate: value.dueDate || value.startDate,
        paymentDate: value.paymentDate,
        paymentMethod: value.paymentMethod,
        financialStatus: value.financialStatus,
        deliveryAddress: value.deliveryAddress,
        worksiteAddress: value.worksiteAddress,
        notes: value.notes,
        terms: value.terms,
        status: value.status,
        items: this.itemsForContractBillingPeriod(value.billingPeriod),
        shippingCents: parseCurrencyToCents(value.shipping),
        discountCents: parseCurrencyToCents(value.discount),
        surchargeCents: parseCurrencyToCents(value.surcharge),
        operationalCode: value.operationalCode,
      };

      await this.rentalContractService.saveContract(payload);
      this.successMessage = 'Contrato salvo com sucesso.';
      void this.router.navigateByUrl('/contratos');
    } catch (error) {
      this.errorMessage =
        error instanceof Error && error.message ? error.message : 'Não foi possível salvar o contrato.';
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
      const editingId = this.editingContractId();

      const [customers, sellers, equipments, contracts, companyProfile] = await withTimeout(
        Promise.all([
          this.customerService.listCustomers(),
          this.staffUserService.listSellers(),
          this.catalogService.listEquipments(),
          editingId ? this.rentalContractService.getContract(editingId).then((d) => [d.contract]) : Promise.resolve([]),
          editingId
            ? Promise.resolve(null)
            : this.companyProfileService.getCompanyProfile().catch((error) => {
                console.error('company profile for contract terms failed', error);
                return null;
              }),
        ]),
        CONTRACT_FORM_LOAD_TIMEOUT_MS
      );

      this.customers = customers;
      this.sellers = sellers;
      this.equipments = equipments;

      if (editingId) {
        const contract = contracts.find((item) => item.id === editingId) ?? null;

        if (!contract) {
          this.loadFailed = true;
          this.errorMessage = 'Contrato não encontrado.';
          return;
        }

        this.populateEditForm(contract);
      } else {
        this.populateCreateForm(
          normalizeContractTerms(companyProfile?.contractTerms),
          this.preselectedCustomerId()
        );
      }
    } catch (error) {
      console.error('contract form load failed', error);
      this.loadFailed = true;
      this.errorMessage = 'Não foi possível carregar os dados do contrato.';
    } finally {
      this.loading = false;
      this.changeDetector.detectChanges();
    }
  }

  private editingContractId(): number | null {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    return Number.isFinite(id) && id > 0 ? id : null;
  }

  private populateCreateForm(contractTerms = DEFAULT_CONTRACT_TERMS, customerId: number | null = null) {
    const preselectedCustomer = customerId
      ? this.customers.find((customer) => customer.id === customerId) ?? null
      : null;
    const customerAddress = preselectedCustomer ? customerContractAddress(preselectedCustomer) : '';

    this.editingContract = null;
    this.contractItems = [];
    this.deliveryAddressTouched = false;
    this.worksiteAddressTouched = false;
    this.endDateTouched = false;
    this.lastCustomerAddressAutofill = customerAddress;
    this.customerQuery = preselectedCustomer ? this.customerOptionLabel(preselectedCustomer) : '';

    if (customerId && !preselectedCustomer) {
      this.errorMessage = 'Cliente informado na URL não está disponível para novo contrato.';
    }

    this.form.reset({
      customerId: preselectedCustomer?.id ?? 0,
      sellerId: 0,
      billingPeriod: 'daily',
      rentalPeriodCount: 1,
      startDate: todayInputValue(),
      endDate: '',
      dueDate: todayInputValue(),
      paymentDate: '',
      paymentMethod: 'not_defined',
      financialStatus: 'pending',
      deliveryAddress: customerAddress,
      worksiteAddress: customerAddress,
      shipping: centsToDecimalInput(DEFAULT_SHIPPING_CENTS),
      discount: centsToDecimalInput(0),
      surcharge: centsToDecimalInput(0),
      notes: '',
      terms: normalizeContractTerms(contractTerms),
      status: 'draft',
      operationalCode: 'SR',
    });
    this.itemForm.reset({
      equipmentQuery: '',
      equipmentId: 0,
      quantity: 1,
    });
    this.syncEndDateFromRentalPeriod();
  }

  private populateEditForm(contract: RentalContract) {
    this.editingContract = contract;
    const customer = this.customers.find((item) => item.id === contract.customerId);
    const customerAddress = customer ? customerContractAddress(customer) : '';
    const contractDeliveryAddress = contract.deliveryAddress ?? '';
    this.customerQuery = customer ? this.customerOptionLabel(customer) : contract.customerName;
    this.contractItems = contract.items.map((item) => ({
      ...item,
      billingPeriod: contract.billingPeriod,
      assetValueCents: this.itemAssetValue(item),
    }));
    this.worksiteAddressTouched = Boolean(
      contract.worksiteAddress && contract.worksiteAddress !== (contract.deliveryAddress ?? '')
    );
    this.deliveryAddressTouched = Boolean(
      contractDeliveryAddress && contractDeliveryAddress !== customerAddress
    );
    this.lastCustomerAddressAutofill = this.deliveryAddressTouched ? '' : contractDeliveryAddress;
    this.endDateTouched =
      Boolean(contract.endDate) &&
      contract.endDate !==
        calculateRentalEndDate(
          contract.startDate,
          contract.billingPeriod,
          normalizeRentalPeriodCount(contract.rentalPeriodCount)
        );
    this.form.reset({
      customerId: contract.customerId,
      sellerId: contract.sellerId ?? 0,
      billingPeriod: contract.billingPeriod,
      rentalPeriodCount: normalizeRentalPeriodCount(contract.rentalPeriodCount),
      startDate: contract.startDate,
      endDate: contract.endDate ?? '',
      dueDate: contract.dueDate ?? contract.startDate,
      paymentDate: contract.paymentDate ?? '',
      paymentMethod: contract.paymentMethod ?? 'not_defined',
      financialStatus: contract.financialStatus ?? 'pending',
      deliveryAddress: contract.deliveryAddress ?? '',
      worksiteAddress: contract.worksiteAddress ?? contract.deliveryAddress ?? '',
      shipping: centsToDecimalInput(contract.shippingCents ?? DEFAULT_SHIPPING_CENTS),
      discount: centsToDecimalInput(contract.discountCents ?? 0),
      surcharge: centsToDecimalInput(contract.surchargeCents ?? 0),
      notes: contract.notes ?? '',
      terms: contract.terms || DEFAULT_CONTRACT_TERMS,
      status: contract.status,
      operationalCode: contract.operationalCode ?? 'SR',
    });
    this.itemForm.reset({
      equipmentQuery: '',
      equipmentId: 0,
      quantity: 1,
    });
  }

  protected readonly priceInput = priceInput;

  /** Preço da tabela do equipamento para o período atual. */
  protected tablePrice(item: RentalContractItem): number | null {
    const equipment = this.equipments.find((candidate) => candidate.id === item.equipmentId);
    return equipment?.precos?.[PRICE_FIELD_BY_PERIOD[this.form.controls.billingPeriod.value]] ?? null;
  }

  /** Muda o preço só neste contrato; o cadastro do equipamento não é alterado. */
  protected setItemPrice(index: number, text: string) {
    const cents = parsePriceCents(text);
    if (cents === null) {
      this.contractItems = [...this.contractItems];
      return;
    }
    this.contractItems = this.contractItems.map((item, i) => (i === index ? { ...item, unitPriceCents: cents } : item));
    this.recalculateItemTotals();
  }

  protected resetItemPrice(index: number) {
    const price = this.tablePrice(this.contractItems[index]!);
    if (price !== null) this.setItemPrice(index, priceInput(price));
  }

  private recalculateItemTotals() {
    const count = this.currentRentalPeriodCount();
    this.contractItems = this.contractItems.map((item) => ({ ...item, totalPriceCents: item.unitPriceCents * item.quantity * count }));
  }

  private repriceContractItemsForBillingPeriod(billingPeriod: RentalBillingPeriod) {
    const rentalPeriodCount = this.currentRentalPeriodCount();
    this.contractItems = this.contractItems.map((item) => {
      const equipment = this.equipments.find((candidate) => candidate.id === item.equipmentId);
      const unitPriceCents = equipment?.precos?.[PRICE_FIELD_BY_PERIOD[billingPeriod]] ?? item.unitPriceCents;

      return {
        ...item,
        billingPeriod,
        unitPriceCents,
        totalPriceCents: item.quantity * unitPriceCents * rentalPeriodCount,
      };
    });
  }

  private itemsForContractBillingPeriod(billingPeriod: RentalBillingPeriod): RentalContractItem[] {
    const rentalPeriodCount = this.currentRentalPeriodCount();
    return this.contractItems.map((item) => ({
      ...item,
      billingPeriod,
      assetValueCents: this.itemAssetValue(item),
      totalPriceCents: item.quantity * item.unitPriceCents * rentalPeriodCount,
    }));
  }

  private currentRentalPeriodCount(): number {
    return normalizeRentalPeriodCount(this.form.controls.rentalPeriodCount.value);
  }

  private selectedCustomer(): Customer | undefined {
    const selectedId = Number(this.form.controls.customerId.value);
    return this.customers.find((customer) => customer.id === selectedId);
  }

  private fillContractAddressesFromCustomer(customer?: Customer) {
    const customerAddress = customer ? customerContractAddress(customer) : '';

    if (!customerAddress) {
      return;
    }

    const deliveryAddress = this.form.controls.deliveryAddress.value.trim();
    const canFillDeliveryAddress =
      !this.deliveryAddressTouched ||
      !deliveryAddress ||
      deliveryAddress === this.lastCustomerAddressAutofill;

    if (!canFillDeliveryAddress) {
      return;
    }

    this.form.controls.deliveryAddress.setValue(customerAddress, { emitEvent: false });
    this.lastCustomerAddressAutofill = customerAddress;
    this.deliveryAddressTouched = false;

    if (!this.worksiteAddressTouched) {
      this.form.controls.worksiteAddress.setValue(customerAddress, { emitEvent: false });
    }
  }

  private customerCode(customer: Customer): string {
    return `#${String(customer.id).padStart(6, '0')}`;
  }

  private preselectedCustomerId(): number | null {
    const value =
      this.route.snapshot.queryParamMap.get('cliente') ??
      this.route.snapshot.queryParamMap.get('clienteId') ??
      this.route.snapshot.queryParamMap.get('customerId');
    const id = Number(value);

    return Number.isFinite(id) && id > 0 ? id : null;
  }

  private itemAssetValue(item: RentalContractItem): number {
    if ((item.assetValueCents ?? 0) > 0) {
      return item.assetValueCents ?? 0;
    }

    const equipment = this.equipments.find((candidate) => candidate.id === item.equipmentId);
    return Math.max(0, Math.trunc(Number(equipment?.assetValueCents) || 0));
  }
}

function isBrowserRuntime(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

function withTimeout<Result>(promise: Promise<Result>, timeoutMs: number): Promise<Result> {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      reject(new Error('CONTRACT_FORM_LOAD_TIMEOUT'));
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
  return new Date().toISOString().slice(0, 10);
}

function calculateRentalEndDate(
  startDate: string,
  billingPeriod: RentalBillingPeriod,
  rentalPeriodCount: number
): string {
  if (!startDate) {
    return '';
  }

  const [year, month, day] = startDate.split('-').map(Number);

  if (!year || !month || !day) {
    return '';
  }

  const date = new Date(year, month - 1, day);
  const periodCount = normalizeRentalPeriodCount(rentalPeriodCount);

  if (billingPeriod === 'monthly') {
    return addMonths(date, periodCount);
  }

  const daysByPeriod: Record<Exclude<RentalBillingPeriod, 'monthly'>, number> = {
    daily: 1,
    weekly: 7,
    fortnightly: 15,
  };
  date.setDate(date.getDate() + daysByPeriod[billingPeriod] * periodCount);

  return dateInputValue(date);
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

function compareCustomersByName(left: Customer, right: Customer): number {
  return left.nome.localeCompare(right.nome, 'pt-BR', {
    numeric: true,
    sensitivity: 'base',
  });
}

function customerContractAddress(customer: Customer): string {
  const cityState = [customer.city, customer.state].filter(Boolean).join(' / ');

  return [customer.address, cityState].filter(Boolean).join(' - ');
}

function equipmentCodeSortValue(equipment: Equipamento): string {
  const categoryCode = equipment.equipamentoCategoria.codigo;
  const equipmentCode = equipment.codigo;

  if (categoryCode && equipmentCode) {
    return `${categoryCode}.${equipmentCode}`;
  }

  return equipment.codigoInterno || equipmentCode || equipment.nome;
}

function addMonths(date: Date, months: number): string {
  const targetYear = date.getFullYear();
  const targetMonth = date.getMonth() + months;
  const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const result = new Date(targetYear, targetMonth, Math.min(date.getDate(), daysInTargetMonth));

  return dateInputValue(result);
}

function dateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}
