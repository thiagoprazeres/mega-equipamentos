import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { GestorLeadFormPage, defaultFollowUp } from './gestor-lead-form';
import { AuthService } from '../../services/auth.service';
import { CatalogService } from '../../services/catalog.service';
import { CustomerService } from '../../services/customer.service';
import { LeadService } from '../../services/lead.service';
import { StaffUserService } from '../../services/staff-user.service';
import type { Customer } from '../../interfaces/customer';

const company = { id: 7, nome: 'Construtora Alfa', personType: 'PJ', isCustomer: true, status: 'active',
  contacts: [{ id: 3, name: 'Recepção' }] } as unknown as Customer;

describe('GestorLeadFormPage', () => {
  let fixture: ComponentFixture<GestorLeadFormPage>;
  let page: GestorLeadFormPage;
  let leads: jasmine.SpyObj<LeadService>;

  beforeEach(async () => {
    leads = jasmine.createSpyObj<LeadService>('LeadService', ['listLeads', 'saveLead']);
    leads.listLeads.and.resolveTo([]);
    leads.saveLead.and.resolveTo({} as never);
    TestBed.configureTestingModule({
      imports: [GestorLeadFormPage],
      providers: [
        provideRouter([]), providePrimeNG(),
        { provide: LeadService, useValue: leads },
        { provide: CatalogService, useValue: {
          listCategories: async () => [{ id: 1, nome: 'Andaimes', status: 'active' }, { id: 2, nome: 'Escoras', status: 'active' }],
          listEquipments: async () => [
            { id: 10, nome: 'Andaime 1 m', status: 'active', equipamentoCategoria: { id: 1 } },
            { id: 20, nome: 'Escora 3 m', status: 'active', equipamentoCategoria: { id: 2 } },
          ] } },
        { provide: CustomerService, useValue: {
          listPeople: async () => [company],
          personLinks: async () => [{ id: 9, nome: 'Ana Engenheira', personType: 'PF', isCustomer: false, phone: null, role: 'Engenheira' }],
        } },
        { provide: StaffUserService, useValue: { listUsers: async () => [] } },
        { provide: AuthService, useValue: { getSession: async () => null } },
      ],
    });
    fixture = TestBed.createComponent(GestorLeadFormPage);
    page = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('carrega a página sem erro', () => {
    expect(page['errorMessage']).toBe('');
    expect(page['people'].length).toBe(1);
  });

  it('oferece em "Falou com" as pessoas vinculadas à empresa e os contatos', async () => {
    page['choosePerson'](7);
    await new Promise(resolve => setTimeout(resolve));
    expect(page['contactOptions']().map(o => o.label)).toEqual(['Ana Engenheira · Engenheira', 'Recepção', 'Outro contato']);
    page['setContact']('p:9');
    expect(page['form'].getRawValue()).toEqual(jasmine.objectContaining({ contactId: null, contactName: 'Ana Engenheira' }));
    page['setContact']('c:3');
    expect(page['form'].getRawValue()).toEqual(jasmine.objectContaining({ contactId: 3, contactName: '' }));
  });

  it('mostra só os equipamentos dos grupos escolhidos', () => {
    page['form'].controls.interestCategoryIds.setValue([2]);
    expect(page['filteredEquipment'].map(e => e.id)).toEqual([20]);
    page['form'].controls.interestCategoryIds.setValue([1, 2]);
    expect(page['filteredEquipment'].map(e => e.id)).toEqual([10, 20]);
  });

  it('não salva atendimento em aberto sem próximo retorno', async () => {
    page['choosePerson'](7);
    page['form'].patchValue({ interestCategoryIds: [1], stage: 'Novo', followUpOn: '' });
    await page['saveLead']();
    expect(leads.saveLead).not.toHaveBeenCalled();
    expect(page['errorMessage']).toBe('Agende a data do próximo retorno.');
    page['form'].patchValue({ followUpOn: '2026-12-20' });
    await page['saveLead']();
    expect(leads.saveLead).toHaveBeenCalledWith(jasmine.objectContaining({ interestCategoryIds: [1], customerId: 7 }));
  });

  it('aceita sondagem só com nome e um contato', async () => {
    page['form'].patchValue({ nome: 'Maria', whatsapp: '', phone: '', email: '' });
    await page['saveLead']();
    expect(leads.saveLead).not.toHaveBeenCalled();
    expect(page['errorMessage']).toContain('contato');
    page['form'].patchValue({ whatsapp: '81 99999-0000' });
    await page['saveLead']();
    expect(leads.saveLead).toHaveBeenCalledWith(jasmine.objectContaining({ nome: 'Maria', equipmentIds: [], interestCategoryIds: [] }));
  });

  it('lead novo já vem com retorno em 2 dias', () => {
    expect(page['form'].controls.followUpOn.value).toBe(defaultFollowUp());
    expect(defaultFollowUp(new Date('2026-12-30T15:00:00Z'))).toBe('2027-01-01');
  });
});
