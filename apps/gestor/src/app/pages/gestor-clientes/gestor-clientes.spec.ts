import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';

import { AuthService } from '../../services/auth.service';
import { CustomerService } from '../../services/customer.service';
import { StaffAccessService } from '../../services/staff-access.service';
import { GestorClientesPage } from './gestor-clientes';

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
});
