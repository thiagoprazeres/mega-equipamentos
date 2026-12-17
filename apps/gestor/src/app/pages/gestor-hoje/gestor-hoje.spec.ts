import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';

import { GestorApiService } from '../../services/gestor-api.service';
import { StaffAccessService } from '../../services/staff-access.service';
import { GestorHojePage, addDays, realDeliveries, type DayContract, type OperationsDay } from './gestor-hoje';

const base: DayContract = {
  id: 1, number: '2.640', customerId: 10, customer: 'Obra Nova', status: 'active',
  startDate: '2026-12-17', endDate: '2027-01-16', deliveredAt: null, returnedAt: null,
  totalCents: 0, phone: null, address: '', items: '1× Betoneira',
};
const renewal: DayContract = {
  ...base, id: 970, number: '2.641', customerId: 637, customer: 'Elisson Marinho',
  items: '12× Painel de Andaime', renewedFrom: '2.552',
};

describe('tela Hoje', () => {
  it('navega entre dias sem erro de fuso', () => {
    expect(addDays('2026-12-14', 1)).toBe('2026-12-15');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('não conta renovação como entrega', () => {
    expect(realDeliveries([base, renewal]).map((c) => c.id)).toEqual([1]);
  });

  it('mostra a renovação sem o botão Entregue', async () => {
    const day: OperationsDay = {
      date: '2026-12-17', today: '2026-12-17', deliveries: [base, renewal], pickups: [],
      receivables: [], lateReturns: 0, overdueCount: 0, overdueCents: 0, followUps: 0,
    };
    TestBed.configureTestingModule({
      imports: [GestorHojePage],
      providers: [
        provideRouter([]),
        providePrimeNG({ theme: 'none' }),
        { provide: GestorApiService, useValue: { request: async () => day } },
      ],
    });
    const fixture = TestBed.createComponent(GestorHojePage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    const items = [...page.querySelectorAll('section[aria-labelledby="deliveries-title"] .list > li')];
    expect(items.length).toBe(2);
    const [normal, renewed] = items.map((li) => li.textContent ?? '');
    expect(normal).toContain('Entregue');
    expect(renewed).toContain('Renovação do contrato 2.552');
    expect(renewed).not.toContain('Entregue');
    expect(page.querySelector('#deliveries-title .count')?.textContent?.trim()).toBe('1');
  });
});

describe('baixa de parcela na Logística', () => {
  it('abre o diálogo e envia a baixa da parcela do dia', async () => {
    const calls: { path: string; body?: unknown }[] = [];
    const day: OperationsDay = {
      date: '2026-12-17', today: '2026-12-17', deliveries: [], pickups: [], lateReturns: 0, overdueCount: 0,
      overdueCents: 0, followUps: 0,
      receivables: [{ id: 7, contract: '2.640', contractId: 1, customerId: 10, customer: 'Obra Nova', dueDate: '2026-12-17', cents: 45000, paid: false }],
    };
    TestBed.configureTestingModule({
      imports: [GestorHojePage],
      providers: [
        provideRouter([]),
        providePrimeNG({ theme: 'none' }),
        { provide: StaffAccessService, useValue: { can: () => true } },
        { provide: GestorApiService, useValue: { request: async (path: string, init?: { body?: unknown }) => {
          calls.push({ path, body: init?.body });
          return path.startsWith('/today') ? day : { paid: true };
        } } },
      ],
    });
    const fixture = TestBed.createComponent(GestorHojePage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    const row = page.querySelector('section[aria-labelledby="receivables-title"] .list > li') as HTMLElement;
    const button = [...row.querySelectorAll('button')].find((b) => b.textContent?.includes('Dar baixa')) as HTMLButtonElement;
    button.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const confirm = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Confirmar baixa')) as HTMLButtonElement;
    expect(confirm).toBeTruthy();
    confirm.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const settle = calls.find((c) => c.path === '/receivables/7/settle');
    expect(settle?.body).toEqual({ paidOn: '2026-12-17', cents: 45000, method: 'pix', note: '' });
    expect(row.textContent).toContain('Pago · PIX');
  });
});
