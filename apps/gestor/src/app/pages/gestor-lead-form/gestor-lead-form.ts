import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { findPersonMatches, type PersonMatch } from '../../utils/person-match';
import { CustomerService, type PersonLink } from '../../services/customer.service';
import type { Customer } from '../../interfaces/customer';
import { LucideArrowLeft as ArrowLeft, LucideLogOut as LogOut, LucideSave as Save, LucideDynamicIcon } from "@lucide/angular";

import type { EquipamentoCategoria } from '../../../../../../packages/catalogo/equipamento-categoria';
import {
  LEAD_ORIGIN_OPTIONS, LEAD_STAGE_OPTIONS, LEAD_LOSS_REASONS, isClosedLead,
  type Lead,
  type LeadOrigin,
} from '../../interfaces/lead';
import { ButtonModule } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { MultiSelect } from 'primeng/multiselect';
import { AuthService } from '../../services/auth.service';
import { Textarea } from 'primeng/textarea';
import { RadioButton } from 'primeng/radiobutton';
import { CatalogService } from '../../services/catalog.service';
import { LeadEditorInput, LeadService } from '../../services/lead.service';

import { StaffUserService } from '../../services/staff-user.service';

const LEAD_FORM_LOAD_TIMEOUT_MS = 6500;

/** Data padrão do primeiro retorno de um lead novo: daqui a 2 dias (AAAA-MM-DD, fuso de Recife). */
export function defaultFollowUp(today = new Date()): string {
  const d = new Date(today.toLocaleString('en-US', { timeZone: 'America/Recife' }));
  d.setDate(d.getDate() + 2);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

@Component({
  selector: 'app-gestor-lead-form',
  standalone: true,
  imports: [
    CommonModule, ButtonModule, InputText, Select, MultiSelect, Textarea, RadioButton,
    ReactiveFormsModule, FormsModule,
    RouterLink,
    LucideDynamicIcon,
  ],
  templateUrl: './gestor-lead-form.html',
  styleUrl: './gestor-lead-form.css',
})
export class GestorLeadFormPage implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly registry = inject(CustomerService);
  protected people: (Customer & {label:string; search:string})[] = [];
  /** Cadastros parecidos com o que está sendo digitado, para evitar duplicatas. */
  protected matches: PersonMatch[] = [];
  protected readonly matchReason = { documento: 'mesmo CPF/CNPJ', telefone: 'mesmo telefone', nome: 'mesmo nome' } as const;
  protected person?: Customer;
  protected readonly personTypeOptions = [
    { value: 'PF', label: 'Pessoa física' }, { value: 'PJ', label: 'Pessoa jurídica' }
  ] as const;
  /** Pessoas físicas vinculadas à empresa escolhida (person_links). */
  protected linkedPeople: PersonLink[] = [];
  /** "c:ID" = contato da empresa, "p:ID" = pessoa vinculada, "" = outro (digitado). */
  protected contactKey = '';
  protected contactOptions() {
    return [
      ...this.linkedPeople.map(l => ({ key: 'p:' + l.id, label: l.role ? `${l.nome} · ${l.role}` : l.nome })),
      ...(this.person?.contacts ?? []).map(c => ({ key: 'c:' + c.id, label: c.name })),
      { key: '', label: 'Outro contato' },
    ];
  }

  protected setContact(key: string) {
    this.contactKey = key ?? '';
    const [kind, raw] = this.contactKey.split(':');
    const id = Number(raw);
    if (kind === 'c') this.form.patchValue({ contactId: id, contactName: '' });
    else if (kind === 'p') this.form.patchValue({ contactId: null, contactName: this.linkedPeople.find(l => l.id === id)?.nome ?? '' });
    else this.form.patchValue({ contactId: null, contactName: '' });
  }

  /** Escolhe a opção de "Falou com" que corresponde ao que o atendimento já guarda. */
  private syncContactKey() {
    const { contactId, contactName } = this.form.getRawValue();
    const linked = this.linkedPeople.find(l => l.nome === contactName);
    this.contactKey = contactId ? 'c:' + contactId : linked ? 'p:' + linked.id : '';
  }

  private async loadLinks(id: number) {
    this.linkedPeople = [];
    if (!id) return;
    try {
      this.linkedPeople = (await this.registry.personLinks(id)).filter(l => l.personType !== 'PJ');
    } catch { /* sem vínculos: segue só com os contatos */ }
    if (this.person?.id === id) { this.syncContactKey(); this.changeDetector.detectChanges(); }
  }

  /** Volta para "nova pessoa", limpando os dados da pessoa escolhida. */
  protected clearPerson() {
    this.choosePerson(0);
  }

  protected useMatch(id: number) {
    this.choosePerson(id);
    this.matches = [];
  }
  protected choosePerson(id: number) {
    const p = this.people.find(row => row.id === id);
    this.person = p;
    this.form.patchValue({customerId:id || null,contactId:null,contactName:'',
      nome:p?.nome ?? '', document:p?.document ?? '', personType:p?.personType ?? null,
      email:p?.email ?? '',phone:p?.phone ?? '',whatsapp:p?.whatsapp ?? '',
      address:p?.address ?? '',city:p?.city ?? '',state:p?.state || 'PE',zipCode:p?.zipCode ?? ''});
    this.contactKey = '';
    void this.loadLinks(id);
  }

  protected readonly ArrowLeft = ArrowLeft;
  protected readonly LogOut = LogOut;
  protected readonly Save = Save;
  protected readonly originOptions = LEAD_ORIGIN_OPTIONS;
  protected readonly stateOptions = [
    'AC',
    'AL',
    'AP',
    'AM',
    'BA',
    'CE',
    'DF',
    'ES',
    'GO',
    'MA',
    'MT',
    'MS',
    'MG',
    'PA',
    'PB',
    'PR',
    'PE',
    'PI',
    'RJ',
    'RN',
    'RS',
    'RO',
    'RR',
    'SC',
    'SP',
    'SE',
    'TO',
  ];

  private readonly auth = inject(AuthService);
  protected readonly isClosed = isClosedLead;
  protected readonly lossReasons = LEAD_LOSS_REASONS;
  private readonly staff = inject(StaffUserService);
  protected readonly stages = LEAD_STAGE_OPTIONS;
  protected equipmentOptions: Awaited<ReturnType<CatalogService['listEquipments']>> = [];
  protected owners: Awaited<ReturnType<StaffUserService['listUsers']>> = [];
  protected interestCategories: EquipamentoCategoria[] = [];
  protected loading = true;
  protected loadFailed = false;
  protected saving = false;
  protected editingLead: Lead | null = null;
  protected errorMessage = '';
  protected successMessage = '';

  protected readonly form = this.formBuilder.nonNullable.group({
    customerId: this.formBuilder.control<number | null>(null),
    contactId: this.formBuilder.control<number | null>(null),
    personType: this.formBuilder.control<'PF' | 'PJ' | null>(null),
    nome: ['', Validators.required],
    contactName: [''],
    document: [''],
    email: ['', Validators.email],
    phone: [''],
    whatsapp: [''],
    zipCode: [''],
    address: [''],
    city: [''],
    state: ['PE'],
    origin: ['whatsapp' as LeadOrigin, Validators.required],
    stage: ['Novo', Validators.required],
    attendedOn: [new Date().toLocaleDateString('sv-SE')],
    closedOn: [''], followUpOn: [''], lossReason: [''], ownerId: [0], equipmentIds: [[] as number[]],
    interestCategoryIds: [[] as number[]],
    notes: [''],
  });

  private readonly watchMatches = this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(value => {
    this.matches = value.customerId || this.editingLead
      ? []
      : findPersonMatches(this.people, value);
  });

  constructor(

    private readonly catalogService: CatalogService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly leadService: LeadService,
    private readonly route: ActivatedRoute,
    private readonly router: Router
  ) {}

  async ngOnInit() {
    if (isBrowserRuntime()) {
      await this.loadPageData();
    }
  }

  protected get pageTitle(): string {
    return this.editingLead ? `Editar atendimento · ${this.editingLead.nome}` : 'Novo atendimento';
  }

  protected async saveLead() {
    if (this.form.invalid || this.saving) {
      this.form.markAllAsTouched();
      if (this.form.invalid) {
        const c = this.form.controls;
        this.errorMessage = c.followUpOn.invalid ? 'Agende a data do próximo retorno.'
          : c.nome.invalid ? 'Informe o nome do lead.' : 'Confira o formato do e-mail.';
      }
      return;
    }

    this.saving = true;
    this.errorMessage = '';
    this.successMessage = '';

    try {
      const value = this.form.getRawValue();
      if (!this.editingLead && !this.person && !value.phone?.trim() && !value.whatsapp?.trim() && !value.email?.trim()) {
        this.errorMessage = 'Informe um contato do lead: WhatsApp, telefone ou e-mail.';
        return;
      }
      if (!isClosedLead(value.stage) && !value.followUpOn) {
        this.errorMessage = 'Agende a data do próximo retorno.';
        return;
      }
      if (value.stage === 'Perdido' && !value.lossReason && this.editingLead?.stage !== 'Perdido') {
        this.errorMessage = 'Selecione o motivo da perda.';
        return;
      }
      if (isClosedLead(value.stage) && value.closedOn && value.attendedOn && value.closedOn < value.attendedOn) {
        this.errorMessage = 'O fechamento não pode ser anterior ao atendimento.';
        return;
      }
      const payload: LeadEditorInput = {
        stage: value.stage, expectedStage: this.editingLead?.stage, attendedOn: value.attendedOn,
        closedOn: isClosedLead(value.stage) ? value.closedOn : '', followUpOn: value.followUpOn,
        lossReason: value.lossReason, ownerId: value.ownerId || 0, equipmentIds: value.equipmentIds || [],
        id: this.editingLead?.id,
        nome: value.nome, contactName: value.contactName,
        personType: value.personType,
        document: value.document,
        email: value.email,
        phone: value.phone,
        whatsapp: value.whatsapp,
        zipCode: value.zipCode,
        address: value.address,
        city: value.city,
        state: value.state,
        origin: value.origin,
        interestCategoryIds: value.interestCategoryIds ?? [],
        notes: value.notes,
        customerId: value.customerId ?? undefined,
        contactId: value.contactId,
        status: this.editingLead?.status ?? 'active',
      };

      await this.leadService.saveLead(payload);
      this.successMessage = 'Atendimento salvo com sucesso.';
      void this.router.navigateByUrl('/atendimentos');
    } catch (error) {
      this.errorMessage =
        error instanceof Error && error.message ? error.message : 'Não foi possível salvar o atendimento.';
    } finally {
      this.saving = false;
      this.changeDetector.detectChanges();
    }
  }

  protected get filteredEquipment() {
    const groups = this.form.controls.interestCategoryIds.value ?? [];
    return this.equipmentOptions.filter(item => !groups.length || groups.includes(item.equipamentoCategoria.id));
  }

  protected changeGroup() {
    const available = new Set(this.filteredEquipment.map(item => item.id));
    this.form.controls.equipmentIds.setValue((this.form.controls.equipmentIds.value || []).filter(id => available.has(id)));
  }

  private async loadPageData() {
    this.loading = true;
    this.loadFailed = false;
    this.errorMessage = '';

    try {
      const editingId = this.editingLeadId();
      const [categories, leads, equipments, users, people] = await withTimeout(
        Promise.all([
          this.catalogService.listCategories({ includeArchived: true }),
          editingId ? this.leadService.listLeads(true) : Promise.resolve([]),
          this.catalogService.listEquipments({includeArchived: true}), this.staff.listUsers(true),
          this.registry.listPeople(),
        ]),
        LEAD_FORM_LOAD_TIMEOUT_MS
      );

      const current = leads.find(row => row.id === editingId);
      this.people = people.filter(p=>p.status !== 'archived' || p.id === current?.customerId)
        .map(p=>({...p,label:[p.nome,p.document || p.whatsapp || p.phone,p.isCustomer?'Cliente':'Prospect', '#' + p.id].filter(Boolean).join(' · '),
          // Busca também pelos dígitos do documento e dos telefones.
          search:[p.nome,p.document,p.phone,p.whatsapp,p.id,[p.document,p.phone,p.whatsapp].map(v=>(v??'').replace(/\D/g,'')).join(' ')].filter(Boolean).join(' ')}));
      this.person = this.people.find(p=>p.id===current?.customerId);
      this.interestCategories = categories.filter(c => c.status !== 'archived' || c.id === current?.interestCategoryId || !!current?.interestCategoryIds?.includes(c.id));
      this.equipmentOptions = equipments.filter(item => item.status !== 'archived' || item.id === current?.equipmentId || current?.equipmentIds?.includes(item.id));
      this.owners = users.filter(user => user.status !== 'archived' || user.id === current?.ownerId);

      if (editingId) {
        const lead = leads.find((item) => item.id === editingId) ?? null;

        if (!lead) {
          this.loadFailed = true;
          this.errorMessage = 'Atendimento não encontrado.';
          return;
        }

        this.populateEditForm(lead);
        this.syncContactKey();
        if (lead.customerId) void this.loadLinks(lead.customerId);
      } else {
        this.populateCreateForm();
        const customerId = Number(this.route.snapshot.queryParamMap.get('cliente'));
        if (customerId) this.choosePerson(customerId);
        const session = await this.auth.getSession();
        const email = session?.user.email?.toLowerCase();
        const user = this.owners.find(owner => owner.authUserId === session?.user.id && owner.authUserId)
          ?? this.owners.find(owner => email && owner.email?.toLowerCase() === email);
        this.form.controls.ownerId.setValue(user?.id ?? 0);
      }
    } catch (error) {
      console.error('lead form load failed', error);
      this.loadFailed = true;
      this.errorMessage = 'Não foi possível carregar o atendimento.';
    } finally {
      this.loading = false;
      this.changeDetector.detectChanges();
    }
  }

  private editingLeadId(): number | null {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    return Number.isFinite(id) && id > 0 ? id : null;
  }

  private populateCreateForm() {
    this.editingLead = null;
    this.form.reset({
      nome: '',
      document: '',
      email: '',
      phone: '',
      whatsapp: '',
      zipCode: '',
      address: '',
      city: '',
      state: 'PE',
      origin: 'whatsapp',
      interestCategoryIds: [],
      notes: '',
      // Sondagem também tem retorno: já vem agendada para daqui a 2 dias.
      followUpOn: defaultFollowUp(),
    });
  }

  private populateEditForm(lead: Lead) {
    this.editingLead = lead;
    this.form.reset({
      stage: lead.stage || 'Novo', attendedOn: lead.attendedOn || '', closedOn: lead.closedOn || '',
      ownerId: lead.ownerId || 0, equipmentIds: lead.equipmentIds?.length ? lead.equipmentIds : lead.equipmentId ? [lead.equipmentId] : [],
      followUpOn: lead.followUpOn || '', lossReason: lead.lossReason || '',
      nome: lead.nome, contactName: lead.contactName || '',
      customerId:lead.customerId ?? null,contactId:lead.contactId ?? null,
      personType: lead.personType ?? null,
      document: lead.document ?? '',
      email: lead.email ?? '',
      phone: lead.phone ?? '',
      whatsapp: lead.whatsapp ?? '',
      zipCode: lead.zipCode ?? '',
      address: lead.address ?? '',
      city: lead.city ?? '',
      state: lead.state || 'PE',
      origin: lead.origin,
      interestCategoryIds: lead.interestCategoryIds?.length ? lead.interestCategoryIds : lead.interestCategoryId ? [lead.interestCategoryId] : [],
      notes: lead.notes ?? '',
    });
  }
}

function isBrowserRuntime(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

function withTimeout<Result>(promise: Promise<Result>, timeoutMs: number): Promise<Result> {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      reject(new Error('LEAD_FORM_LOAD_TIMEOUT'));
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
