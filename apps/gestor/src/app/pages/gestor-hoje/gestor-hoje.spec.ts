import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';

import { GestorApiService } from '../../services/gestor-api.service';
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
