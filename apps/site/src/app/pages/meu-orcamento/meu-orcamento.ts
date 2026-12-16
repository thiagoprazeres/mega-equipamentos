import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';

import { formatCurrencyCents } from '../../../../../../packages/catalogo/prices';
import { CarrinhoService } from '../../features/orcamento/carrinho.service';
import { enviarPedido, toEnviado, TurnstileWidget } from '../../features/orcamento/envio';
import {
  Carrinho,
  CARRINHO_LIMITS,
  itemTotalCents,
  resumoCarrinho,
} from '../../features/orcamento/pedido';
import {
  diariasLabel,
  formatDateBr,
  mensagemWhatsApp,
  PedidoEnviado,
  periodoTexto,
  whatsAppUrl,
} from '../../features/orcamento/mensagem';
import { phoneDigits, SOLICITACAO_LIMITS, validateSolicitacao } from '../../features/solicitar-orcamento/solicitar-orcamento';
import { CatalogService } from '../../services/catalog.service';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const CONTATO_VAZIO = { nome: '', whatsapp: '', email: '', city: 'Caruaru', notes: '', website: '' };
type Campo = keyof typeof CONTATO_VAZIO;
type Status = 'idle' | 'sending' | 'sent' | 'error';

/** "Meu orçamento": itens, período, total e fechamento no WhatsApp. */
@Component({
  selector: 'app-meu-orcamento',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './meu-orcamento.html',
})
export class MeuOrcamentoPage {
  protected readonly carrinho = inject(CarrinhoService);
  private readonly catalog = inject(CatalogService);

  protected readonly limits = { ...SOLICITACAO_LIMITS, ...CARRINHO_LIMITS };
  protected readonly contato = signal({ ...CONTATO_VAZIO });
  protected readonly status = signal<Status>('idle');
  protected readonly errorMessage = signal('');
  protected readonly showErrors = signal(false);
  protected readonly turnstileEnabled = signal(false);
  /** Pedido enviado: o carrinho é esvaziado e o resumo fica aqui. */
  protected readonly enviado = signal<{ carrinho: Carrinho; pedido: PedidoEnviado; whatsapp: string } | null>(null);

  protected readonly formatPrice = formatCurrencyCents;
  protected readonly diariasLabel = diariasLabel;
  protected readonly formatDateBr = formatDateBr;
  protected readonly today = new Date().toISOString().slice(0, 10);

  protected readonly resumoEnviado = computed(() => {
    const e = this.enviado();
    return e ? resumoCarrinho(e.carrinho) : null;
  });

  protected readonly errors = computed(() => {
    const v = this.contato();
    const digits = phoneDigits(v.whatsapp).length;
    return {
      nome: v.nome.trim().length < 2,
      whatsapp: digits < 10 || digits > 13,
      email: !!v.email.trim() && !EMAIL.test(v.email.trim()),
      city: !v.city.trim(),
    } as Partial<Record<Campo, boolean>>;
  });

  private openedAt = Date.now();
  private readonly turnstile = new TurnstileWidget();

  constructor(title: Title, meta: Meta) {
    title.setTitle('Meu orçamento | Mega Equipamentos');
    meta.updateTag({ name: 'robots', content: 'noindex' });
    // Atualiza as diárias com o catálogo assim que o carrinho for lido do navegador.
    let refreshed = false;
    effect(() => {
      if (!this.carrinho.ready() || refreshed) return;
      refreshed = true;
      untracked(() => void this.refreshPrices());
    });
    afterNextRender(() => {
      this.openedAt = Date.now();
      void this.turnstile.setup('carrinho-turnstile', () => this.turnstileEnabled.set(true));
    });
  }

  protected itemTotal(quantity: number, dailyPriceCents: number, days: number): number | null {
    return itemTotalCents({ quantity, dailyPriceCents }, days);
  }

  protected periodo(c: Carrinho): string {
    return periodoTexto(c);
  }

  protected set(field: Campo, event: Event) {
    const value = (event.target as HTMLInputElement).value;
    this.contato.update((v) => ({ ...v, [field]: value }));
  }

  protected invalid(field: Campo): boolean {
    return this.showErrors() && !!this.errors()[field];
  }

  protected numberFrom(event: Event): number {
    return Number((event.target as HTMLInputElement).value);
  }

  protected valueFrom(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected checkedFrom(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected async submit(event: Event) {
    event.preventDefault();
    if (this.status() === 'sending' || !this.carrinho.count()) return;
    this.showErrors.set(true);
    const carrinho = this.carrinho.carrinho();
    const { website, ...fields } = this.contato();
    const payload = {
      ...fields,
      website,
      period: periodoTexto(carrinho),
      items: carrinho.items.map((i) => ({ slug: i.slug, quantity: i.quantity })),
      days: carrinho.days,
      startDate: carrinho.startDate,
      pickup: carrinho.pickup,
      categorySlug: '',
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
    // A janela abre já no clique (senão o navegador bloqueia) e só recebe o
    // endereço do WhatsApp depois que o Gestor confirmou o pedido.
    const popup = window.open('', '_blank');
    try {
      const resposta = await enviarPedido(payload);
      const pedido = toEnviado(fields.nome.trim(), resposta);
      const whatsapp = whatsAppUrl(mensagemWhatsApp(carrinho, pedido));
      this.enviado.set({ carrinho, pedido, whatsapp });
      this.status.set('sent');
      this.carrinho.clear();
      if (popup) {
        popup.opener = null;
        popup.location.href = whatsapp;
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      popup?.close();
      this.fail(error instanceof Error ? error.message : 'Não foi possível enviar agora.');
      this.turnstile.reset();
    }
  }

  private fail(message: string) {
    this.status.set('error');
    this.errorMessage.set(message);
  }

  private async refreshPrices() {
    if (!this.carrinho.count()) return;
    try {
      this.carrinho.refreshPrices(await this.catalog.listEquipments());
    } catch {
      // Mantém os preços salvos; o servidor recalcula de qualquer forma.
    }
  }
}
