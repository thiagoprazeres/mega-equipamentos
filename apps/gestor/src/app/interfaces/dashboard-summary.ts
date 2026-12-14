export interface DashboardMonth { key: string; income: number; expense: number; expected: number }

export interface DashboardSummary {
  today: string;
  receivables: { openCount: number; openCents: number; overdueCount: number; overdueCents: number; next30Cents: number; reviewCount: number };
  operations: {
    activeContracts: number; lateReturns: number; totalUnits: number; rentedUnits: number;
    endingSoon: { id: number; number: string; customer: string; customerId: number | null; endDate: string; phone: string | null; items: string }[];
  };
  sales: { openLeads: number; followUps: number; sentQuotes: number; sentQuotesCents: number };
  months: DashboardMonth[];
}
