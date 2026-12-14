import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { leadOriginLabel } from '../../interfaces/lead';
import { GestorApiService } from '../../services/gestor-api.service';

export interface LeadReport {
  origins: { origin: string; total: number; won: number; lost: number; open: number }[];
  lossReasons: { reason: string; count: number }[];
  timeToClose: { wonMedianDays: number | null; wonAvgDays: number | null; lostMedianDays: number | null; wonCount: number };
  months: { key: string; created: number; won: number; lost: number }[];
}

/** Taxa de conversão sobre os atendimentos já encerrados (ganhos ÷ ganhos + perdidos). */
export function conversion(won: number, lost: number): number | null {
  return won + lost ? Math.round((won / (won + lost)) * 100) : null;
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

@Component({
  selector: 'app-gestor-atendimentos-relatorio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonModule, Message, Skeleton],
  templateUrl: './gestor-atendimentos-relatorio.html',
  styleUrl: './gestor-atendimentos-relatorio.css',
})
export class GestorAtendimentosRelatorioPage implements OnInit {
  private readonly api = inject(GestorApiService);
  protected readonly report = signal<LeadReport | null>(null);
  protected readonly error = signal('');
  protected readonly originLabel = leadOriginLabel;
  protected readonly conversion = conversion;

  protected readonly totals = computed(() => {
    const o = this.report()?.origins ?? [];
    const won = o.reduce((a, r) => a + r.won, 0), lost = o.reduce((a, r) => a + r.lost, 0);
    return { won, lost, open: o.reduce((a, r) => a + r.open, 0), rate: conversion(won, lost) };
  });
  protected readonly maxReason = computed(() => Math.max(1, ...(this.report()?.lossReasons ?? []).map(r => r.count)));
  protected readonly maxMonth = computed(() => Math.max(1, ...(this.report()?.months ?? []).map(m => Math.max(m.created, m.won + m.lost))));

  async ngOnInit() {
    try {
      this.report.set(await this.api.request<LeadReport>('/leads/report'));
    } catch (e) {
      this.error.set(e instanceof Error && e.message ? e.message : 'Não foi possível carregar o relatório.');
    }
  }

  protected monthLabel(key: string) {
    const [y, m] = key.split('-');
    return `${MONTHS[Number(m) - 1]}/${y.slice(2)}`;
  }

  protected pct(value: number, max: number) {
    return Math.round((value / max) * 100) + '%';
  }
}
