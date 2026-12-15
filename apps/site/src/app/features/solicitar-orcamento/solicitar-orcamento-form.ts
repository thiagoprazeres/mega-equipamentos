import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from '@angular/core';

import { equipamentosCategoriasData } from '../../data/equipamentos-categorias-data';
import { equipamentosData } from '../../data/equipamentos-data';
import { phoneDigits, SOLICITACAO_LIMITS, validateSolicitacao } from './solicitar-orcamento';

const ENDPOINT = '/.netlify/functions/solicitar-orcamento';
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

interface TurnstileApi {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  reset(id?: string): void;
}

type Status = 'idle' | 'sending' | 'sent' | 'error';

const EMPTY = {
  nome: '',
  whatsapp: '',
  email: '',
  city: 'Caruaru',
  categorySlug: '',
  extraEquipment: '',
  period: '',
  notes: '',
  website: '',
};
type Field = keyof typeof EMPTY;

/**
 * Formulário de pedido de orçamento. Usa campos nativos e sinais (sem
 * @angular/forms) para não aumentar o bundle inicial do site.
 */
@Component({
  selector: 'app-solicitar-orcamento-form',
  templateUrl: './solicitar-orcamento-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SolicitarOrcamentoForm {
  /** Slug do equipamento vindo da página do equipamento. */
  readonly equipamento = input('');
  /** Slug da categoria vinda da página da categoria. */
  readonly categoria = input('');

  protected readonly limits = SOLICITACAO_LIMITS;
  protected readonly categorias = equipamentosCategoriasData;
  protected readonly values = signal({ ...EMPTY });
  protected readonly status = signal<Status>('idle');
  protected readonly errorMessage = signal('');
  protected readonly showErrors = signal(false);
  protected readonly turnstileEnabled = signal(false);
  private readonly removed = signal<string[]>([]);
  private readonly added = signal<string[]>([]);

  private openedAt = Date.now();
  private turnstileToken = '';
  private turnstileId = '';

  /** Equipamentos escolhidos: o da página + os adicionados, menos os removidos. */
  protected readonly selected = computed(() => {
    const slugs = [this.equipamento(), ...this.added()].filter(
      (slug) => slug && !this.removed().includes(slug),
    );
    return [...new Set(slugs)]
      .map((slug) => equipamentosData.find((e) => e.slug === slug))
      .filter((e) => !!e);
  });

  protected readonly categoryEquipments = computed(() =>
    equipamentosData.filter((e) => e.equipamentoCategoria.slug === this.values().categorySlug),
  );

  protected readonly errors = computed(() => {
    const v = this.values();
    const digits = phoneDigits(v.whatsapp).length;
    return {
      nome: v.nome.trim().length < 2,
      whatsapp: digits < 10 || digits > 13,
      email: !!v.email.trim() && !EMAIL.test(v.email.trim()),
      city: !v.city.trim(),
    } as Partial<Record<Field, boolean>>;
  });

  constructor() {
    afterNextRender(() => {
      this.openedAt = Date.now();
      const fromPage =
        this.categoria() ||
        equipamentosData.find((e) => e.slug === this.equipamento())?.equipamentoCategoria.slug;
      if (fromPage && this.categorias.some((c) => c.slug === fromPage)) {
        this.set('categorySlug', fromPage);
      }
      void this.setupTurnstile();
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
    if (this.status() === 'sending') return;
    this.showErrors.set(true);
    const { extraEquipment: _extra, ...fields } = this.values();
    const payload = {
      ...fields,
      equipmentSlugs: this.selected().map((e) => e.slug),
      elapsedMs: Date.now() - this.openedAt,
      turnstileToken: this.turnstileToken,
    };
    const check = validateSolicitacao(payload);
    if (!check.ok && !check.spam) return this.fail(check.error);
    if (this.turnstileEnabled() && !this.turnstileToken) {
      return this.fail('Aguarde a verificação de segurança e tente de novo.');
    }

    this.status.set('sending');
    this.errorMessage.set('');
    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || 'Não foi possível enviar agora.');
      this.status.set('sent');
      document.getElementById('orcamento')?.scrollIntoView({ behavior: 'smooth' });
    } catch (error) {
      this.fail(
        error instanceof Error && error.message !== 'Failed to fetch'
          ? error.message
          : 'Sem conexão. Tente de novo ou fale pelo WhatsApp.',
      );
      this.turnstileToken = '';
      if (this.turnstileId) this.turnstileApi()?.reset(this.turnstileId);
    }
  }

  protected newRequest() {
    this.values.update((v) => ({ ...EMPTY, nome: v.nome, whatsapp: v.whatsapp, email: v.email, city: v.city }));
    this.added.set([]);
    this.removed.set([this.equipamento()]);
    this.showErrors.set(false);
    this.openedAt = Date.now();
    this.status.set('idle');
    if (this.turnstileId) this.turnstileApi()?.reset(this.turnstileId);
  }

  private fail(message: string) {
    this.status.set('error');
    this.errorMessage.set(message);
  }

  private turnstileApi(): TurnstileApi | undefined {
    return (globalThis as { turnstile?: TurnstileApi }).turnstile;
  }

  /** Carrega o Turnstile só nesta página e só se o servidor tiver chave. */
  private async setupTurnstile() {
    try {
      const response = await fetch(ENDPOINT, { cache: 'no-store' });
      const { turnstileSiteKey } = (await response.json()) as { turnstileSiteKey?: string };
      if (!turnstileSiteKey) return;
      this.turnstileEnabled.set(true);
      await new Promise<void>((resolve, reject) => {
        if (this.turnstileApi()) return resolve();
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('turnstile'));
        document.head.appendChild(script);
      });
      const host = document.getElementById('orc-turnstile');
      if (!host) return;
      this.turnstileId = this.turnstileApi()!.render(host, {
        sitekey: turnstileSiteKey,
        language: 'pt-br',
        callback: (token: string) => (this.turnstileToken = token),
        'expired-callback': () => (this.turnstileToken = ''),
      });
    } catch {
      // Sem Turnstile o servidor recusa o envio e a mensagem orienta o visitante.
    }
  }
}
