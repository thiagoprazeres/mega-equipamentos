import { afterNextRender, ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { formatCurrencyCents } from '../../../../../../packages/catalogo/prices';
import { diariasLabel, formatDateBr, whatsAppUrl } from '../../features/orcamento/mensagem';

interface OrcamentoPublico {
  quoteNumber: string;
  customerName: string;
  startDate: string;
  validUntil: string | null;
  days: number;
  subtotalCents: number;
  shippingCents: number;
  discountCents: number;
  surchargeCents: number;
  totalCents: number;
  status: 'draft' | 'sent' | 'approved' | 'rejected' | 'expired';
  createdAt: string;
  items: { name: string; quantity: number; unitPriceCents: number; totalCents: number }[];
}

/** Hoje no fuso da loja (AAAA-MM-DD). */
export function recifeToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Recife' }).format(now);
}

/** Orçamento gerado pelo site, aberto pelo link enviado ao visitante. */
@Component({
  selector: 'app-orcamento',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './orcamento.html',
})
export class OrcamentoPage {
  private readonly token = inject(ActivatedRoute).snapshot.paramMap.get('token') ?? '';

  protected readonly orcamento = signal<OrcamentoPublico | null>(null);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal('');
  protected readonly formatPrice = formatCurrencyCents;
  protected readonly formatDateBr = formatDateBr;
  protected readonly diariasLabel = diariasLabel;

  protected readonly expired = computed(() => {
    const o = this.orcamento();
    return !!o && (o.status === 'expired' || (!!o.validUntil && o.validUntil < recifeToday()));
  });

  protected readonly whatsapp = computed(() => {
    const o = this.orcamento();
    return whatsAppUrl(o ? `Olá! Quero falar sobre o orçamento ${o.quoteNumber}.` : 'Olá!');
  });

  constructor(title: Title, meta: Meta) {
    title.setTitle('Orçamento | Mega Equipamentos');
    meta.updateTag({ name: 'robots', content: 'noindex' });
    afterNextRender(() => void this.load(title));
  }

  protected print() {
    window.print();
  }

  private async load(title: Title) {
    try {
      const response = await fetch(`/.netlify/functions/ver-orcamento?token=${encodeURIComponent(this.token)}`, {
        cache: 'no-store',
      });
      const data = (await response.json().catch(() => ({}))) as OrcamentoPublico & { error?: string };
      if (!response.ok) throw new Error(data.error || 'Não foi possível abrir o orçamento.');
      this.orcamento.set(data);
      title.setTitle(`Orçamento ${data.quoteNumber} | Mega Equipamentos`);
    } catch (error) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Não foi possível abrir o orçamento.');
    } finally {
      this.loading.set(false);
    }
  }
}
