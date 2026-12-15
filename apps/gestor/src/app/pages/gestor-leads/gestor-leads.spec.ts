import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PrimeNG, providePrimeNG } from 'primeng/config';

import { appConfig } from '../../app.config';
import { routes } from '../../app.routes';
import type { Lead } from '../../interfaces/lead';
import { AuthService } from '../../services/auth.service';
import { CatalogService } from '../../services/catalog.service';
import { LeadService } from '../../services/lead.service';
import { StaffAccessService } from '../../services/staff-access.service';
import { GestorLeadsPage } from './gestor-leads';

declare const PRIMEUI_LICENSE: string | undefined;

const leads: Lead[] = [
  { id: 10, nome: 'José Lima', document: '123.456.789-00', origin: 'google', status: 'active', createdAt: '2026-12-01' },
  { id: 20, nome: 'Ana Melo', origin: 'whatsapp', status: 'active', createdAt: '2026-12-02' },
  { id: 30, nome: 'Maria Alves', origin: 'loja', status: 'archived' },
];

describe('piloto autenticado de Atendimentos', () => {
  it('carrega a rota real com tema Mega e verifica a licença quando configurada', async () => {
    TestBed.configureTestingModule({
      providers: [
        ...appConfig.providers,
        provideRouter(routes),
        { provide: AuthService, useValue: { getAdminSession: async () => ({}) } },
        { provide: StaffAccessService, useValue: { load: async () => 'admin', can: () => true } },
        { provide: LeadService, useValue: { listLeads: async () => leads.slice() } },
        { provide: CatalogService, useValue: { listCategories: async () => [] } },
      ],
    });
    const harness = await RouterTestingHarness.create('/atendimentos');
    await harness.fixture.whenStable();
    harness.detectChanges();

    const view = harness.routeNativeElement!;
    expect(view.querySelector('h1')?.textContent?.trim()).toBe('Atendimentos');
    expect(view.querySelector('p-table .lead-name')?.textContent).toBeTruthy();
    expect(getComputedStyle(view.querySelector('a[pButton]')!).getPropertyValue('--p-primary-color').trim())
      .not.toBe('');

    if (typeof PRIMEUI_LICENSE !== 'undefined' && PRIMEUI_LICENSE) {
      const primeNG = TestBed.inject(PrimeNG);
      for (let attempt = 0; attempt < 50 && !primeNG.verified(); attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      expect(primeNG.verified()).withContext('A biblioteca deve aceitar a licença configurada').toBeTrue();
    }
  });
});

describe('GestorLeadsPage', () => {
  let fixture: ComponentFixture<GestorLeadsPage>;
  let view: HTMLElement;
  let service: jasmine.SpyObj<LeadService>;

  beforeEach(async () => {
    service = jasmine.createSpyObj<LeadService>('LeadService', ['listLeads', 'archiveLead', 'restoreLead', 'moveLead']);
    service.listLeads.and.callFake(async () => leads.map((lead) => ({ ...lead })));
    service.archiveLead.and.resolveTo();
    TestBed.configureTestingModule({
      imports: [GestorLeadsPage],
      providers: [
        provideRouter([]),
        providePrimeNG(),
        { provide: LeadService, useValue: service },
        { provide: CatalogService, useValue: { listCategories: async () => [] } },
      ],
    });
    fixture = TestBed.createComponent(GestorLeadsPage);
    view = fixture.nativeElement;
    await settle();
    fixture.componentInstance['setView']('funil');
    await settle();
  });

  async function settle() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('lists only active leads, newest first, and preserves links to create a quote', () => {
    expect(Array.from(view.querySelectorAll('.lead-name'), (item) => item.textContent?.trim())).toEqual([
      'Ana Melo', 'José Lima',
    ]);
    expect(view.querySelector('a[aria-label="Gerar orçamento para Ana Melo"]')?.getAttribute('href'))
      .toBe('/orcamentos/novo?leadId=20');
  });

  it('finds a formatted CPF by its digits', async () => {
    const input = view.querySelector<HTMLInputElement>('#lead-search')!;
    input.value = '12345678900';
    input.dispatchEvent(new Event('input'));
    await settle();
    expect(view.querySelector('.lead-name')?.textContent).toBe('José Lima');
    expect(view.querySelectorAll('.lead-name').length).toBe(1);
  });

  it('filters the funnel and board by open returns, ignoring archived and closed records', async () => {
    service.listLeads.and.resolveTo([
      {...leads[0], stage:'Orçamento enviado', followUpOn:'2000-01-01'},
      {...leads[1], stage:'Fechado', followUpOn:'2000-01-01'},
      {...leads[2], stage:'Orçamento enviado', followUpOn:'2000-01-01'},
    ]);
    await fixture.componentInstance.ngOnInit();
    await settle();
    fixture.componentInstance['setView']('hoje');
    view.querySelector<HTMLElement>('.view-toggle button:last-child')!.click();
    await settle();
    expect(view.querySelectorAll('.opportunity').length).toBe(1);
    expect(view.querySelector('.opportunity .lead-name')?.textContent).toBe('José Lima');
    view.querySelector<HTMLElement>('[data-stage="Fechado"]')!.click();
    await settle();
    expect(view.querySelectorAll('.lane').length).toBe(1);
    expect(view.querySelector('.opportunity')).toBeNull();
  });

  it('requires a reason to lose a negotiation and reflects a successful transition in the funnel', async () => {
    service.moveLead.and.resolveTo({...leads[1], stage:'Perdido', lossReason:'Preço'});
    view.querySelector<HTMLElement>('[aria-label="Movimentar Ana Melo"]')!.click();
    await settle();
    const page = fixture.componentInstance;
    page['draftStage'] = 'Perdido';
    await page['saveMove']();
    await settle();
    expect(service.moveLead).not.toHaveBeenCalled();
    page['draftReason'] = 'Preço';
    await page['saveMove']();
    await settle();
    expect(service.moveLead).toHaveBeenCalledWith(20, jasmine.objectContaining({expectedStage:'Novo', stage:'Perdido', lossReason:'Preço'}));
    expect(view.querySelector('[data-stage="Perdido"] strong')?.textContent).toBe('1');
  });

  it('keeps long values in one row and scrolls the grid on narrow screens', async () => {
    const name = 'Empresa de locação de equipamentos '.repeat(8).trim();
    const email = 'atendimento.comercial.'.repeat(7) + 'teste@example.com';
    service.listLeads.and.resolveTo([{ ...leads[0], nome: name, email }, leads[1]]);
    await fixture.componentInstance.ngOnInit();
    await settle();
    const page = view.querySelector<HTMLElement>('section')!;
    for (const width of [1440, 375]) {
      page.style.width = width + 'px';
      const rows = view.querySelectorAll<HTMLTableRowElement>('tbody tr');
      const link = view.querySelector<HTMLAnchorElement>('.lead-name[title="' + name + '"]')!;
      expect(link.scrollWidth).toBeGreaterThan(link.clientWidth);
      expect(getComputedStyle(link).whiteSpace).toBe('nowrap');
      expect(rows[0].offsetHeight).toBe(rows[1].offsetHeight);
      expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
      if (width === 375) {
        const scroller = page.querySelector<HTMLElement>('.p-datatable-table-container')!;
        scroller.scrollLeft = scroller.scrollWidth;
        expect(scroller.scrollLeft).toBeGreaterThan(0);
      }
    }
  });

  it('can filter archived leads and sort rows by name', async () => {
    Array.from(view.querySelectorAll<HTMLElement>('button'))
      .find((button) => button.textContent?.trim() === 'Ver arquivados')!.click();
    await settle();
    expect(view.querySelector('.lead-name')?.textContent).toBe('Maria Alves');
    Array.from(view.querySelectorAll<HTMLElement>('button'))
      .find((button) => button.textContent?.trim() === 'Voltar ao funil')!.click();
    await settle();
    view.querySelectorAll<HTMLElement>('thead th')[0].click();
    await settle();
    expect(Array.from(view.querySelectorAll('.lead-name'), (item) => item.textContent?.trim())).toEqual([
      'Ana Melo', 'José Lima',
    ]);
  });

  it('archives only after confirming and removes the row from active leads', async () => {
    view.querySelector<HTMLButtonElement>('button[aria-label="Arquivar Ana Melo"]')!.click();
    await settle();
    expect(service.archiveLead).not.toHaveBeenCalled();
    const confirm = Array.from(view.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'))
      .find((button) => button.textContent?.trim() === 'Arquivar');
    confirm!.click();
    await settle();
    expect(service.archiveLead).toHaveBeenCalledOnceWith(20);
    expect(view.textContent).toContain('Atendimento arquivado.');
    expect(view.querySelector('a[aria-label="Editar Ana Melo"]')).toBeNull();
  });
});

describe('GestorLeadsPage · Quadro', () => {
  it('ao soltar um card em outra coluna abre a movimentação com a etapa de destino', async () => {
    TestBed.configureTestingModule({
      imports: [GestorLeadsPage],
      providers: [provideRouter([]), providePrimeNG(),
        { provide: LeadService, useValue: { listLeads: async () => leads.map(l => ({ ...l })) } },
        { provide: CatalogService, useValue: { listCategories: async () => [] } }],
    });
    const fixture = TestBed.createComponent(GestorLeadsPage);
    fixture.detectChanges();
    await fixture.whenStable();
    const page = fixture.componentInstance;
    const lead = page['rows']().find(r => r.status === 'active')!;
    const event = { preventDefault: () => undefined, dataTransfer: null } as unknown as DragEvent;
    page['startDrag'](event, lead);
    page['dropCard'](event, 'Fechado');
    expect(page['moveTarget']()?.id).toBe(lead.id);
    expect(page['draftStage']).toBe('Fechado');
  });
});
