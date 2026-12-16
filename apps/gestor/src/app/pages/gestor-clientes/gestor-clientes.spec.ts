import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';

import { AuthService } from '../../services/auth.service';
import { CustomerService } from '../../services/customer.service';
import { StaffAccessService } from '../../services/staff-access.service';
import type { Customer } from '../../interfaces/customer';
import { GestorClientesPage } from './gestor-clientes';

const prospect = {
  id: 42, nome: 'Maria Souza', personType: 'PF', isCustomer: false, status: 'active',
  document: '', email: '', phone: '', whatsapp: '(81) 99876-5432',
} as unknown as Customer;

describe('tela Clientes', () => {
  let saveCustomer: jasmine.Spy;

  beforeEach(async () => {
    saveCustomer = jasmine.createSpy('saveCustomer').and.resolveTo({});
    await TestBed.configureTestingModule({
      imports: [GestorClientesPage],
      providers: [
        provideRouter([]),
        providePrimeNG({ theme: 'none' }),
        { provide: AuthService, useValue: { signOut: async () => undefined } },
        { provide: StaffAccessService, useValue: { can: () => true } },
        {
          provide: CustomerService,
          useValue: {
            listCustomers: async () => [],
            listPeople: async () => [prospect],
            saveCustomer,
            archiveCustomer: async () => undefined,
            restoreCustomer: async () => undefined,
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => document.querySelectorAll('.p-dialog-mask, .p-dialog').forEach((el) => el.remove()));

  async function openCreateDialog() {
    const fixture = TestBed.createComponent(GestorClientesPage);
    fixture.detectChanges();
    await fixture.whenStable();
    (fixture.componentInstance as unknown as { openCreateModal(): void }).openCreateModal();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function saveButton(): HTMLButtonElement {
    const button = [...document.querySelectorAll<HTMLButtonElement>('button')].find(
      (candidate) => candidate.textContent?.trim() === 'Salvar'
    );
    if (!button) throw new Error('Botão Salvar não encontrado no diálogo.');
    return button;
  }

  it('cria o cliente ao clicar em Salvar no rodapé do diálogo', async () => {
    const fixture = await openCreateDialog();
    const nome = document.querySelector<HTMLInputElement>('input[formcontrolname="nome"]');
    if (!nome) throw new Error('Campo nome não encontrado.');
    nome.value = 'Construtora Teste';
    nome.dispatchEvent(new Event('input'));

    saveButton().click();
    await fixture.whenStable();

    expect(saveCustomer).toHaveBeenCalledTimes(1);
    expect(saveCustomer.calls.mostRecent().args[0].nome).toBe('Construtora Teste');
  });

  it('avisa quando falta o nome em vez de não fazer nada', async () => {
    const fixture = await openCreateDialog();

    saveButton().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(saveCustomer).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Informe o nome ou a razão social do cliente.');
  });

  it('sugere o cadastro existente e edita em vez de duplicar', async () => {
    const fixture = await openCreateDialog();
    const whatsapp = document.querySelector<HTMLInputElement>('input[formcontrolname="whatsapp"]');
    const nome = document.querySelector<HTMLInputElement>('input[formcontrolname="nome"]');
    if (!whatsapp || !nome) throw new Error('Campos não encontrados.');
    nome.value = 'Maria';
    nome.dispatchEvent(new Event('input'));
    whatsapp.value = '81998765432';
    whatsapp.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(document.body.textContent).toContain('Já existe um cadastro parecido');
    const useButton = [...document.querySelectorAll<HTMLButtonElement>('button')].find(
      (candidate) => candidate.textContent?.trim() === 'Usar este cadastro'
    );
    if (!useButton) throw new Error('Botão "Usar este cadastro" não encontrado.');
    useButton.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(document.body.textContent).toContain('Maria Souza está cadastrado como prospect');
    saveButton().click();
    await fixture.whenStable();
    expect(saveCustomer.calls.mostRecent().args[0].id).toBe(42);
  });
});
