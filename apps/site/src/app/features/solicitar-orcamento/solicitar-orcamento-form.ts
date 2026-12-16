import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { equipamentosCategoriasData } from '../../data/equipamentos-categorias-data';
import { equipamentosData } from '../../data/equipamentos-data';
import { CarrinhoService } from '../orcamento/carrinho.service';
import { enviarPedido, toEnviado, TurnstileWidget } from '../orcamento/envio';
import { Carrinho, CARRINHO_LIMITS } from '../orcamento/pedido';
import {
  formatDateBr,
  mensagemWhatsApp,
  PedidoEnviado,
  periodoTexto,
  whatsAppUrl,
} from '../orcamento/mensagem';
import { phoneDigits, SOLICITACAO_LIMITS, validateSolicitacao } from './solicitar-orcamento';
import { formatCurrencyCents } from '../../../../../../packages/catalogo/prices';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

type Status = 'idle' | 'sending' | 'sent' | 'error';

const EMPTY = {
  nome: '',
  whatsapp: '',
  email: '',
  city: 'Caruaru',
  categorySlug: '',
  extraEquipment: '',
  description: '',
  startDate: '',
  days: '1',
  place: '',
  website: '',
};
type Field = keyof typeof EMPTY;

export const PASSOS = ['O quê?', 'Quando?', 'Onde?', 'Contato'] as const;

/**
 * Pedido sem carrinho na /contato: uma pergunta por tela. Usa campos nativos e
 * sinais (sem @angular/forms) para não aumentar o bundle do site.
 */
@Component({
  selector: 'app-solicitar-orcamento-form',
  imports: [RouterLink],
  templateUrl: './solicitar-orcamento-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SolicitarOrcamentoForm {
  /** Slug do equipamento vindo da página do equipamento. */
  readonly equipamento = input('');
  /** Slug da categoria vinda da página da categoria. */
  readonly categoria = input('');

  protected readonly carrinho = inject(CarrinhoService);
  protected readonly passos = PASSOS;
  protected readonly limits = { ...SOLICITACAO_LIMITS, ...CARRINHO_LIMITS };
  protected readonly categorias = equipamentosCategoriasData;
  protected readonly values = signal({ ...EMPTY });
  protected readonly step = signal(0);
  protected readonly status = signal<Status>('idle');
  protected readonly errorMessage = signal('');
  protected readonly showErrors = signal(false);
  protected readonly turnstileEnabled = signal(false);
  protected readonly enviado = signal<{ pedido: PedidoEnviado; whatsapp: string } | null>(null);
  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly formatPrice = formatCurrencyCents;
  protected readonly formatDateBr = formatDateBr;
  private readonly removed = signal<string[]>([]);
  private readonly added = signal<string[]>([]);

  private openedAt = Date.now();
  private readonly turnstile = new TurnstileWidget();

  /** Equipamentos escolhidos: o da página + os adicionados, menos os removidos. */
  protected readonly selected = computed(() => {
    const slugs = [this.equipamento(), ...this.added()].filter(
      (slug) => slug && !this.removed().includes(slug),
    );
    return [...new Set(slugs)]
      .map((slug) => equipamentosData.find((e) => e.slug === slug))
      .filter((e) => !!e)
      .slice(0, CARRINHO_LIMITS.items);
  });

  protected readonly categoryEquipments = computed(() =>
    equipamentosData.filter((e) => e.equipamentoCategoria.slug === this.values().categorySlug),
  );

  protected readonly errors = computed(() => {
    const v = this.values();
    const digits = phoneDigits(v.whatsapp).length;
    return {
      description: !this.selected().length && !v.categorySlug && v.description.trim().length < 3,
      days: !(Number(v.days) >= 1 && Number(v.days) <= CARRINHO_LIMITS.days),
      city: !v.city.trim(),
      nome: v.nome.trim().length < 2,
      whatsapp: digits < 10 || digits > 13,
      email: !!v.email.trim() && !EMAIL.test(v.email.trim()),
    } as Partial<Record<Field, boolean>>;
  });

  /** Campos de cada passo, para validar antes de avançar. */
  private readonly stepFields: Field[][] = [
    ['description'],
    ['days'],
    ['city'],
    ['nome', 'whatsapp', 'email'],
  ];

  constructor() {
    afterNextRender(() => {
      this.openedAt = Date.now();
      const fromPage =
        this.categoria() ||
        equipamentosData.find((e) => e.slug === this.equipamento())?.equipamentoCategoria.slug;
      if (fromPage && this.categorias.some((c) => c.slug === fromPage)) {
        this.set('categorySlug', fromPage);
      }
    });
  }

  protected set(field: Field, value: string) {
    this.values.update((v) => ({
      ...v,
      [field]: value,
      ...(field === 'categorySlug' ? { extraEquipment: '' } : {}),
    }));
  }

  protected fromEvent(field: Field, event: Event) {
    this.set(field, (event.target as HTMLInputElement).value);
  }

  protected invalid(field: Field): boolean {
    return this.showErrors() && !!this.errors()[field];
  }

  private stepValid(index: number): boolean {
    return this.stepFields[index].every((field) => !this.errors()[field]);
  }

  protected next() {
    this.showErrors.set(true);
    if (!this.stepValid(this.step())) return;
    this.showErrors.set(false);
    this.step.update((s) => Math.min(PASSOS.length - 1, s + 1));
    if (this.step() === PASSOS.length - 1 && !this.turnstileEnabled()) {
      void this.turnstile.setup('orc-turnstile', () => this.turnstileEnabled.set(true));
    }
    this.focusStep();
  }

  protected back() {
    this.showErrors.set(false);
    this.step.update((s) => Math.max(0, s - 1));
    this.focusStep();
  }

  protected addEquipment() {
    const slug = this.values().extraEquipment;
    if (!slug) return;
    this.added.update((list) => [...list, slug]);
    this.removed.update((list) => list.filter((s) => s !== slug));
    this.set('extraEquipment', '');
  }

  protected removeEquipment(slug: string) {
    this.removed.update((list) => [...list, slug]);
  }

  protected async submit(event: Event) {
    event.preventDefault();
    if (this.step() < PASSOS.length - 1) return this.next();
    if (this.status() === 'sending') return;
    this.showErrors.set(true);
    const firstInvalid = this.stepFields.findIndex((_, i) => !this.stepValid(i));
    if (firstInvalid >= 0) {
      this.step.set(firstInvalid);
      return;
    }
    const v = this.values();
    const days = Math.trunc(Number(v.days)) || 1;
    const pedidoCarrinho: Carrinho = {
      items: this.selected().map((e) => ({
        slug: e.slug,
        nome: e.nome,
        categoriaSlug: e.equipamentoCategoria.slug,
        quantity: 1,
        dailyPriceCents: 0,
      })),
      days,
      startDate: v.startDate,
      pickup: false,
    };
    const notes = [
      v.description.trim() && `O que precisa: ${v.description.trim()}`,
      v.place.trim() && `Local da obra: ${v.place.trim()}`,
    ]
      .filter(Boolean)
      .join('\n');
    const payload = {
      nome: v.nome,
      whatsapp: v.whatsapp,
      email: v.email,
      city: v.city,
      website: v.website,
      categorySlug: v.categorySlug,
      items: pedidoCarrinho.items.map((i) => ({ slug: i.slug, quantity: 1 })),
      days,
      startDate: v.startDate,
      pickup: false,
      period: periodoTexto(pedidoCarrinho),
      notes,
      elapsedMs: Date.now() - this.openedAt,
      turnstileToken: this.turnstile.token,
    };
    const check = validateSolicitacao(payload);
    if (!check.ok && !check.spam) return this.fail(check.error);
    if (this.turnstileEnabled() && !this.turnstile.token) {
      return this.fail('Aguarde a verificação de segurança e tente de novo.');
    }

    this.status.set('sending');
    this.errorMessage.set('');
    // Abre a janela no clique; o WhatsApp só entra depois do Gestor confirmar.
    const popup = window.open('', '_blank');
    try {
      const resposta = await enviarPedido(payload);
      const pedido = toEnviado(v.nome.trim(), resposta);
      const whatsapp = whatsAppUrl(mensagemWhatsApp(pedidoCarrinho, pedido, false));
      this.enviado.set({ pedido, whatsapp });
      this.status.set('sent');
      if (popup) {
        popup.opener = null;
        popup.location.href = whatsapp;
      }
      document.getElementById('orcamento')?.scrollIntoView({ behavior: 'smooth' });
    } catch (error) {
      popup?.close();
      this.fail(error instanceof Error ? error.message : 'Não foi possível enviar agora.');
      this.turnstile.reset();
    }
  }

  protected newRequest() {
    this.values.update((v) => ({ ...EMPTY, nome: v.nome, whatsapp: v.whatsapp, email: v.email, city: v.city }));
    this.added.set([]);
    this.removed.set([this.equipamento()]);
    this.showErrors.set(false);
    this.step.set(0);
    this.enviado.set(null);
    this.openedAt = Date.now();
    this.status.set('idle');
    this.turnstile.reset();
  }

  private fail(message: string) {
    this.status.set('error');
    this.errorMessage.set(message);
  }

  private focusStep() {
    setTimeout(() => document.getElementById('orc-step-title')?.focus());
  }
}
