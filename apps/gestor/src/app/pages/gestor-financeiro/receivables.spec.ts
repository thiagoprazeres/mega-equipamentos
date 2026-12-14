import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { GestorApiService } from '../../services/gestor-api.service';
import { ReceivablesPage } from './receivables';

describe('Contas a receber', () => {
  it('requires an explicit decision and sends only the link and review, once', async () => {
    const row = { sheet: 'test', source: 'ATRASADOS', sourceRow: 8, kind: 'review',
      amountCents: 12000, customer: 'Teste', dueDate: '2026-01-01', contract: '2.010',
      suggestion: { customerId: 4, contractId: 10, customer: 'Teste', number: '2.010',
        total: 14000, due: '2026-01-01', evidence: 'Valor divergente' } };
    const option = {id: 10, number: '2.010', customerId: 4, customer: 'Teste', document: '', startDate: '2025-12-01'};
    const request = jasmine.createSpy('request').and.returnValues(
      Promise.resolve([row]), Promise.resolve([option]), Promise.resolve({ok: true}), Promise.resolve([])
    );
    TestBed.configureTestingModule({
      imports: [ReceivablesPage],
      providers: [provideRouter([]), providePrimeNG(), { provide: GestorApiService, useValue: { request } }],
    });
    const fixture = TestBed.createComponent(ReceivablesPage);
    const view: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    view.querySelectorAll<HTMLButtonElement>('.switch button')[1].click();
    fixture.detectChanges();
    view.querySelector<HTMLButtonElement>('tbody button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    const page = fixture.componentInstance;
    expect(page['customerId']()).toBe(4);
    expect(page['contract']()?.id).toBe(10);
    expect(page['outcome']()).toBeNull();
    expect(view.textContent).toContain('Valor divergente');
    const other = { ...row, kind: 'review' as const, source: 'ATRASADOS' as const,
      related: null, customerId: null, reason: '', details: '',
      suggestion: {...row.suggestion, customerId: 5} };
    await page['review'](other);
    expect(page['customerId']()).toBe(5);
    expect(page['contract']()).toBeNull();
    await page['review']({...other, suggestion: row.suggestion});
    expect(page['contract']()?.id).toBe(10);
    await page['confirm']();
    expect(request.calls.count()).toBe(2);
    page['outcome'].set('paid');
    await Promise.all([page['confirm'](), page['confirm']()]);
    expect(request.calls.allArgs().map(args => args[0])).toEqual([
      '/receivables', '/receivables/options', '/receivables/resolve', '/receivables',
    ]);
    expect(request.calls.argsFor(2)[1]).toEqual({method: 'POST', body: {
      sheet: 'test', source: 'ATRASADOS', sourceRow: 8, customerId: 4, contractId: 10, outcome: 'paid', note: '',
    }});
  });

  it('keeps disputed and settled amounts out of the balance and requests data only once', async () => {
    const request = jasmine.createSpy('request').and.resolveTo([
      { kind: 'open', customer: 'Alfa', amountCents: 49200, dueDate: '2026-06-16' },
      { kind: 'review', customer: 'Beta', amountCents: 50000, reason: 'Nome divergente' },
      { kind: 'paid', customer: 'Gama', amountCents: 8000, reason: 'Pago' },
    ]);
    TestBed.configureTestingModule({
      imports: [ReceivablesPage],
      providers: [provideRouter([]), providePrimeNG(), { provide: GestorApiService, useValue: { request } }],
    });
    const fixture = TestBed.createComponent(ReceivablesPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const view: HTMLElement = fixture.nativeElement;
    const tabs = view.querySelectorAll<HTMLButtonElement>('.switch button');
    for (const [i, customer] of ['Alfa', 'Beta', 'Gama'].entries()) {
      tabs[i].click();
      fixture.detectChanges();
      expect(view.querySelector('.balance')?.textContent).toMatch(/492[,.]00/);
      expect(view.querySelectorAll('tbody tr').length).toBe(1);
      expect(view.querySelector('tbody')?.textContent).toContain(customer);
    }
    expect(request).toHaveBeenCalledOnceWith('/receivables');
  });
});
