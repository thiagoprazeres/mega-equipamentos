import { createClient } from '@supabase/supabase-js';
import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  like,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';

import { DEFAULT_SHIPPING_CENTS } from '../../../../packages/catalogo/prices';
import { getDb } from './db/client';
import {
  assignContractUnits, contractUnits, createUnit, deleteUnit, listUnits, setTracking, unitHistory, updateUnit,
} from './equipment-units';
import { isClosedLead, isLeadStage, LEAD_LOSS_REASONS } from '../app/interfaces/lead';
import {
  categories,
  companyProfile,
  customers,
  equipmentPrices,
  equipments,
  financialTransactionCategories,
  financialTransactions,
  leadImportHistory,
  leads,
  invoicePixCharges,
  rentalContractItems,
  rentalContracts,
  rentalQuoteItems,
  rentalQuotes,
  staffUsers,
  type CatalogStatus,
  type FinancialEntryStatus,
  type FinancialEntryType,
  type FinancialExpenseKind,
  type InvoicePixChargeStatus,
  type LeadOrigin,
  type RentalBillingPeriod,
  type RentalContractStatus,
  type RentalFinancialStatus,
  type RentalOperationalCode,
  type RentalPaymentMethod,
  type RentalQuoteStatus,
  type StaffUserRole,
} from './db/schema';
import {
  analyzePixReceiptRisk,
  buildInvoicePixCharge,
  buildQrCodeDataUrl,
  parsePixReceiptEndToEndId,
} from './pix/invoice-pix';
import { getSupabaseConfig } from './runtime-config';
import {
  permissionForRequest,
  permissionsForRole,
  roleCan,
  type GestorPermission,
  type GestorRole,
} from '../gestor-permissions';

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

type CategoryRow = typeof categories.$inferSelect;
type EquipmentRow = typeof equipments.$inferSelect;
type EquipmentPriceRow = typeof equipmentPrices.$inferSelect;
type CustomerRow = typeof customers.$inferSelect;
type FinancialTransactionRow = typeof financialTransactions.$inferSelect;
type FinancialTransactionCategoryRow = typeof financialTransactionCategories.$inferSelect;
type LeadRow = typeof leads.$inferSelect;
type InvoicePixChargeRow = typeof invoicePixCharges.$inferSelect;
type StaffUserRow = typeof staffUsers.$inferSelect;
type CompanyProfileRow = typeof companyProfile.$inferSelect;
type RentalContractRow = typeof rentalContracts.$inferSelect;
type RentalContractItemRow = typeof rentalContractItems.$inferSelect;
type RentalQuoteRow = typeof rentalQuotes.$inferSelect;
type RentalQuoteItemRow = typeof rentalQuoteItems.$inferSelect;
type CompanyProfileViewRow = Omit<CompanyProfileRow, 'gmailPassword' | 'instagramPassword'>;

const companyProfileColumns = {
  id: companyProfile.id,
  legalName: companyProfile.legalName,
  tradeName: companyProfile.tradeName,
  document: companyProfile.document,
  pixKey: companyProfile.pixKey,
  email: companyProfile.email,
  phone: companyProfile.phone,
  whatsapp: companyProfile.whatsapp,
  address: companyProfile.address,
  city: companyProfile.city,
  state: companyProfile.state,
  zipCode: companyProfile.zipCode,
  instagramLogin: companyProfile.instagramLogin,
  contractTerms: companyProfile.contractTerms,
  createdAt: companyProfile.createdAt,
  updatedAt: companyProfile.updatedAt,
};

interface AuthenticatedActor {
  userId: string;
  role: GestorRole;
}


export interface HandlerEvent {
  httpMethod: string;
  path: string;
  headers: Record<string, string>;
  queryStringParameters: Record<string, string>;
  body: string | null;
}

export const handler = async (event: HandlerEvent): Promise<ResponseShape> => {
  try {
    if (event.httpMethod === 'OPTIONS') {
      return json({ ok: true });
    }

    const [resource, id, action] = routeSegments(event);

    const actor = await requireAuthenticatedSession(event);

    if (resource === 'me') {
      return await requireMethod(event, 'GET', async () =>
        json({ role: actor.role, permissions: permissionsForRole(actor.role) })
      );
    }

    const permission = permissionForRequest(resource, event.httpMethod, id, action);
    if (permission) requirePermission(actor, permission);

    switch (resource) {
      case 'categories':
        return await requireMethod(event, 'GET', () => listCategories(event));
      case 'equipments':
        return await handleEquipments(event, id, action);
      case 'customers':
        return await handleCustomers(event, id, action);
      case 'leads':
        return await handleLeads(event, id, action);
      case 'staff-users':
        return await handleStaffUsers(event, id, action);
      case 'company-profile':
        return await handleCompanyProfile(event);
      case 'rental-contracts':
        return await handleRentalContracts(event, id, action, roleCan(actor.role, 'finance.read'));
      case 'rental-quotes':
        return await handleRentalQuotes(event);
      case 'invoice-charges':
        return await handleInvoiceCharges(event, id, action);
      case 'financial-transactions':
        return await handleFinancialTransactions(event, id, action);
      case 'receivables':
        if (id === 'count') return await requireMethod(event, 'GET', () => listReceivables(true));
        if (id === 'options') return await requireMethod(event, 'GET', receivableOptions);
        if (id === 'resolve') return await requireMethod(event, 'POST', () => resolveReceivable(event, actor.userId));
        if (id && action === 'settle') return await requireMethod(event, 'POST', () => settleReceivable(event, id, actor.userId));
        if (id) throw httpError(404, 'Recurso não encontrado.');
        return await requireMethod(event, 'GET', listReceivables);
      case 'today':
        return await requireMethod(event, 'GET', async () => json(await operationsToday(event, actor.role)));
      case 'dashboard':
        return await requireMethod(event, 'GET', dashboardSummary);
      case 'financial-categories':
        return await handleFinancialCategories(event, id, action);
      default:
        return json({ error: 'Recurso não encontrado.' }, 404);
    }
  } catch (error) {
    return errorResponse(error);
  }
};

async function requireAuthenticatedSession(event: HandlerEvent): Promise<AuthenticatedActor> {
  const token = authorizationToken(event);

  if (!token) {
    throw httpError(401, 'Sessão ausente.');
  }

  const { supabaseUrl, supabaseAnonKey } = getSupabaseConfig();

  if (!supabaseUrl || !supabaseAnonKey) {
    throw httpError(503, 'Supabase não está configurado.');
  }

  // As três consultas são independentes: rodam juntas para pagar uma ida e volta
  // ao Supabase, não três. O papel é buscado pelo `sub` do token ainda não
  // verificado e só é usado depois que o Auth confirma o mesmo usuário.
  const claims = unverifiedClaims(token);
  const [userResult, adminResult, claimedRole] = await Promise.all([
    createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }).auth.getUser(token),
    createClient(supabaseUrl, supabaseAnonKey, {
      accessToken: async () => token,
    }).rpc('is_catalog_admin'),
    claims ? resolveRole(claims.sub, claims.email).catch(() => null) : Promise.resolve(null),
  ]);
  const { data, error } = userResult;

  if (error || !data.user) {
    throw httpError(401, 'Sessão inválida.');
  }

  if (adminResult.error || adminResult.data !== true) {
    throw httpError(403, 'Usuário não autorizado para a área gestora.');
  }
  const sameIdentity = claims?.sub === data.user.id
    && claims.email === (data.user.email?.trim().toLowerCase() ?? '');
  return {
    userId: data.user.id,
    role: sameIdentity && claimedRole ? claimedRole : await resolveRole(data.user.id, data.user.email),
  };
}

/** Lê `sub` e `email` do JWT sem verificar a assinatura; quem verifica é o Supabase Auth. */
function unverifiedClaims(token: string): { sub: string; email: string } | null {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as Record<string, unknown>;
    return typeof payload['sub'] === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload['sub'])
      ? { sub: payload['sub'], email: typeof payload['email'] === 'string' ? payload['email'].trim().toLowerCase() : '' }
      : null;
  } catch {
    return null;
  }
}

/** Vínculo pelo usuário do Auth tem prioridade sobre o e-mail, como antes, em uma só consulta. */
async function resolveRole(userId: string, email?: string | null): Promise<GestorRole> {
  const normalizedEmail = email?.trim().toLowerCase() ?? '';
  const [linked] = await getDb()
    .select({ role: staffUsers.role })
    .from(staffUsers)
    .where(and(
      eq(staffUsers.status, 'active'),
      normalizedEmail
        ? or(eq(staffUsers.authUserId, userId), sql`lower(${staffUsers.email}) = ${normalizedEmail}`)
        : eq(staffUsers.authUserId, userId),
    ))
    .orderBy(sql`(${staffUsers.authUserId} is not distinct from ${userId}) desc`, desc(staffUsers.id))
    .limit(1);

  // Bootstrap owners authorized by is_catalog_admin may not have a staff row.
  return linked ? normalizeStaffUserRole(linked.role) : 'admin';
}

function requirePermission(actor: AuthenticatedActor, permission: GestorPermission) {
  if (!roleCan(actor.role, permission)) {
    throw httpError(403, 'Seu perfil não tem permissão para acessar esta área.');
  }
}

function authorizationToken(event: HandlerEvent): string {
  const authorization = event.headers['authorization'] ?? event.headers['Authorization'];
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? '';
}

function routeSegments(event: HandlerEvent): string[] {
  const path = event.path
    .replace(/^\/api\/gestor\/?/, '')
    .replace(/^\/\.netlify\/functions\/gestor-api\/?/, '');

  return path.split('/').filter(Boolean);
}

async function handleEquipments(event: HandlerEvent, id?: string, action?: string) {
  if (id === 'availability' && event.httpMethod === 'GET') {
    return json(await equipmentAvailability(event));
  }

  if (id === 'units') {
    const unitId = routeSegments(event)[2];
    if (!unitId && event.httpMethod === 'GET') {
      const equipmentId = queryValue(event, 'equipmentId');
      return json(await listUnits(equipmentId ? Number(equipmentId) : undefined));
    }
    if (unitId && event.httpMethod === 'GET') return json(await unitHistory(Number(unitId)));
    if (unitId && event.httpMethod === 'PATCH') return json(await updateUnit(Number(unitId), await readJson(event)));
    if (unitId && event.httpMethod === 'DELETE') return json(await deleteUnit(Number(unitId)));
    return json({ error: 'Operação de unidade não suportada.' }, 405);
  }

  if (id && action === 'units' && event.httpMethod === 'POST') {
    return json(await createUnit(Number(id), await readJson(event)));
  }

  if (id && action === 'tracking' && event.httpMethod === 'PATCH') {
    return json(await setTracking(Number(id), await readJson(event)));
  }

  if (id && action === 'stock' && event.httpMethod === 'PATCH') {
    return json(await updateEquipmentStock(Number(id), await readJson(event)));
  }

  if (!id) {
    if (event.httpMethod === 'GET') {
      return listEquipments(event);
    }

    if (event.httpMethod === 'POST') {
      return json(await saveEquipment(await readJson(event)));
    }
  }

  if (id && action === 'status' && event.httpMethod === 'PATCH') {
    const body = await readJson(event);
    await updateEquipmentStatus(Number(id), normalizeCatalogStatus(body.status));
    return json({ ok: true });
  }

  return json({ error: 'Operação de equipamento não suportada.' }, 405);
}

async function handleCustomers(event: HandlerEvent, id?: string, action?: string) {
  if (!id) {
    if (event.httpMethod === 'GET') {
      return json(await listCustomers(event));
    }

    if (event.httpMethod === 'POST') {
      return json(await saveCustomer(await readJson(event)));
    }
  }

  if (id && action === 'timeline' && event.httpMethod === 'GET') {
    return json(await customerTimeline(Number(id)));
  }

  if (id && action === 'links' && event.httpMethod === 'GET') {
    return json(await personLinks(personId(id)));
  }

  if (id && action === 'links' && event.httpMethod === 'POST') {
    return json(await savePersonLink(Number(id), await readJson(event)));
  }

  if (id && action === 'links' && event.httpMethod === 'DELETE') {
    const other = Number(event.queryStringParameters?.['other']);
    return json(await deletePersonLink(Number(id), other));
  }

  if (id && action === 'status' && event.httpMethod === 'PATCH') {
    const body = await readJson(event);
    await updateCustomerStatus(Number(id), normalizeCatalogStatus(body.status));
    return json({ ok: true });
  }

  return json({ error: 'Operação de cliente não suportada.' }, 405);
}

async function handleLeads(event: HandlerEvent, id?: string, action?: string) {
  if (!id) {
    if (event.httpMethod === 'GET') {
      return json(await listLeads(event));
    }

    if (event.httpMethod === 'POST') {
      return json(await saveLead(await readJson(event)));
    }
  }

  if (id && action === 'status' && event.httpMethod === 'PATCH') {
    const body = await readJson(event);
    await updateLeadStatus(Number(id), normalizeCatalogStatus(body.status));
    return json({ ok: true });
  }

  if (id === 'report' && !action && event.httpMethod === 'GET') {
    return json(await leadReport());
  }

  if (id === 'attention-count' && !action && event.httpMethod === 'GET') {
    return json(await leadAttentionCount());
  }

  if (id === 'close-stale' && !action && event.httpMethod === 'POST') {
    return json(await closeStaleLeads());
  }

  if (id && action === 'stage' && event.httpMethod === 'PATCH') {
    const body = await readJson(event);
    if (!isLeadStage(body.expectedStage) || !isLeadStage(body.stage)) {
      throw httpError(400, 'Etapa do funil inválida.');
    }
    const [row] = await getDb().update(leads).set(crmFields(body))
      .where(and(eq(leads.id, Number(id)), eq(leads.status, 'active'), eq(leads.stage, body.expectedStage)))
      .returning();
    if (!row) throw httpError(409, 'O atendimento mudou ou foi arquivado. Atualize a lista.');
    return json(mapLeadRow(row));
  }
  return json({ error: 'Operação de atendimento não suportada.' }, 405);
}

async function handleStaffUsers(event: HandlerEvent, id?: string, action?: string) {
  if (!id) {
    if (event.httpMethod === 'GET') {
      return json(await listStaffUsers(event));
    }

    if (event.httpMethod === 'POST') {
      return json(await saveStaffUser(await readJson(event)));
    }
  }

  if (id && action === 'status' && event.httpMethod === 'PATCH') {
    const body = await readJson(event);
    await updateStaffUserStatus(Number(id), normalizeCatalogStatus(body.status));
    return json({ ok: true });
  }

  return json({ error: 'Operação de usuário não suportada.' }, 405);
}

async function handleCompanyProfile(event: HandlerEvent) {
  if (event.httpMethod === 'GET') {
    return json(await getCompanyProfile());
  }

  if (event.httpMethod === 'PUT' || event.httpMethod === 'POST') {
    return json(await saveCompanyProfile(await readJson(event)));
  }

  return json({ error: 'Operação de empresa não suportada.' }, 405);
}

async function handleRentalContracts(event: HandlerEvent, id?: string, action?: string, canReadFinance = false) {
  if (id === 'late' && !action && event.httpMethod === 'GET') return json(await listLateReturns(canReadFinance));
  if (id === 'late' && action === 'resolve' && event.httpMethod === 'POST') return json(await resolveLateReturns(await readJson(event)));
  if (id && action === 'units' && event.httpMethod === 'GET') return json(await contractUnits(Number(id)));
  if (id && action === 'units' && event.httpMethod === 'POST') return json(await assignContractUnits(Number(id), await readJson(event)));
  if (id && action === 'delivered' && event.httpMethod === 'POST') return json(await markDelivered(Number(id), await readJson(event)));

  if (id && action === 'status' && event.httpMethod === 'PATCH') {
    const body = await readJson(event);
    await updateRentalContractStatus(Number(id), normalizeContractStatus(body.status));
    return json({ ok: true });
  }

  if (id && /^\d+$/.test(id) && !action && event.httpMethod === 'GET') {
    return json(await rentalContractDetail(Number(id), canReadFinance));
  }

  if (event.httpMethod === 'GET') {
    return json(await listRentalContracts(event));
  }

  if (event.httpMethod === 'POST') {
    return json(await saveRentalContract(await readJson(event)));
  }

  return json({ error: 'Operação de contrato não suportada.' }, 405);
}

async function handleRentalQuotes(event: HandlerEvent) {
  const [, id, action] = routeSegments(event);

  if (id === 'expire-overdue' && event.httpMethod === 'POST') {
    return json(await expireOverdueQuotes());
  }
  if (id && action === 'status' && event.httpMethod === 'PATCH') {
    return json(await setQuoteStatus(Number(id), await readJson(event)));
  }
  if (id && action === 'renew' && event.httpMethod === 'POST') {
    return json(await renewQuote(Number(id)));
  }
  if (id && action === 'duplicate' && event.httpMethod === 'POST') {
    return json(await duplicateQuote(Number(id)));
  }
  if (id && action === 'convert-to-contract' && event.httpMethod === 'POST') {
    return json(await convertRentalQuoteToContract(Number(id), await readJson(event).catch(() => ({}))));
  }

  if (event.httpMethod === 'GET') {
    return json(await listRentalQuotes());
  }

  if (event.httpMethod === 'POST') {
    return json(await saveRentalQuote(await readJson(event)));
  }

  return json({ error: 'Operação de orçamento não suportada.' }, 405);
}

async function handleInvoiceCharges(event: HandlerEvent, id?: string, action?: string) {

  if (!id) {
    if (event.httpMethod === 'GET') {
      return json(await listInvoiceCharges(event));
    }

    if (event.httpMethod === 'POST') {
      return json(await createInvoiceCharge(await readJson(event)));
    }
  }

  if (id && action === 'confirm' && event.httpMethod === 'PATCH') {
    return json(await confirmInvoiceCharge(Number(id), await readJson(event)));
  }

  if (id && action === 'current' && event.httpMethod === 'GET') {
    const contract = await loadRentalContractById(Number(id));

    if (!canIssueInvoicePix(contract)) return json(null);

    const [charge] = await getDb().select().from(invoicePixCharges)
      .where(openInvoiceChargeFilter(contract.id))
      .orderBy(desc(invoicePixCharges.id))
      .limit(1);

    return json(charge && charge.status === 'pending' && charge.amountCents === contract.totalCents
      ? mapInvoiceChargeRow(charge, contract, await buildQrCodeDataUrl(charge.brcode))
      : null);
  }

  return json({ error: 'Operação de recebimento não suportada.' }, 405);
}

async function receivableOptions() {
  const rows = await getDb().execute(sql`
    select c.id, c.contract_number as number, c.start_date::text as "startDate",
      u.id as "customerId", u.nome as customer, u.document
    from public.customers u left join reconciliation.contract_options c
      on u.id=c.customer_id and c.status not in ('cancelled','draft')
    where u.is_customer
    order by c.start_date desc, c.id desc
  `);
  return json(rows);
}

async function resolveReceivable(event: HandlerEvent, actor: string) {
  const input = await readJson(event);
  const { sheet, source, sourceRow, customerId, contractId, outcome } = input;
  const note = textInput(input.note);
  if (typeof sheet !== 'string' || !sheet || !['ATRASADOS','ENTRADAS'].includes(String(source))
    || (outcome !== 'paid' && outcome !== 'open') || note.length > 500
    || [sourceRow, customerId, contractId].some(n => typeof n !== 'number' || !Number.isSafeInteger(n) || n < 1 || n > 2147483647)) {
    throw httpError(400, 'Confira a origem, o cliente, o contrato e a situação.');
  }
  const [result] = await getDb().execute(sql`
    select reconciliation.resolve_installment(${sheet}, ${source}, ${sourceRow}, ${customerId},
      ${contractId}, ${outcome === 'paid'}, ${actor}::uuid, ${note}) as error
  `);
  if (result['error']) throw httpError(409, String(result['error']));
  return json({ ok: true });
}

const SETTLE_METHODS = ['pix', 'cash', 'credit_card', 'debit_card', 'bank_transfer', 'boleto', 'other'];

/** Baixa (ou desfaz a baixa) de uma parcela conciliada, usada pela Logística. */
async function settleReceivable(event: HandlerEvent, rawId: string, actor: string) {
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id < 1) throw httpError(400, 'Parcela inválida.');
  const input = await readJson(event);
  if (input.undo === true) {
    const [result] = await getDb().execute(sql`
      select reconciliation.unsettle_receivable(${id}, ${actor}::uuid) as error`);
    if (result['error']) throw httpError(409, String(result['error']));
    return json({ paid: false });
  }
  const paidOn = typeof input.paidOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.paidOn) ? input.paidOn : '';
  const cents = input.cents;
  const method = String(input.method ?? '');
  const note = textInput(input.note);
  if (!paidOn || typeof cents !== 'number' || !Number.isSafeInteger(cents) || cents < 1 || cents > 2147483647
    || !SETTLE_METHODS.includes(method) || note.length > 500) {
    throw httpError(400, 'Confira a data, o valor e a forma de pagamento.');
  }
  const [result] = await getDb().execute(sql`
    select reconciliation.settle_receivable(${id}, ${paidOn}::date, ${cents}, ${method}, ${actor}::uuid, ${note}) as error`);
  if (result['error']) throw httpError(409, String(result['error']));
  return json({ paid: true, paidOn, cents, method });
}

async function listReceivables(countOnly = false) {
  const query = sql`
    select a.id, case when a.paid then 'paid' else 'open' end as kind, c.nome as customer, a.customer_id as "customerId",
      a.contract_number as contract, a.due_date::text as "dueDate",
      a.original_amount_cents::text as "amountCents",
      case when a.arrears_row is null then 'ENTRADAS' else 'ATRASADOS' end as source,
      coalesce(a.arrears_row,a.entries_row) as "sourceRow",
      case when a.arrears_row is not null then a.entries_row::text end as related,
      case when a.paid then 'Pagamento confirmado' else '' end as reason,
      a.review_note as details, a.spreadsheet_id as sheet, null::jsonb as suggestion
    from reconciliation.open_receivables a
    join public.customers c on c.id = a.customer_id
    union all
    select null::bigint, case when r.paid then 'paid' else 'review' end, r.customer_name, null,
      r.contract_number, r.due_date::text, r.original_amount_cents::text,
      r.source_sheet, r.source_row, r.related_entries, r.reason, r.details, r.spreadsheet_id,
      case when not r.paid and s.source_row is not null then jsonb_build_object(
        'customerId', u.id, 'customer', u.nome, 'contractId', o.id, 'number', o.contract_number,
        'total', s.contract_total_cents, 'due', s.contract_due_date, 'evidence', s.evidence
      ) end
    from reconciliation.pending_rows r
    left join reconciliation.review_suggestions s using (spreadsheet_id, source_sheet, source_row)
    left join public.customers u on u.id=s.customer_id
    left join reconciliation.contract_options o on o.id=s.contract_id and o.customer_id=u.id
      and o.status not in ('cancelled','draft')
    where r.related_entries not like '%,%' or not (
      select count(*) = cardinality(string_to_array(r.related_entries, ','))
        and sum(a.original_amount_cents) = r.original_amount_cents
      from reconciliation.open_receivables a where a.spreadsheet_id = r.spreadsheet_id
        and a.entries_row = any(string_to_array(r.related_entries, ',')::integer[])
    )
  `;
  if (countOnly) {
    const [result] = await getDb().execute(sql`select count(*)::int as n from (${query}) x where kind='review'`);
    return json(result['n']);
  }
  const rows = await getDb().execute(sql`${query} order by "dueDate" desc, "sourceRow" desc`);
  return json(rows.map(row => ({ ...row, id: row['id'] == null ? null : Number(row['id']), amountCents: Number(row['amountCents']) })));
}

async function dashboardSummary() {
  const db = getDb();
  const [today] = await db.execute(sql`select (now() at time zone 'America/Recife')::date::text as d`);
  const day = String(today['d']);
  const receivables = sql`
    select a.due_date, a.original_amount_cents::bigint as cents
    from reconciliation.open_receivables a where not a.paid`;
  const [money] = await db.execute(sql`
    select count(*)::int as "openCount", coalesce(sum(cents), 0)::bigint as "openCents",
      count(*) filter (where due_date < ${day}::date)::int as "overdueCount",
      coalesce(sum(cents) filter (where due_date < ${day}::date), 0)::bigint as "overdueCents",
      coalesce(sum(cents) filter (where due_date between ${day}::date and ${day}::date + 30), 0)::bigint as "next30Cents"
    from (${receivables}) r`);
  const [review] = await db.execute(sql`
    select count(*)::int as n from reconciliation.pending_rows r
    where not r.paid and (r.related_entries not like '%,%' or not (
      select count(*) = cardinality(string_to_array(r.related_entries, ','))
        and sum(a.original_amount_cents) = r.original_amount_cents
      from reconciliation.open_receivables a where a.spreadsheet_id = r.spreadsheet_id
        and a.entries_row = any(string_to_array(r.related_entries, ',')::integer[])))`);
  const [ops] = await db.execute(sql`
    select
      (select count(*) from rental_contracts where status = 'active')::int as "activeContracts",
      (select count(*) from rental_contracts where status = 'active' and end_date < ${day}::date)::int as "lateReturns",
      (select coalesce(sum(stock_quantity), 0) from equipments where status = 'active')::int as "totalUnits",
      (select coalesce(sum(i.quantity), 0) from rental_contract_items i
        join rental_contracts c on c.id = i.contract_id where c.status = 'active')::int as "rentedUnits",
      (select count(*) from leads where status = 'active' and stage not in ('Fechado', 'Perdido')
        and follow_up_on <= ${day}::date)::int as "followUps",
      (select count(*) from leads where status = 'active' and stage not in ('Fechado', 'Perdido'))::int as "openLeads",
      (select count(*) from rental_quotes where status = 'sent')::int as "sentQuotes",
      (select coalesce(sum(total_cents), 0) from rental_quotes where status = 'sent')::bigint as "sentQuotesCents"`);
  // Contratos que encerram de hoje até domingo desta semana.
  const ending = await db.execute(sql`
    select c.id, c.contract_number as number, c.customer_id as "customerId",
      coalesce(p.nome, c.customer_name) as customer, c.end_date::text as "endDate",
      coalesce(nullif(p.whatsapp, ''), nullif(p.phone, '')) as phone,
      (select string_agg(i.quantity || '× ' || i.equipment_name, ', ' order by i.id)
         from public.rental_contract_items i where i.contract_id = c.id) as items
    from public.rental_contracts c left join public.customers p on p.id = c.customer_id
    where c.status = 'active'
      and c.end_date between ${day}::date and date_trunc('week', ${day}::date)::date + 6
    order by c.end_date, customer, c.id`);
  const months = await db.execute(sql`
    with m as (
      select to_char(d, 'YYYY-MM') as key, d::date as start
      from generate_series(date_trunc('month', ${day}::date) - interval '5 months',
        date_trunc('month', ${day}::date) + interval '2 months', interval '1 month') d)
    select m.key,
      coalesce((select sum(amount_cents) from financial_transactions t where t.status = 'confirmed' and t.type = 'income'
        and t.movement_date >= m.start and t.movement_date < m.start + interval '1 month'), 0)::bigint as income,
      coalesce((select sum(amount_cents) from financial_transactions t where t.status = 'confirmed' and t.type = 'expense'
        and t.movement_date >= m.start and t.movement_date < m.start + interval '1 month'), 0)::bigint as expense,
      coalesce((select sum(cents) from (${receivables}) r
        where r.due_date >= greatest(m.start, ${day}::date) and r.due_date < m.start + interval '1 month'), 0)::bigint as expected
    from m order by m.key`);
  const n = (row: Record<string, unknown>, key: string) => Number(row[key] ?? 0);
  return json({
    today: day,
    receivables: {
      openCount: n(money, 'openCount'), openCents: n(money, 'openCents'),
      overdueCount: n(money, 'overdueCount'), overdueCents: n(money, 'overdueCents'),
      next30Cents: n(money, 'next30Cents'), reviewCount: n(review, 'n'),
    },
    operations: {
      activeContracts: n(ops, 'activeContracts'), lateReturns: n(ops, 'lateReturns'),
      totalUnits: n(ops, 'totalUnits'), rentedUnits: n(ops, 'rentedUnits'),
      endingSoon: ending.map(row => ({
        id: n(row, 'id'), number: String(row['number']), customer: String(row['customer'] ?? ''),
        customerId: row['customerId'] == null ? null : n(row, 'customerId'), endDate: String(row['endDate']),
        phone: row['phone'] ? String(row['phone']) : null, items: row['items'] ? String(row['items']) : '',
      })),
    },
    sales: {
      openLeads: n(ops, 'openLeads'), followUps: n(ops, 'followUps'),
      sentQuotes: n(ops, 'sentQuotes'), sentQuotesCents: n(ops, 'sentQuotesCents'),
    },
    months: months.map(row => ({ key: String(row['key']), income: n(row, 'income'), expense: n(row, 'expense'), expected: n(row, 'expected') })),
  });
}

async function handleFinancialTransactions(event: HandlerEvent, id?: string, action?: string) {

  if (!id) {
    if (event.httpMethod === 'GET') {
      return json(await listFinancialEntries(event));
    }

    if (event.httpMethod === 'POST') {
      return json(await saveFinancialTransaction(await readJson(event)));
    }
  }

  if (id && action === 'status' && event.httpMethod === 'PATCH') {
    const body = await readJson(event);
    await updateFinancialTransactionStatus(Number(id), normalizeFinancialStatus(body.status));
    return json({ ok: true });
  }

  return json({ error: 'Operação financeira não suportada.' }, 405);
}

async function handleFinancialCategories(event: HandlerEvent, id?: string, action?: string) {

  if (!id) {
    if (event.httpMethod === 'GET') {
      return json(await listFinancialCategories(event));
    }

    if (event.httpMethod === 'POST') {
      return json(await saveFinancialCategory(await readJson(event)));
    }
  }

  if (id && action === 'status' && event.httpMethod === 'PATCH') {
    const body = await readJson(event);
    await updateFinancialCategoryStatus(Number(id), normalizeCatalogStatus(body.status));
    return json({ ok: true });
  }

  if (id && event.httpMethod === 'DELETE') {
    await deleteFinancialCategory(Number(id));
    return json({ ok: true });
  }

  return json({ error: 'Operação de categoria financeira não suportada.' }, 405);
}

async function listCategories(event: HandlerEvent) {
  const includeArchived = booleanQuery(event, 'includeArchived');
  const where = includeArchived ? undefined : eq(categories.status, 'active');
  const rows = await getDb()
    .select()
    .from(categories)
    .where(where)
    .orderBy(categoryCodeOrderSql(), asc(categories.categoryCode), asc(categories.sortOrder), asc(categories.nome));

  return json(rows.map(mapCategoryRow));
}

/** Total cadastrado que provavelmente não é real (ex.: 9.999.999 ou 10.000). */
const SUSPECT_STOCK = 1000;

/**
 * Disponibilidade por equipamento numa data: total menos o que está em obra
 * (contratos ativos vigentes na data) menos o que está em manutenção.
 * Contratos ativos que já passaram do fim sem baixa aparecem à parte.
 */
async function equipmentAvailability(event: HandlerEvent) {
  const db = getDb();
  const [today] = await db.execute(sql`select (now() at time zone 'America/Recife')::date::text as d`);
  const requested = queryValue(event, 'date');
  const day = /^\d{4}-\d{2}-\d{2}$/.test(requested) ? requested : String(today['d']);
  const requestedEnd = queryValue(event, 'end');
  // Com `end`, conta o que está em obra em qualquer dia do período (visão conservadora para orçamento).
  const end = /^\d{4}-\d{2}-\d{2}$/.test(requestedEnd) && requestedEnd >= day ? requestedEnd : day;
  const rows = await db.execute(sql`
    select e.id, e.nome, e.status, e.tracking, coalesce(cat.nome, '') as category, e.stock_quantity::int as total,
      e.maintenance_quantity::int as maintenance, e.asset_value_cents::bigint as "assetCents",
      coalesce(p.daily_price_cents + p.weekly_price_cents + p.fortnightly_price_cents + p.monthly_price_cents, 0)::bigint as "priceSum",
      coalesce(sum(i.quantity) filter (where c.start_date <= ${end}::date and c.end_date >= ${day}::date), 0)::int as "inUse",
      count(distinct c.id) filter (where c.start_date <= ${end}::date and c.end_date >= ${day}::date)::int as "inUseContracts",
      coalesce(sum(i.quantity) filter (where c.end_date < ${String(today['d'])}::date), 0)::int as late,
      count(distinct c.id) filter (where c.end_date < ${String(today['d'])}::date)::int as "lateContracts"
    from public.equipments e
    left join public.categories cat on cat.id = e.category_id
    left join public.equipment_prices p on p.equipment_id = e.id
    left join public.rental_contract_items i on i.equipment_id = e.id
    left join public.rental_contracts c on c.id = i.contract_id and c.status = 'active'
    where e.status = 'active'
    group by e.id, cat.nome, p.daily_price_cents, p.weekly_price_cents, p.fortnightly_price_cents, p.monthly_price_cents
    order by cat.nome nulls last, e.sort_order, e.nome`);
  return {
    date: day, end, today: String(today['d']), suspectStock: SUSPECT_STOCK,
    items: rows.map(r => {
      const total = Number(r['total']), inUse = Number(r['inUse']), maintenance = Number(r['maintenance']);
      return {
        id: Number(r['id']), nome: String(r['nome']), category: String(r['category']), tracking: String(r['tracking']),
        total, maintenance, inUse, inUseContracts: Number(r['inUseContracts']),
        late: Number(r['late']), lateContracts: Number(r['lateContracts']),
        available: total - inUse - maintenance,
        missingPrice: Number(r['priceSum']) === 0, missingAsset: Number(r['assetCents']) === 0,
        suspectTotal: total >= SUSPECT_STOCK || total === 0,
      };
    }),
  };
}

/** Corrige o total e a quantidade em manutenção de um equipamento. */
async function updateEquipmentStock(id: number, input: Record<string, unknown>) {
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw httpError(400, 'Equipamento inválido.');
  const total = Number(input.stockQuantity), maintenance = Number(input.maintenanceQuantity);
  if (![total, maintenance].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 1000000)) {
    throw httpError(400, 'Informe quantidades inteiras entre 0 e 1.000.000.');
  }
  if (maintenance > total) throw httpError(400, 'A manutenção não pode passar do total.');
  const [current] = await getDb().select({ tracking: equipments.tracking }).from(equipments).where(eq(equipments.id, id));
  if (current?.tracking === 'unit') {
    throw httpError(409, 'Este equipamento é controlado por unidade: ajuste as unidades na aba Unidades.');
  }
  const rows = await getDb().update(equipments).set({ stockQuantity: total, maintenanceQuantity: maintenance })
    .where(eq(equipments.id, id)).returning({ id: equipments.id });
  if (!rows.length) throw httpError(404, 'Equipamento não encontrado.');
  return { ok: true };
}

async function listEquipments(event: HandlerEvent) {
  const includeArchived = booleanQuery(event, 'includeArchived');
  const categorySlug = queryValue(event, 'categorySlug');
  const search = queryValue(event, 'search');
  const categoryRows = await loadCategories(includeArchived);
  const categoryById = new Map(categoryRows.map((category) => [category.id, category] as const));
  const selectedCategory = categorySlug
    ? categoryRows.find((category) => category.slug === categorySlug)
    : null;

  if (categorySlug && !selectedCategory) {
    return json([]);
  }

  const filters: SQL[] = [];

  if (!includeArchived) {
    filters.push(eq(equipments.status, 'active'));
  }

  if (selectedCategory) {
    filters.push(eq(equipments.categoryId, selectedCategory.id));
  }

  if (search) {
    const searchFilters: SQL[] = [
      ilike(equipments.equipmentCode, `%${search}%`),
      ilike(equipments.nome, `%${search}%`),
      ilike(equipments.technicalName, `%${search}%`),
      ilike(equipments.slug, `%${search}%`),
    ];
    const internalCodeSearch = parseInternalCodeSearch(search);

    if (internalCodeSearch) {
      const matchingCategories = categoryRows.filter(
        (category) => category.categoryCode === internalCodeSearch.categoryCode
      );

      if (matchingCategories.length) {
        const categoryIds = matchingCategories.map((category) => category.id);

        if (internalCodeSearch.equipmentCode) {
          searchFilters.push(
            and(
              inArray(equipments.categoryId, categoryIds),
              eq(equipments.equipmentCode, internalCodeSearch.equipmentCode)
            ) as SQL
          );
        } else {
          searchFilters.push(inArray(equipments.categoryId, categoryIds) as SQL);
        }
      }
    }

    filters.push(or(...searchFilters) as SQL);
  }

  const equipmentRows = await getDb()
    .select()
    .from(equipments)
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(equipments.createdAt), desc(equipments.id));
  const pricesByEquipmentId = await loadPricesByEquipmentId(equipmentRows.map((item) => item.id));

  return json(
    equipmentRows
      .map((row) => mapEquipmentRow(row, categoryById.get(row.categoryId), pricesByEquipmentId.get(row.id)))
      .filter(Boolean)
  );
}

async function saveEquipment(input: Record<string, unknown>) {
  const db = getDb();
  const id = optionalNumber(input.id);
  const requestedSlug = textInput(input.slug);
  const slug = id ? requestedSlug : await resolveAvailableEquipmentSlug(requestedSlug);
  const payload = {
    categoryId: numberInput(input.categoryId),
    nome: textInput(input.nome),
    technicalName: textInput(input.nomeTecnico),
    slug,
    avatar: nullableTextInput(input.avatar),
    video: nullableTextInput(input.video),
    descricao: textInput(input.descricao),
    aplicacao: textInput(input.aplicacao),
    tipoDeServico: textInput(input.tipoDeServico),
    periodoDeLocacao: textInput(input.periodoDeLocacao),
    diferenciais: textInput(input.diferenciais),
    equipmentCode: textInput(input.codigo),
    assetValueCents: centsInput(input.assetValueCents),
    totalInvestedCents: centsInput(input.totalInvestedCents),
    notes: textInput(input.notes),
    stockQuantity: stockInput(input.stockQuantity),
    status: normalizeCatalogStatus(input.status),
    sortOrder: numberInput(input.sortOrder, 0),
  };
  const prices = priceInput(input.precos);

  const saved = await db.transaction(async (tx) => {
    const [equipment] = id
      ? await tx.update(equipments).set(payload).where(eq(equipments.id, id)).returning()
      : await tx.insert(equipments).values(payload).returning();

    if (!equipment) {
      throw httpError(500, 'Não foi possível salvar o equipamento.');
    }

    await tx
      .insert(equipmentPrices)
      .values({
        equipmentId: equipment.id,
        ...prices,
        currency: 'BRL',
      })
      .onConflictDoUpdate({
        target: equipmentPrices.equipmentId,
        set: {
          ...prices,
          currency: 'BRL',
        },
      });

    await renumberActiveEquipmentCodes(tx);

    return equipment;
  });

  const [equipment] = await db.select().from(equipments).where(eq(equipments.id, saved.id));

  if (!equipment) {
    throw httpError(500, 'Não foi possível recarregar o equipamento salvo.');
  }

  const [category] = await db.select().from(categories).where(eq(categories.id, equipment.categoryId));
  return mapEquipmentRow(equipment, category, prices);
}

async function updateEquipmentStatus(id: number, status: CatalogStatus) {
  await getDb().transaction(async (tx) => {
    await tx.update(equipments).set({ status }).where(eq(equipments.id, id));
    await renumberActiveEquipmentCodes(tx);
  });
}

async function renumberActiveEquipmentCodes(executor: { execute: (query: SQL) => Promise<unknown> }) {
  await executor.execute(sql`
    with ranked as (
      select
        e.id,
        lpad(row_number() over (
          partition by e.category_id
          order by
            lower(translate(
              coalesce(e.nome, ''),
              'ÁÀÂÃÄÅÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäåéèêëíìîïóòôõöúùûüçñ',
              'AAAAAAEEEEIIIIOOOOOUUUUCNaaaaaaeeeeiiiiooooouuuucn'
            )),
            lower(coalesce(e.nome, '')),
            e.id
        )::text, 3, '0') as equipment_code,
        row_number() over (
          partition by e.category_id
          order by
            lower(translate(
              coalesce(e.nome, ''),
              'ÁÀÂÃÄÅÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäåéèêëíìîïóòôõöúùûüçñ',
              'AAAAAAEEEEIIIIOOOOOUUUUCNaaaaaaeeeeiiiiooooouuuucn'
            )),
            lower(coalesce(e.nome, '')),
            e.id
        ) as sort_order
      from public.equipments e
      where e.status = 'active'
    )
    update public.equipments e
    set
      equipment_code = ranked.equipment_code,
      sort_order = ranked.sort_order,
      updated_at = now()
    from ranked
    where e.id = ranked.id
      and (
        e.equipment_code is distinct from ranked.equipment_code
        or e.sort_order is distinct from ranked.sort_order
      )
  `);
}

async function listCustomers(event: HandlerEvent) {
  // Filtros fixos vão como SQL literal: sem parâmetros, o postgres.js não precisa
  // descrever a consulta antes (uma ida e volta a menos até o banco).
  const filters = booleanQuery(event, 'includeArchived') ? [] : [sql`${customers.status} = 'active'`];
  const people = booleanQuery(event, 'people');
  if (!people) filters.push(sql`${customers.isCustomer}`);
  const [rows, contacts, stats] = await Promise.all([
    getDb()
      .select()
      .from(customers)
      .where(filters.length ? and(...filters) : undefined)
      .orderBy(desc(customers.createdAt), desc(customers.id)),
    getDb().execute(sql`select id,person_id,name from public.person_contacts order by name`),
    people ? Promise.resolve(new Map<number, CustomerStats>()) : customerStats(),
  ]);
  const grouped = new Map<number, {id:number; name:string}[]>();
  for (const c of contacts) {
    const key = Number(c.person_id);
    const list = grouped.get(key) ?? [];
    list.push({id:Number(c.id),name:String(c.name)});
    grouped.set(key,list);
  }
  return rows.map(row => ({...mapCustomerRow(row), contacts: grouped.get(row.id) ?? [], ...stats.get(row.id)}));
}

interface CustomerStats {
  lastContractOn: string | null;
  contractCount: number;
  activeContracts: number;
  openCents: number;
  overdueCents: number;
  situation: 'ativo' | 'inativo' | 'sem-contrato';
}

/** Resumo comercial por cliente: contratos, situação e parcelas em aberto. */
async function customerStats() {
  const day = sql`(now() at time zone 'America/Recife')::date`;
  const rows = await getDb().execute(sql`
    with c as (
      select customer_id, count(*)::int as n, max(start_date)::text as last_on,
        count(*) filter (where status = 'active' and end_date >= ${day}::date)::int as active_now,
        bool_or(start_date >= ${day}::date - 90 or (status = 'active' and end_date >= ${day}::date)) as recent
      from public.rental_contracts where status not in ('cancelled', 'draft') and customer_id is not null
      group by customer_id),
    r as (
      select customer_id, sum(original_amount_cents)::bigint as open_cents,
        coalesce(sum(original_amount_cents) filter (where due_date < ${day}::date), 0)::bigint as overdue_cents
      from reconciliation.open_receivables where not paid and customer_id is not null group by customer_id)
    select coalesce(c.customer_id, r.customer_id) as id, c.n, c.last_on, c.active_now, c.recent,
      r.open_cents, r.overdue_cents
    from c full join r on r.customer_id = c.customer_id`);
  const stats = new Map<number, CustomerStats>();
  for (const row of rows) {
    const count = Number(row['n'] ?? 0);
    stats.set(Number(row['id']), {
      lastContractOn: row['last_on'] ? String(row['last_on']) : null,
      contractCount: count,
      activeContracts: Number(row['active_now'] ?? 0),
      openCents: Number(row['open_cents'] ?? 0),
      overdueCents: Number(row['overdue_cents'] ?? 0),
      situation: !count ? 'sem-contrato' : row['recent'] ? 'ativo' : 'inativo',
    });
  }
  return stats;
}

/** Ficha do cliente: cadastro, resumo e eventos (leads, orçamentos, contratos, cobranças). */
async function customerTimeline(id: number) {
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw httpError(400, 'Cliente inválido.');
  const db = getDb();
  const [row] = await db.select().from(customers).where(eq(customers.id, id));
  if (!row) throw httpError(404, 'Cliente não encontrado.');
  const contacts = await db.execute(sql`select id, name from public.person_contacts where person_id = ${id} order by name`);
  const stats = (await customerStats()).get(id);
  const [totals] = await db.execute(sql`
    select coalesce(sum(total_cents), 0)::bigint as "rentedCents", min(start_date)::text as "firstContractOn"
    from public.rental_contracts where customer_id = ${id} and status not in ('cancelled', 'draft')`);
  const events = await db.execute(sql`
    select * from (
      select 'lead' as kind, l.id, coalesce(l.attended_on, l.created_at::date)::text as date,
        l.stage as status, null::bigint as cents, null::text as number, null::text as until,
        concat_ws(' · ', nullif(l.interest_category_name, ''), nullif(l.origin, ''),
          nullif(l.contact_name, ''), nullif(l.loss_reason, '')) as detail
      from public.leads l where l.customer_id = ${id}
      union all
      select 'quote', q.id, q.created_at::date::text, q.status, q.total_cents::bigint, q.quote_number::text,
        q.valid_until::text, nullif(q.worksite_address, '')
      from public.rental_quotes q where q.customer_id = ${id}
      union all
      select 'contract', c.id, c.start_date::text, c.status, c.total_cents::bigint, c.contract_number::text,
        c.end_date::text, nullif(coalesce(nullif(c.worksite_address, ''), c.delivery_address), '')
      from public.rental_contracts c where c.customer_id = ${id}
      union all
      select 'charge', p.id, coalesce(p.paid_at::date, p.due_date)::text, p.status,
        coalesce(p.paid_amount_cents, p.amount_cents)::bigint, c.contract_number::text, p.due_date::text,
        nullif(p.invoice_number, '')
      from public.invoice_pix_charges p join public.rental_contracts c on c.id = p.contract_id
      where c.customer_id = ${id}
      union all
      select 'receivable', a.id, a.due_date::text, case when a.paid then 'paid' else 'open' end,
        a.original_amount_cents::bigint, a.contract_number::text, a.due_date::text, null
      from reconciliation.open_receivables a where a.customer_id = ${id}
    ) e order by date desc nulls last, kind, id desc`);
  const links = await personLinks(id);
  return {
    links,
    customer: { ...mapCustomerRow(row), contacts: contacts.map(c => ({ id: Number(c['id']), name: String(c['name']) })), ...stats },
    rentedCents: Number(totals?.['rentedCents'] ?? 0),
    firstContractOn: totals?.['firstContractOn'] ? String(totals['firstContractOn']) : null,
    events: events.map(e => ({
      kind: String(e['kind']), id: Number(e['id']), date: e['date'] ? String(e['date']) : null,
      status: String(e['status'] ?? ''), cents: e['cents'] == null ? null : Number(e['cents']),
      number: e['number'] ? String(e['number']) : null, until: e['until'] ? String(e['until']) : null,
      detail: e['detail'] ? String(e['detail']) : '',
    })),
  };
}

function personId(value: unknown) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw httpError(400, 'Cadastro inválido.');
  return id;
}

/** Vínculos PF–PJ vistos do lado do cadastro `id` (empresas dele, ou pessoas da empresa). */
async function personLinks(id: number) {
  const rows = await getDb().execute(sql`
    select o.id, o.nome, o.person_type as "personType", o.is_customer as "isCustomer",
      coalesce(nullif(o.whatsapp, ''), nullif(o.phone, '')) as phone, l.role
    from public.person_links l
    join public.customers o on o.id = case when l.company_id = ${id} then l.person_id else l.company_id end
    where ${id} in (l.company_id, l.person_id)
    order by o.nome`);
  return rows.map(r => ({
    id: Number(r['id']), nome: String(r['nome']), personType: r['personType'] ? String(r['personType']) : null,
    isCustomer: Boolean(r['isCustomer']), phone: r['phone'] ? String(r['phone']) : null, role: String(r['role'] ?? ''),
  }));
}

async function savePersonLink(id: number, input: Record<string, unknown>) {
  const self = personId(id), other = personId(input.otherId);
  if (self === other) throw httpError(400, 'Escolha outro cadastro.');
  const role = String(input.role ?? '').trim().slice(0, 60);
  const people = await getDb().execute(sql`select id, person_type from public.customers where id in (${self}, ${other})`);
  if (people.length !== 2) throw httpError(404, 'Cadastro não encontrado.');
  const type = (pid: number) => people.find(p => Number(p['id']) === pid)?.['person_type'];
  const [company, person] = type(self) === 'PJ' ? [self, other] : [other, self];
  if (type(company) !== 'PJ') throw httpError(400, 'Um dos cadastros precisa ser pessoa jurídica.');
  if (type(person) === 'PJ') throw httpError(400, 'Vincule uma pessoa física (ou a identificar) a uma empresa.');
  await getDb().execute(sql`
    insert into public.person_links(company_id, person_id, role) values (${company}, ${person}, ${role})
    on conflict (company_id, person_id) do update set role = excluded.role`);
  return personLinks(self);
}

async function deletePersonLink(id: number, other: number) {
  const self = personId(id), them = personId(other);
  await getDb().execute(sql`
    delete from public.person_links
    where (company_id = ${self} and person_id = ${them}) or (company_id = ${them} and person_id = ${self})`);
  return personLinks(self);
}

function documentType(document: string) {
  const size = document.replace(/[.\s/-]/g, '').length;
  return size === 11 ? 'PF' : size === 14 ? 'PJ' : null;
}

function personTypeInput(input: Record<string, unknown>) {
  const type = textInput(input.personType);
  const inferred = documentType(textInput(input.document));
  if (type && (type !== 'PF' && type !== 'PJ' || inferred && inferred !== type)) {
    throw httpError(400, 'O tipo de pessoa não corresponde ao CPF/CNPJ.');
  }
  return type || (input.personType === undefined ? undefined : null);
}

async function saveCustomer(input: Record<string, unknown>) {
  const id = optionalNumber(input.id);
  const payload = {
    personType: personTypeInput(input),
    nome: textInput(input.nome),
    document: textInput(input.document),
    email: textInput(input.email).toLowerCase(),
    phone: textInput(input.phone),
    whatsapp: textInput(input.whatsapp),
    zipCode: textInput(input.zipCode),
    address: textInput(input.address),
    city: textInput(input.city),
    state: textInput(input.state).toUpperCase(),
    notes: textInput(input.notes),
    status: normalizeCatalogStatus(input.status),
    // Cadastro feito ou revisado na tela Clientes é cliente, mesmo que a
    // pessoa tenha nascido como prospect num atendimento.
    isCustomer: true,
  };
  const [row] = id
    ? await getDb().update(customers).set(payload).where(eq(customers.id, id)).returning()
    : await getDb().insert(customers).values(payload).returning();

  if (!row) {
    throw httpError(500, 'Não foi possível salvar o cliente.');
  }

  return mapCustomerRow(row);
}

async function updateCustomerStatus(id: number, status: CatalogStatus) {
  await getDb().update(customers).set({ status }).where(eq(customers.id, id));
}

async function listLeads(event: HandlerEvent) {
  // Literal em vez de parâmetro e as duas consultas juntas: uma ida e volta ao banco.
  const filters = booleanQuery(event, 'includeArchived') ? [] : [sql`${leads.status} = 'active'`];
  const [rows, docs] = await Promise.all([getDb()
    .select({lead: leads, person: customers, ownerName: staffUsers.nome,
      equipmentName: sql<string | null>`coalesce((select string_agg(e.nome, ', ' order by e.nome) from public.equipments e where e.id = any(${leads.equipmentIds})), ${equipments.nome})`,
      history: leadImportHistory,
      confirmedQuote: rentalQuotes.quoteNumber, confirmedContract: rentalContracts.contractNumber})
    .from(leads)
    .leftJoin(staffUsers, eq(leads.ownerId, staffUsers.id))
    .leftJoin(customers, eq(leads.customerId, customers.id))
    .leftJoin(equipments, eq(leads.equipmentId, equipments.id))
    .leftJoin(leadImportHistory, eq(leads.id, leadImportHistory.leadId))
    .leftJoin(rentalQuotes, eq(rentalQuotes.id, leadImportHistory.confirmedQuoteId))
    .leftJoin(rentalContracts, eq(rentalContracts.id, leadImportHistory.confirmedContractId))
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(leads.createdAt), desc(leads.id)),
  getDb().select({leadId: rentalQuotes.leadId, quoteId: rentalQuotes.id, quoteNumber: rentalQuotes.quoteNumber,
    totalCents: rentalQuotes.totalCents, quoteStatus: rentalQuotes.status, validUntil: rentalQuotes.validUntil,
    fromSite: sql<boolean>`${rentalQuotes.publicToken} is not null`, contractNumber: rentalContracts.contractNumber})
    .from(rentalQuotes).leftJoin(rentalContracts, eq(rentalContracts.sourceQuoteId, rentalQuotes.id))
    .where(isNotNull(rentalQuotes.leadId)).orderBy(desc(rentalQuotes.id), desc(rentalContracts.id))]);
  const grouped = new Map<number, typeof docs>();
  for (const doc of docs) {
    if (!doc.leadId) continue;
    const group = grouped.get(doc.leadId) ?? [];
    group.push(doc);
    grouped.set(doc.leadId, group);
  }
  return rows.map(({lead, person, ownerName, equipmentName, history, confirmedQuote, confirmedContract}) => ({
    ...mapLeadRow(lead), ownerName, equipmentName, history: history && {...history, confirmedQuote, confirmedContract},
    ...(person && {nome:person.nome, document:person.document, isCustomer:person.isCustomer,
      personType:person.personType ?? documentType(person.document)}),
    documents: grouped.get(lead.id) ?? []}));
}

function crmFields(input: Record<string, unknown>) {
  const stage = input.stage;
  if (stage === undefined) return {};
  if (!isLeadStage(stage)) throw httpError(400, 'Etapa do funil inválida.');
  const terminal = isClosedLead(stage);
  const reason = textInput(input.lossReason);
  if (stage === 'Perdido' && (reason ? !LEAD_LOSS_REASONS.includes(reason) : input.expectedStage !== 'Perdido')) {
    throw httpError(400, 'Selecione o motivo da perda.');
  }
  const date = (value: unknown) => {
    const text = textInput(value);
    if (!text) return null;
    const parsed = new Date(text + 'T12:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0,10) !== text)
      throw httpError(400, 'Data do funil inválida.');
    return text;
  };
  const followUpOn = terminal ? null : date(input.followUpOn);
  if (!terminal && !followUpOn) throw httpError(400, 'Agende a data do próximo retorno.');
  return {
    stage,
    closedOn: terminal ? date(input.closedOn) ?? (stage === input.expectedStage
      ? undefined : sql`(now() at time zone 'America/Recife')::date`) : null,
    followUpOn,
    lossReason: stage === 'Perdido' ? reason : '',
  };
}

const STALE_LEAD_DAYS = 60;

/** Indicadores do comercial: conversão por origem, motivos de perda, tempo até fechar e meses. */
async function leadReport() {
  const db = getDb();
  const origins = await db.execute(sql`
    select origin, count(*)::int as total,
      count(*) filter (where stage = 'Fechado')::int as won,
      count(*) filter (where stage = 'Perdido')::int as lost,
      count(*) filter (where stage not in ('Fechado', 'Perdido'))::int as open
    from public.leads where status = 'active' group by origin order by total desc`);
  const reasons = await db.execute(sql`
    select coalesce(nullif(loss_reason, ''), 'Sem motivo') as reason, count(*)::int as n
    from public.leads where status = 'active' and stage = 'Perdido' group by 1 order by n desc`);
  const [time] = await db.execute(sql`
    select
      percentile_cont(0.5) within group (order by d) filter (where stage = 'Fechado') as "wonMedian",
      avg(d) filter (where stage = 'Fechado') as "wonAvg",
      percentile_cont(0.5) within group (order by d) filter (where stage = 'Perdido') as "lostMedian",
      count(*) filter (where stage = 'Fechado')::int as "wonCount"
    from (select stage, greatest(closed_on - coalesce(attended_on, created_at::date), 0) as d
          from public.leads where status = 'active' and stage in ('Fechado', 'Perdido') and closed_on is not null) t`);
  const months = await db.execute(sql`
    with m as (select to_char(d, 'YYYY-MM') as key from generate_series(
      date_trunc('month', (now() at time zone 'America/Recife')::date) - interval '11 months',
      date_trunc('month', (now() at time zone 'America/Recife')::date), interval '1 month') d)
    select m.key,
      (select count(*) from public.leads l where l.status = 'active'
        and to_char(coalesce(l.attended_on, l.created_at::date), 'YYYY-MM') = m.key)::int as created,
      (select count(*) from public.leads l where l.status = 'active' and l.stage = 'Fechado' and to_char(l.closed_on, 'YYYY-MM') = m.key)::int as won,
      (select count(*) from public.leads l where l.status = 'active' and l.stage = 'Perdido' and to_char(l.closed_on, 'YYYY-MM') = m.key)::int as lost
    from m order by m.key`);
  const num = (v: unknown) => (v == null ? null : Math.round(Number(v)));
  return {
    origins: origins.map(r => ({ origin: String(r['origin']), total: Number(r['total']), won: Number(r['won']), lost: Number(r['lost']), open: Number(r['open']) })),
    lossReasons: reasons.map(r => ({ reason: String(r['reason']), count: Number(r['n']) })),
    timeToClose: { wonMedianDays: num(time?.['wonMedian']), wonAvgDays: num(time?.['wonAvg']), lostMedianDays: num(time?.['lostMedian']), wonCount: Number(time?.['wonCount'] ?? 0) },
    months: months.map(r => ({ key: String(r['key']), created: Number(r['created']), won: Number(r['won']), lost: Number(r['lost']) })),
  };
}

/** Mesma regra da visão "Para hoje": sem retorno, retorno vencido ou parado. */
async function leadAttentionCount() {
  const [row] = await getDb().execute(sql`
    select count(*)::int as n from public.leads
    where status = 'active' and stage not in ('Fechado', 'Perdido')
      and (follow_up_on is null or follow_up_on <= (now() at time zone 'America/Recife')::date)`);
  return Number(row?.['n'] ?? 0);
}

async function saveLead(input: Record<string, unknown>) {
  const id = optionalNumber(input.id);
  const rawGroups = Array.isArray(input.interestCategoryIds) ? input.interestCategoryIds
    : input.interestCategoryId ? [input.interestCategoryId] : [];
  const groupIds = [...new Set(rawGroups.map(value => Number(value)))];
  if (groupIds.some(value => !Number.isSafeInteger(value) || value <= 0 || value > 2147483647)) {
    throw httpError(400, 'Grupo de interesse inválido.');
  }
  const equipmentIds = Array.isArray(input.equipmentIds)
    ? [...new Set(input.equipmentIds.map(value => Number(value)))]
    : input.equipmentId === undefined ? undefined : [optionalNumber(input.equipmentId)].filter((value): value is number => !!value);
  if (equipmentIds?.length) {
    if (equipmentIds.some(value => !Number.isSafeInteger(value) || value <= 0 || value > 2147483647)) {
      throw httpError(400, 'Equipamento inválido.');
    }
    const items = await getDb().select({categoryId: equipments.categoryId}).from(equipments).where(inArray(equipments.id, equipmentIds));
    if (items.length !== equipmentIds.length || (groupIds.length && items.some(item => !groupIds.includes(item.categoryId)))) {
      throw httpError(400, 'Equipamento incompatível com os grupos selecionados.');
    }
    // Sem grupo escolhido, os grupos vêm dos equipamentos.
    if (!groupIds.length) groupIds.push(...new Set(items.map(item => item.categoryId)));
  }
  const groups = groupIds.length
    ? await getDb().select({id: categories.id, nome: categories.nome}).from(categories).where(inArray(categories.id, groupIds))
    : [];
  if (groups.length !== groupIds.length) throw httpError(400, 'Grupo de interesse inválido.');
  const groupNames = groupIds.map(gid => groups.find(g => g.id === gid)!.nome).join(', ');
  const interestCategoryId = groupIds[0] ?? null;

  // Sondagem: basta o nome e um contato. Interesse é opcional.
  if (!id && !input.customerId && ![input.phone, input.whatsapp, input.email].some(v => textInput(v))) {
    throw httpError(400, 'Informe um contato do lead: WhatsApp, telefone ou e-mail.');
  }
  if (input.closedOn && input.attendedOn && textInput(input.closedOn) < textInput(input.attendedOn)) {
    throw httpError(400, 'O fechamento não pode ser anterior ao atendimento.');
  }

  const payload = {
    personType: personTypeInput(input),
    nome: textInput(input.nome),
    document: textInput(input.document),
    email: textInput(input.email).toLowerCase(),
    phone: textInput(input.phone),
    whatsapp: textInput(input.whatsapp),
    zipCode: textInput(input.zipCode),
    address: textInput(input.address),
    city: textInput(input.city),
    state: textInput(input.state).toUpperCase(),
    contactName: input.contactName === undefined ? undefined : textInput(input.contactName),
    contactId: input.contactId === undefined ? undefined : optionalNumber(input.contactId) || null,
    ...crmFields(input),
    attendedOn: input.attendedOn === undefined ? undefined : textInput(input.attendedOn) || null,
    equipmentIds,
    equipmentId: equipmentIds === undefined ? undefined : equipmentIds[0] ?? null,
    ownerId: input.ownerId === undefined ? undefined : optionalNumber(input.ownerId) || null,
    origin: normalizeLeadOrigin(input.origin),
    interestCategoryId,
    interestCategoryIds: groupIds,
    interestCategoryName: groupNames || (id && !interestCategoryId
      ? sql`case when ${leads.interestCategoryId} is null then ${leads.interestCategoryName} else '' end` : ''),
    notes: textInput(input.notes),
    customerId: optionalNumber(input.customerId) || undefined,
    status: normalizeCatalogStatus(input.status),
  };

  if (!payload.nome) {
    throw httpError(400, 'Informe o nome do atendimento.');
  }

  const [row] = id
    ? await getDb().update(leads).set(payload).where(and(eq(leads.id, id),
      isLeadStage(input.expectedStage) ? eq(leads.stage, input.expectedStage) : undefined)).returning()
    : await getDb().insert(leads).values(payload).returning();

  if (!row) {
    throw httpError(409, 'O atendimento mudou. Reabra o cadastro para atualizar os dados.');
  }

  return mapLeadRow(row);
}

/**
 * Encerra como perdidos (motivo "Sem retorno") os atendimentos em aberto sem
 * movimento há mais de 60 dias: retorno, atendimento ou criação antes disso e
 * nenhum retorno agendado para hoje ou depois.
 */
async function closeStaleLeads() {
  const rows = await getDb().execute(sql`
    update public.leads set stage = 'Perdido', loss_reason = 'Sem retorno', follow_up_on = null,
      closed_on = (now() at time zone 'America/Recife')::date
    where status = 'active' and stage not in ('Fechado', 'Perdido')
      and coalesce(follow_up_on, attended_on, created_at::date) < (now() at time zone 'America/Recife')::date - ${STALE_LEAD_DAYS}::int
    returning id`);
  return { closed: rows.length };
}

async function updateLeadStatus(id: number, status: CatalogStatus) {
  await getDb().update(leads).set({ status }).where(eq(leads.id, id));
}

async function listStaffUsers(event: HandlerEvent) {
  const filters: SQL[] = [];
  const role = queryValue(event, 'role');

  if (!booleanQuery(event, 'includeArchived')) {
    filters.push(eq(staffUsers.status, 'active'));
  }

  if (role) {
    filters.push(eq(staffUsers.role, normalizeStaffUserRole(role)));
  }

  const avatarUrl = sql<string | null>`public.staff_avatar_url(${staffUsers.authUserId}, ${staffUsers.email})`;
  const rows = await getDb()
    .select({ user: staffUsers, avatarUrl })
    .from(staffUsers)
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(staffUsers.createdAt), desc(staffUsers.id));

  return rows.map(({ user, avatarUrl }) => ({ ...mapStaffUserRow(user), avatarUrl: safeAvatarUrl(avatarUrl) }));
}

async function saveStaffUser(input: Record<string, unknown>) {
  const id = optionalNumber(input.id);
  const payload = {
    authUserId: nullableTextInput(input.authUserId),
    nome: textInput(input.nome),
    role: normalizeStaffUserRole(input.role),
    document: textInput(input.document),
    email: textInput(input.email).toLowerCase(),
    phone: textInput(input.phone),
    whatsapp: textInput(input.whatsapp),
    address: textInput(input.address),
    notes: textInput(input.notes),
    status: normalizeCatalogStatus(input.status),
  };
  const [row] = id
    ? await getDb().update(staffUsers).set(payload).where(eq(staffUsers.id, id)).returning()
    : await getDb().insert(staffUsers).values(payload).returning();

  if (!row) {
    throw httpError(500, 'Não foi possível salvar o usuário.');
  }

  return mapStaffUserRow(row);
}

async function updateStaffUserStatus(id: number, status: CatalogStatus) {
  await getDb().update(staffUsers).set({ status }).where(eq(staffUsers.id, id));
}

async function getCompanyProfile() {
  const [row] = await getDb()
    .select(companyProfileColumns)
    .from(companyProfile)
    .where(eq(companyProfile.id, 1));

  if (!row) {
    throw httpError(404, 'Dados da empresa não encontrados.');
  }

  return mapCompanyProfileRow(row);
}

async function saveCompanyProfile(input: Record<string, unknown>) {
  const payload = {
    id: 1,
    legalName: textInput(input.legalName),
    tradeName: textInput(input.tradeName),
    document: textInput(input.document),
    pixKey: textInput(input.pixKey),
    email: textInput(input.email).toLowerCase(),
    phone: textInput(input.phone),
    whatsapp: textInput(input.whatsapp),
    address: textInput(input.address),
    city: textInput(input.city),
    state: textInput(input.state).toUpperCase(),
    zipCode: textInput(input.zipCode),
    instagramLogin: textInput(input.instagramLogin),
    contractTerms: textInput(input.contractTerms),
  };
  const [row] = await getDb()
    .insert(companyProfile)
    .values(payload)
    .onConflictDoUpdate({
      target: companyProfile.id,
      set: payload,
    })
    .returning(companyProfileColumns);

  if (!row) {
    throw httpError(500, 'Não foi possível salvar os dados da empresa.');
  }

  return mapCompanyProfileRow(row);
}

async function listRentalContracts(event: HandlerEvent) {
  const dateFrom = dateQueryValue(event, 'dateFrom');
  const dateTo = dateQueryValue(event, 'dateTo');
  const dateMode = contractDateModeQuery(event);
  const filters: SQL[] = [];

  if (dateMode === 'start') {
    if (dateFrom) {
      filters.push(sql`${rentalContracts.startDate} >= ${dateFrom}`);
    }

    if (dateTo) {
      filters.push(sql`${rentalContracts.startDate} <= ${dateTo}`);
    }
  } else if (dateMode === 'end') {
    if (dateFrom) {
      filters.push(sql`coalesce(${rentalContracts.endDate}, ${rentalContracts.startDate}) >= ${dateFrom}`);
    }

    if (dateTo) {
      filters.push(sql`coalesce(${rentalContracts.endDate}, ${rentalContracts.startDate}) <= ${dateTo}`);
    }
  } else {
    if (dateFrom) {
      filters.push(sql`coalesce(${rentalContracts.endDate}, ${rentalContracts.startDate}) >= ${dateFrom}`);
    }

    if (dateTo) {
      filters.push(sql`${rentalContracts.startDate} <= ${dateTo}`);
    }
  }

  const contractRows = await getDb()
    .select()
    .from(rentalContracts)
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(rentalContracts.createdAt), desc(rentalContracts.id));
  const itemsByContractId = await loadContractItemsByContractId(
    contractRows.map((contract) => contract.id)
  );

  return contractRows.map((row) => mapContractRow(row, itemsByContractId.get(row.id) ?? []));
}

async function saveRentalContract(input: Record<string, unknown>) {
  const id = optionalNumber(input.id);
  const customer = recordInput(input.customer);
  const seller = recordInput(input.seller);
  const billingPeriod = normalizeBillingPeriod(input.billingPeriod);
  const rentalPeriodCount = periodCountInput(input.rentalPeriodCount);
  const items = arrayInput(input.items).map((item, index) =>
    normalizeContractItem(recordInput(item), index, billingPeriod, rentalPeriodCount)
  );
  const subtotalCents = items.reduce((total, item) => total + item.totalPriceCents, 0);
  const shippingCents = centsInput(input.shippingCents, DEFAULT_SHIPPING_CENTS);
  const discountCents = centsInput(input.discountCents);
  const surchargeCents = centsInput(input.surchargeCents);
  const payload = {
    customerId: numberInput(customer.id),
    customerName: textInput(customer.nome),
    customerDocument: textInput(customer.document),
    customerEmail: textInput(customer.email),
    customerPhone: textInput(customer.whatsapp) || textInput(customer.phone),
    customerAddress: textInput(customer.address),
    customerCity: textInput(customer.city),
    customerState: textInput(customer.state),
    sellerId: numberInput(seller.id),
    sellerName: textInput(seller.nome),
    sellerEmail: textInput(seller.email),
    sellerPhone: textInput(seller.whatsapp) || textInput(seller.phone),
    billingPeriod,
    rentalPeriodCount,
    startDate: textInput(input.startDate),
    endDate: nullableTextInput(input.endDate),
    dueDate: nullableTextInput(input.dueDate) ?? textInput(input.endDate) ?? textInput(input.startDate),
    paymentDate: nullableTextInput(input.paymentDate),
    paymentMethod: normalizeContractPaymentMethod(input.paymentMethod),
    financialStatus: normalizeRentalFinancialStatus(input.financialStatus),
    deliveryAddress: textInput(input.deliveryAddress),
    worksiteAddress: textInput(input.worksiteAddress),
    notes: textInput(input.notes),
    terms: textInput(input.terms),
    subtotalCents,
    shippingCents,
    discountCents,
    surchargeCents,
    totalCents: rentalTotalCents(subtotalCents, shippingCents, discountCents, surchargeCents),
    status: normalizeContractStatus(input.status),
    operationalCode: normalizeOperationalCode(input.operationalCode),
  };

  const saved = await getDb().transaction(async (tx) => {
    const [contract] = id
      ? await tx.update(rentalContracts).set(payload).where(eq(rentalContracts.id, id)).returning()
      : await tx.insert(rentalContracts).values(payload).returning();

    if (!contract) {
      throw httpError(500, 'Não foi possível salvar o contrato.');
    }

    let unitLinks: Record<string, unknown>[] = [];
    if (id) {
      // Os itens são recriados: guarda as unidades indicadas para religar ao item do mesmo equipamento.
      unitLinks = await tx.execute(sql`
        select i.equipment_id as "equipmentId", iu.unit_id as "unitId", iu.out_at::text as "outAt", iu.returned_at::text as "returnedAt"
        from public.rental_contract_item_units iu
        join public.rental_contract_items i on i.id = iu.contract_item_id
        where i.contract_id = ${contract.id}`);
      await tx.delete(rentalContractItems).where(eq(rentalContractItems.contractId, contract.id));
    }

    const savedItems = items.length
      ? await tx
          .insert(rentalContractItems)
          .values(items.map((item) => ({ ...item, contractId: contract.id })))
          .returning()
      : [];

    for (const link of unitLinks) {
      const target = savedItems.find((item) => item.equipmentId === Number(link['equipmentId']));
      // Equipamento retirado do contrato: o vínculo da unidade com este contrato deixa de existir.
      if (!target) continue;
      await tx.execute(sql`
        insert into public.rental_contract_item_units (contract_item_id, unit_id, out_at, returned_at)
        values (${target.id}, ${Number(link['unitId'])}, ${link['outAt'] as string}::timestamptz, ${(link['returnedAt'] as string | null) ?? null}::timestamptz)`);
    }

    return { contract, items: savedItems };
  });

  return mapContractRow(saved.contract, saved.items.map((item) => mapContractItemRow(item)));
}

/** Marca (ou desfaz) a entrega do equipamento ao cliente. */
async function markDelivered(id: number, input: Record<string, unknown>) {
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw httpError(400, 'Contrato inválido.');
  const undo = input.delivered === false;
  const rows = await getDb().execute(sql`
    update public.rental_contracts
    set delivered_at = ${undo ? null : sql`now()`}, updated_at = now(),
      status = case when status = 'draft' and ${!undo} then 'active' else status end
    where id = ${id} and status in ('active', 'draft')
    returning delivered_at::text as "deliveredAt", status`);
  if (!rows.length) throw httpError(409, 'Só dá para registrar entrega de contrato ativo ou em rascunho.');
  return { deliveredAt: rows[0]['deliveredAt'] ? String(rows[0]['deliveredAt']) : null, status: String(rows[0]['status']) };
}

/** Itens do contrato com as unidades (patrimônio) indicadas, ex.: "2× Betoneira (B-01, B-02)". */
const contractItemsWithUnits = sql`(select string_agg(i.quantity || '× ' || i.equipment_name || coalesce(' (' || (
    select string_agg(u.asset_tag, ', ' order by u.asset_tag)
    from public.rental_contract_item_units iu join public.equipment_units u on u.id = iu.unit_id
    where iu.contract_item_id = i.id) || ')', ''), ', ' order by i.id)
  from public.rental_contract_items i where i.contract_id = c.id)`;

/**
 * Tudo o que a operação precisa fazer num dia: entregas, coletas, cobranças e retornos.
 * Valores, cobranças e atendimentos só vão para quem pode vê-los (o operador não vê).
 */
async function operationsToday(event: HandlerEvent, role: GestorRole) {
  const canReadFinance = roleCan(role, 'finance.read');
  const canReadLeads = roleCan(role, 'leads.read');
  const db = getDb();
  const [today] = await db.execute(sql`select (now() at time zone 'America/Recife')::date::text as d`);
  const requested = queryValue(event, 'date');
  const day = /^\d{4}-\d{2}-\d{2}$/.test(requested) ? requested : String(today['d']);
  const contract = (where: ReturnType<typeof sql>) => db.execute(sql`
    select c.id, c.contract_number::text as number, c.customer_id as "customerId",
      coalesce(p.nome, c.customer_name) as customer, c.status, c.start_date::text as "startDate", c.end_date::text as "endDate",
      c.delivered_at::text as "deliveredAt", c.returned_at::text as "returnedAt", c.total_cents::bigint as "totalCents",
      coalesce(nullif(p.whatsapp, ''), nullif(p.phone, ''), nullif(c.customer_phone, '')) as phone,
      nullif(coalesce(nullif(c.worksite_address, ''), c.delivery_address), '') as address,
      ${contractItemsWithUnits} as items,
      prev.contract_number::text as "renewedFrom",
      (select n.contract_number::text from public.rental_contracts n
         where n.customer_id = c.customer_id and n.id <> c.id and n.status <> 'cancelled'
           and (n.renewed_from_id = c.id or (n.renewed_from_id is null and n.start_date between c.end_date and c.end_date + 1))
         order by (n.renewed_from_id = c.id) desc, n.start_date, n.id limit 1) as "nextContract"
    from public.rental_contracts c left join public.customers p on p.id = c.customer_id
      left join public.rental_contracts prev on prev.id = c.renewed_from_id
    where ${where} order by customer, c.id`);
  const [deliveries, pickups, receivables, [counts]] = await Promise.all([
    contract(sql`c.start_date = ${day}::date and c.status in ('active', 'draft')`),
    contract(sql`c.end_date = ${day}::date and (c.status = 'active' or (c.status in ('returned', 'closed') and c.returned_at is not null and c.end_date = ${day}::date))`),
    !canReadFinance ? Promise.resolve([] as Record<string, unknown>[]) : db.execute(sql`
      select a.id, a.contract_number::text as contract, a.customer_id as "customerId", p.nome as customer,
        a.due_date::text as "dueDate", a.original_amount_cents::bigint as cents,
        c.id as "contractId", a.paid, a.paid_on::text as "paidOn", a.paid_cents::bigint as "paidCents",
        a.payment_method as "paymentMethod"
      from reconciliation.open_receivables a left join public.customers p on p.id = a.customer_id
        left join public.rental_contracts c on replace(c.contract_number, '.', '') = replace(a.contract_number, '.', '')
      where a.due_date = ${day}::date and (not a.paid or a.paid_on is not null) order by p.nome, a.id`),
    db.execute(sql`
      select
        (select count(*) from public.rental_contracts where status = 'active' and end_date < ${String(today['d'])}::date)::int as "lateReturns",
        (select count(*) from reconciliation.open_receivables where not paid and due_date < ${String(today['d'])}::date)::int as "overdueCount",
        (select coalesce(sum(original_amount_cents), 0) from reconciliation.open_receivables where not paid and due_date < ${String(today['d'])}::date)::bigint as "overdueCents",
        (select count(*) from public.leads where status = 'active' and stage not in ('Fechado', 'Perdido')
          and (follow_up_on is null or follow_up_on <= ${String(today['d'])}::date))::int as "followUps"`),
  ]);
  const mapContract = (r: Record<string, unknown>) => ({
    id: Number(r['id']), number: String(r['number']), customerId: r['customerId'] == null ? null : Number(r['customerId']),
    customer: String(r['customer'] ?? ''), status: String(r['status']), startDate: String(r['startDate']), endDate: String(r['endDate']),
    deliveredAt: r['deliveredAt'] ? String(r['deliveredAt']) : null, returnedAt: r['returnedAt'] ? String(r['returnedAt']) : null,
    totalCents: canReadFinance ? Number(r['totalCents'] ?? 0) : 0, phone: r['phone'] ? String(r['phone']) : null,
    address: r['address'] ? String(r['address']) : '', items: r['items'] ? String(r['items']) : '',
    renewedFrom: r['renewedFrom'] ? String(r['renewedFrom']) : null,
    nextContract: r['nextContract'] ? String(r['nextContract']) : null,
  });
  return {
    date: day, today: String(today['d']),
    deliveries: deliveries.map(mapContract),
    pickups: pickups.map(mapContract),
    receivables: receivables.map(r => ({
      id: Number(r['id']), contract: String(r['contract'] ?? ''), customerId: r['customerId'] == null ? null : Number(r['customerId']),
      customer: String(r['customer'] ?? ''), dueDate: String(r['dueDate']), cents: Number(r['cents'] ?? 0),
      contractId: r['contractId'] == null ? null : Number(r['contractId']),
      paid: r['paid'] === true, paidOn: r['paidOn'] ? String(r['paidOn']) : null,
      paidCents: r['paidCents'] == null ? null : Number(r['paidCents']),
      paymentMethod: r['paymentMethod'] ? String(r['paymentMethod']) : null,
    })),
    lateReturns: Number(counts['lateReturns']),
    overdueCount: canReadFinance ? Number(counts['overdueCount']) : 0,
    overdueCents: canReadFinance ? Number(counts['overdueCents']) : 0,
    followUps: canReadLeads ? Number(counts['followUps']) : 0,
  };
}

/** Contratos ativos que passaram da data de fim sem baixa (devolução atrasada). */
async function listLateReturns(canReadFinance: boolean) {
  const rows = await getDb().execute(sql`
    select c.id, c.contract_number::text as number, c.customer_id as "customerId",
      coalesce(p.nome, c.customer_name) as customer, c.end_date::text as "endDate",
      ((now() at time zone 'America/Recife')::date - c.end_date)::int as "daysLate",
      c.total_cents::bigint as "totalCents",
      coalesce(nullif(p.whatsapp, ''), nullif(p.phone, ''), nullif(c.customer_phone, '')) as phone,
      nullif(coalesce(nullif(c.worksite_address, ''), c.delivery_address), '') as address,
      ${contractItemsWithUnits} as items,
      (select n.contract_number::text from public.rental_contracts n
         where n.customer_id = c.customer_id and n.id <> c.id and n.status <> 'cancelled' and n.start_date >= c.end_date
         order by n.start_date limit 1) as "laterContract"
    from public.rental_contracts c left join public.customers p on p.id = c.customer_id
    where c.status = 'active' and c.end_date < (now() at time zone 'America/Recife')::date
    order by c.end_date desc, c.id desc`);
  return rows.map(r => ({
    id: Number(r['id']), number: String(r['number']), customerId: r['customerId'] == null ? null : Number(r['customerId']),
    customer: String(r['customer'] ?? ''), endDate: String(r['endDate']), daysLate: Number(r['daysLate']),
    totalCents: canReadFinance ? Number(r['totalCents'] ?? 0) : null, phone: r['phone'] ? String(r['phone']) : null,
    address: r['address'] ? String(r['address']) : '', items: r['items'] ? String(r['items']) : '',
    laterContract: r['laterContract'] ? String(r['laterContract']) : null,
  }));
}

/**
 * Dá baixa em devoluções atrasadas: "returned" = equipamento coletado (SR/C);
 * "renewed" = cliente renovou em outro contrato (CR). Só mexe em contrato ativo vencido.
 */
async function resolveLateReturns(input: Record<string, unknown>) {
  const ids = Array.isArray(input.ids) ? [...new Set(input.ids.map(Number))] : [];
  if (!ids.length || ids.length > 1000 || ids.some(v => !Number.isSafeInteger(v) || v <= 0 || v > 2147483647)) {
    throw httpError(400, 'Selecione os contratos.');
  }
  const outcome = input.outcome === 'renewed' ? 'renewed' : input.outcome === 'returned' ? 'returned' : null;
  if (!outcome) throw httpError(400, 'Informe se foi coletado ou renovado.');
  const [status, code] = outcome === 'returned' ? ['returned', 'SR/C'] : ['closed', 'CR'];
  const rows = await getDb().execute(sql`
    update public.rental_contracts
    set status = ${status}, operational_code = ${code}, updated_at = now(),
      returned_at = case when ${status} = 'returned' then now() else returned_at end
    where id in (${sql.join(ids.map(v => sql`${v}`), sql`, `)})
      and status = 'active' and end_date <= (now() at time zone 'America/Recife')::date
    returning id`);
  return { updated: rows.length };
}

async function updateRentalContractStatus(id: number, status: RentalContractStatus) {
  if (!Number.isFinite(id) || id <= 0) {
    throw httpError(400, 'Contrato inválido.');
  }

  const [row] = await getDb()
    .update(rentalContracts)
    .set({ status, updatedAt: new Date().toISOString() })
    .where(eq(rentalContracts.id, id))
    .returning({ id: rentalContracts.id });

  if (!row) {
    throw httpError(404, 'Contrato não encontrado.');
  }
}

async function listInvoiceCharges(event: HandlerEvent) {
  const status = optionalInvoiceChargeStatus(queryValue(event, 'status'));
  const contractId = optionalNumber(queryValue(event, 'contractId'));
  const filters: SQL[] = [];

  if (status) {
    filters.push(eq(invoicePixCharges.status, status));
  }

  if (contractId) {
    filters.push(eq(invoicePixCharges.contractId, contractId));
  }

  const chargeRows = await getDb()
    .select()
    .from(invoicePixCharges)
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(invoicePixCharges.createdAt), desc(invoicePixCharges.id));
  const contractsById = await loadContractsById(chargeRows.map((charge) => charge.contractId));

  return chargeRows.map((row) => mapInvoiceChargeRow(row, contractsById.get(row.contractId)));
}

function canIssueInvoicePix(contract: Pick<RentalContractRow, 'status' | 'financialStatus' | 'totalCents'>) {
  return contract.status !== 'cancelled' &&
    !['paid', 'partial', 'cancelled'].includes(contract.financialStatus) &&
    contract.totalCents > 0;
}

function openInvoiceChargeFilter(contractId: number) {
  return and(eq(invoicePixCharges.contractId, contractId), inArray(invoicePixCharges.status, ['pending', 'review']));
}

async function createInvoiceCharge(input: Record<string, unknown>) {
  if (new URL(getSupabaseConfig().supabaseUrl).hostname === '127.0.0.1') {
    throw httpError(403, 'Emissão de PIX desativada na prévia local.');
  }
  const contractId = numberInput(input.contractId);
  const dueDate = requiredDateInput(input.dueDate, 'Informe a data de vencimento.');
  const additionalInfo = textInput(input.additionalInfo);
  const company = await getCompanyProfile();
  const { row, contract, qrCodeDataUrl } = await getDb().transaction(async (tx) => {
    // Serialize PIX issuance for this contract, including requests from different tabs.
    const [contract] = await tx.select().from(rentalContracts)
      .where(eq(rentalContracts.id, contractId)).for('update');
    if (!contract) throw httpError(404, 'Contrato não encontrado.');
    if (!canIssueInvoicePix(contract)) {
      throw httpError(409, 'Este contrato não está disponível para uma nova cobrança PIX.');
    }

    const [existing] = await tx.select().from(invoicePixCharges)
      .where(openInvoiceChargeFilter(contractId))
      .orderBy(desc(invoicePixCharges.id))
      .limit(1);
    if (existing) {
      if (existing.status === 'review') {
        throw httpError(409, 'O recebimento deste PIX está em análise.');
      }
      if (existing.amountCents !== contract.totalCents) {
        throw httpError(409, 'O valor do contrato mudou e já há um PIX em aberto. Revise a cobrança em Recebimentos.');
      }

      return { row: existing, contract, qrCodeDataUrl: await buildQrCodeDataUrl(existing.brcode) };
    }

    const pixKey = company.pixKey || company.document || '';
    if (!pixKey) {
      throw httpError(400, 'Cadastre a chave PIX em Configurações antes de gerar fatura PIX.');
    }

    const pix = await buildInvoicePixCharge({
      contractNumber: contract.contractNumber,
      amountCents: contract.totalCents,
      pixKey,
      receiverName: company.legalName,
      receiverCity: company.city || 'Caruaru',
      description: `FAT ${contract.contractNumber}`,
    });

    const [charge] = await tx
      .insert(invoicePixCharges)
      .values({
        contractId: contract.id,
        invoiceNumber: `FAT-${contract.contractNumber}`,
        txid: pix.txid,
        brcode: pix.brcode,
        pixKey,
        receiverName: pix.receiverName,
        receiverCity: pix.receiverCity,
        amountCents: contract.totalCents,
        dueDate,
        additionalInfo,
        status: 'pending',
      })
      .returning();

    await tx
      .update(rentalContracts)
      .set({
        dueDate,
        paymentMethod: 'pix',
        updatedAt: new Date().toISOString(),
      })
      .where(eq(rentalContracts.id, contract.id));

    if (!charge) throw httpError(500, 'Não foi possível criar a cobrança PIX.');
    return { row: charge, contract, qrCodeDataUrl: pix.qrCodeDataUrl };
  });

  return mapInvoiceChargeRow(row, mapContractRow(contract, []), qrCodeDataUrl);
}

async function confirmInvoiceCharge(id: number, input: Record<string, unknown>) {
  if (!Number.isFinite(id) || id <= 0) {
    throw httpError(400, 'Recebimento inválido.');
  }

  const [charge] = await getDb().select().from(invoicePixCharges).where(eq(invoicePixCharges.id, id));

  if (!charge) {
    throw httpError(404, 'Cobrança PIX não encontrada.');
  }

  const rawPaymentMethod = textInput(input.paymentMethod);
  const paymentMethod = rawPaymentMethod
    ? normalizeContractPaymentMethod(rawPaymentMethod)
    : 'pix';
  const rawEndToEndId = textInput(input.endToEndId);
  let parsedEndToEndId: ReturnType<typeof parsePixReceiptEndToEndId> | null = null;

  if (rawEndToEndId) {
    try {
      parsedEndToEndId = parsePixReceiptEndToEndId(rawEndToEndId);
    } catch (error) {
      throw httpError(400, error instanceof Error ? error.message : 'EndToEndId inválido.');
    }
  }

  const paidAmountCents = centsInput(input.paidAmountCents, charge.amountCents);
  const paidAt = datetimeInput(input.paidAt);
  let nextStatus: InvoicePixChargeStatus = 'paid';
  let riskScore = 0;
  let riskBand = parsedEndToEndId ? 'low' : 'manual';
  let riskVerdict = 'approved';
  let riskSignals: unknown[] = [];
  let riskEvidences: unknown[] = [
    { type: 'payment_method', value: paymentMethod },
    { type: 'confirmation_channel', value: 'manual' },
  ];

  if (parsedEndToEndId) {
    const knownRows = await getDb()
      .select({ endToEndId: invoicePixCharges.endToEndId })
      .from(invoicePixCharges)
      .where(sql`${invoicePixCharges.endToEndId} <> '' and ${invoicePixCharges.id} <> ${charge.id}`);
    const risk = analyzePixReceiptRisk({
      txid: charge.txid,
      endToEndId: parsedEndToEndId.endToEndId,
      expectedAmountCents: charge.amountCents,
      paidAmountCents,
      paidAt,
      chargeCreatedAt: charge.createdAt,
      payerIspb: parsedEndToEndId.ispb,
      pixKey: charge.pixKey,
      knownEndToEndIds: knownRows.map((row) => row.endToEndId),
      channel: 'manual',
    });
    nextStatus = invoiceChargeStatusAfterRisk(risk.verdict, charge.amountCents, paidAmountCents);
    riskScore = risk.score;
    riskBand = risk.band;
    riskVerdict = risk.verdict;
    riskSignals = risk.signals;
    riskEvidences = [...risk.evidences, { type: 'payment_method', value: paymentMethod }];
  }

  const [row] = await getDb().transaction(async (tx) => {
    const [updatedCharge] = await tx
      .update(invoicePixCharges)
      .set({
        status: nextStatus,
        endToEndId: parsedEndToEndId?.endToEndId ?? '',
        paidAmountCents,
        paidAt,
        payerIspb: parsedEndToEndId?.ispb ?? '',
        payerBankName: parsedEndToEndId?.bankName ?? '',
        payerName: textInput(input.payerName),
        payerDocument: textInput(input.payerDocument),
        riskScore,
        riskBand,
        riskVerdict,
        riskSignals,
        riskEvidences,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(invoicePixCharges.id, id))
      .returning();

    if (updatedCharge && nextStatus === 'paid') {
      await tx
        .update(rentalContracts)
        .set({
          paymentDate: paidAt.slice(0, 10),
          paymentMethod,
          financialStatus: 'paid',
          updatedAt: new Date().toISOString(),
        })
        .where(eq(rentalContracts.id, updatedCharge.contractId));
    }

    return updatedCharge ? [updatedCharge] : [];
  });

  if (!row) {
    throw httpError(500, 'Não foi possível confirmar o recebimento.');
  }

  const contractsById = await loadContractsById([row.contractId]);
  return mapInvoiceChargeRow(row, contractsById.get(row.contractId));
}

async function listFinancialCategories(event: HandlerEvent) {
  const type = optionalFinancialType(queryValue(event, 'type'));
  const includeArchived = queryValue(event, 'includeArchived') === '1';
  const filters: SQL[] = [];

  if (type) {
    filters.push(eq(financialTransactionCategories.type, type));
  }

  if (!includeArchived) {
    filters.push(eq(financialTransactionCategories.status, 'active'));
  }

  const rows = await getDb()
    .select()
    .from(financialTransactionCategories)
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(
      asc(financialTransactionCategories.type),
      asc(financialTransactionCategories.expenseKind),
      asc(financialTransactionCategories.sortOrder),
      asc(financialTransactionCategories.name)
    );

  return rows.map(mapFinancialCategoryRow);
}

async function saveFinancialCategory(input: Record<string, unknown>) {
  const id = optionalNumber(input.id);
  const type = normalizeFinancialType(input.type);
  const name = textInput(input.name);
  const payload = {
    type,
    name,
    expenseKind: type === 'expense' ? normalizeFinancialExpenseKind(input.expenseKind) : null,
    status: normalizeCatalogStatus(input.status),
    sortOrder: Math.trunc(numberInput(input.sortOrder)),
    updatedAt: new Date().toISOString(),
  };

  if (!payload.name) {
    throw httpError(400, 'Informe o nome da categoria.');
  }

  const [row] = id
    ? await getDb()
        .update(financialTransactionCategories)
        .set(payload)
        .where(eq(financialTransactionCategories.id, id))
        .returning()
    : await getDb()
        .insert(financialTransactionCategories)
        .values({ ...payload, createdAt: new Date().toISOString() })
        .returning();

  if (!row) {
    throw httpError(500, 'Não foi possível salvar a categoria financeira.');
  }

  return mapFinancialCategoryRow(row);
}

async function updateFinancialCategoryStatus(id: number, status: CatalogStatus) {
  await getDb()
    .update(financialTransactionCategories)
    .set({ status, updatedAt: new Date().toISOString() })
    .where(eq(financialTransactionCategories.id, id));
}

async function deleteFinancialCategory(id: number) {
  await getDb()
    .delete(financialTransactionCategories)
    .where(eq(financialTransactionCategories.id, id));
}

async function listFinancialEntries(event: HandlerEvent) {
  const type = optionalFinancialType(queryValue(event, 'type'));
  const status = optionalFinancialStatus(queryValue(event, 'status'));
  const dateFrom = dateQueryValue(event, 'dateFrom');
  const dateTo = dateQueryValue(event, 'dateTo');
  const manualFilters: SQL[] = [];
  const invoiceFilters: SQL[] = [];

  if (type) {
    manualFilters.push(eq(financialTransactions.type, type));
  }

  if (status) {
    manualFilters.push(eq(financialTransactions.status, status));
  }

  if (dateFrom) {
    manualFilters.push(sql`${financialTransactions.movementDate} >= ${dateFrom}`);
    invoiceFilters.push(sql`coalesce(${invoicePixCharges.paidAt}::date, ${invoicePixCharges.dueDate}) >= ${dateFrom}`);
  }

  if (dateTo) {
    manualFilters.push(sql`${financialTransactions.movementDate} <= ${dateTo}`);
    invoiceFilters.push(sql`coalesce(${invoicePixCharges.paidAt}::date, ${invoicePixCharges.dueDate}) <= ${dateTo}`);
  }

  const includeInvoices = !type || type === 'income';
  const [manualRows, invoiceRows] = await Promise.all([
    getDb()
      .select()
      .from(financialTransactions)
      .where(manualFilters.length ? and(...manualFilters) : undefined)
      .orderBy(desc(financialTransactions.movementDate), desc(financialTransactions.createdAt), desc(financialTransactions.id)),
    includeInvoices
      ? getDb()
          .select()
          .from(invoicePixCharges)
          .where(invoiceFilters.length ? and(...invoiceFilters) : undefined)
          .orderBy(desc(invoicePixCharges.createdAt), desc(invoicePixCharges.id))
      : Promise.resolve([] as InvoicePixChargeRow[]),
  ]);
  const contractsById = await loadContractsById(invoiceRows.map((charge) => charge.contractId));
  const entries = [
    ...manualRows.map(mapFinancialTransactionRow),
    ...invoiceRows
      .map((row) => mapInvoiceChargeFinancialEntry(row, contractsById.get(row.contractId)))
      .filter((entry) => !status || entry.status === status),
  ];

  return entries.sort(compareFinancialEntriesDesc);
}

async function saveFinancialTransaction(input: Record<string, unknown>) {
  const id = optionalNumber(input.id);
  const type = normalizeFinancialType(input.type);
  const payload = {
    type,
    source: 'manual',
    description: textInput(input.description),
    category: textInput(input.category),
    expenseKind: type === 'expense' ? normalizeFinancialExpenseKind(input.expenseKind) : null,
    amountCents: centsInput(input.amountCents),
    movementDate: requiredDateInput(input.movementDate, 'Informe a data do lançamento.'),
    status: normalizeFinancialStatus(input.status),
    notes: textInput(input.notes),
  };

  if (!payload.description) {
    throw httpError(400, 'Informe a descrição do lançamento.');
  }

  if (!payload.category) {
    throw httpError(400, 'Informe a categoria do lançamento.');
  }

  if (payload.amountCents <= 0) {
    throw httpError(400, 'Informe um valor maior que zero.');
  }

  const [row] = id
    ? await getDb()
        .update(financialTransactions)
        .set(payload)
        .where(eq(financialTransactions.id, id))
        .returning()
    : await getDb().insert(financialTransactions).values(payload).returning();

  if (!row) {
    throw httpError(500, 'Não foi possível salvar o lançamento financeiro.');
  }

  return mapFinancialTransactionRow(row);
}

async function updateFinancialTransactionStatus(id: number, status: FinancialEntryStatus) {
  await getDb().update(financialTransactions).set({ status }).where(eq(financialTransactions.id, id));
}

async function listRentalQuotes() {
  // A lista traz todos os orçamentos, então os itens vêm todos, na mesma ida ao banco.
  const [quoteRows, itemRows] = await Promise.all([
    getDb().select().from(rentalQuotes).orderBy(desc(rentalQuotes.createdAt), desc(rentalQuotes.id)),
    getDb().select().from(rentalQuoteItems).orderBy(asc(rentalQuoteItems.sortOrder), asc(rentalQuoteItems.id)),
  ]);
  const itemsByQuoteId = new Map<number, ReturnType<typeof mapQuoteItemRow>[]>();
  for (const row of itemRows) {
    const items = itemsByQuoteId.get(row.quoteId) ?? [];
    items.push(mapQuoteItemRow(row));
    itemsByQuoteId.set(row.quoteId, items);
  }

  return quoteRows.map((row) => mapQuoteRow(row, itemsByQuoteId.get(row.id) ?? []));
}

const GENERIC_QUOTE_NAME = /^Interessado ORC-\d{4}-\d+$/i;

/**
 * Orçamento novo sempre pertence a um atendimento da própria pessoa. Sem
 * atendimento escolhido, cria um lead com os dados informados (nome e um
 * contato), como no formulário de novo atendimento.
 */
async function quoteLead(input: Record<string, unknown>, id: number | null | undefined): Promise<LeadRow | null> {
  const lead = await optionalLeadInput(input.lead);
  if (id) return lead;
  if (lead) {
    if (GENERIC_QUOTE_NAME.test(lead.nome.trim())) {
      throw httpError(400, 'Esse atendimento é genérico. Escolha o atendimento da pessoa ou crie um lead novo.');
    }
    return lead;
  }
  const nome = textInput(input.leadName);
  const phone = textInput(input.leadPhone);
  const email = textInput(input.leadEmail);
  if (!nome || GENERIC_QUOTE_NAME.test(nome)) throw httpError(400, 'Informe o nome do lead ou escolha um atendimento.');
  if (!phone && !email) throw httpError(400, 'Informe um contato do lead: WhatsApp, telefone ou e-mail.');
  const [created] = await getDb().insert(leads).values({
    nome, phone, whatsapp: phone, email,
    document: textInput(input.leadDocument), address: textInput(input.leadAddress),
    city: textInput(input.leadCity), state: textInput(input.leadState),
    stage: 'Novo', status: 'active',
    followUpOn: sql<string>`((now() at time zone 'America/Recife')::date + 2)`,
  }).returning();
  return created ?? null;
}

async function saveRentalQuote(input: Record<string, unknown>) {
  const id = optionalNumber(input.id);
  const lead = await quoteLead(input, id);
  const seller = optionalRecordInput(input.seller);
  const billingPeriod = normalizeBillingPeriod(input.billingPeriod);
  const rentalPeriodCount = periodCountInput(input.rentalPeriodCount);
  const items = arrayInput(input.items).map((item, index) =>
    normalizeQuoteItem(recordInput(item), index, billingPeriod, rentalPeriodCount)
  );
  const subtotalCents = items.reduce((total, item) => total + item.totalPriceCents, 0);
  const shippingCents = centsInput(input.shippingCents, DEFAULT_SHIPPING_CENTS);
  const discountCents = centsInput(input.discountCents);
  const surchargeCents = centsInput(input.surchargeCents);
  const leadName = textInput(input.leadName) || lead?.nome || '';
  const leadDocument = textInput(input.leadDocument) || lead?.document || '';
  const leadEmail = textInput(input.leadEmail) || lead?.email || '';
  const leadPhone = textInput(input.leadPhone) || lead?.whatsapp || lead?.phone || '';
  const leadAddress = textInput(input.leadAddress) || lead?.address || '';
  const leadCity = textInput(input.leadCity) || lead?.city || '';
  const leadState = textInput(input.leadState) || lead?.state || '';

  if (!leadName) {
    throw httpError(400, 'Informe o nome do interessado ou selecione um atendimento.');
  }

  const payload = {
    leadId: lead?.id ?? null,
    leadName,
    leadDocument,
    leadEmail,
    leadPhone,
    leadAddress,
    leadCity,
    leadState,
    leadOrigin: normalizeLeadOrigin(lead?.origin),
    leadInterestCategoryId: lead?.interestCategoryId ?? null,
    leadInterestCategoryName: lead?.interestCategoryName ?? '',
    customerId: lead?.customerId ?? null,
    customerName: leadName,
    customerDocument: leadDocument,
    customerEmail: leadEmail,
    customerPhone: leadPhone,
    customerAddress: leadAddress,
    customerCity: leadCity,
    customerState: leadState,
    sellerId: optionalNumber(seller?.id) ?? null,
    sellerName: textInput(seller?.nome),
    sellerEmail: textInput(seller?.email),
    sellerPhone: textInput(seller?.whatsapp) || textInput(seller?.phone),
    billingPeriod,
    rentalPeriodCount,
    startDate: textInput(input.startDate),
    validUntil: nullableTextInput(input.validUntil),
    deliveryAddress: textInput(input.deliveryAddress),
    worksiteAddress: textInput(input.worksiteAddress),
    notes: textInput(input.notes),
    subtotalCents,
    shippingCents,
    discountCents,
    surchargeCents,
    totalCents: rentalTotalCents(subtotalCents, shippingCents, discountCents, surchargeCents),
    status: normalizeQuoteStatus(input.status),
  };

  const saved = await getDb().transaction(async (tx) => {
    const [quote] = id
      ? await tx.update(rentalQuotes).set(payload).where(eq(rentalQuotes.id, id)).returning()
      : await tx.insert(rentalQuotes).values(payload).returning();

    if (!quote) {
      throw httpError(500, 'Não foi possível salvar o orçamento.');
    }

    if (id) {
      await tx.delete(rentalQuoteItems).where(eq(rentalQuoteItems.quoteId, quote.id));
    }

    const savedItems = items.length
      ? await tx
          .insert(rentalQuoteItems)
          .values(items.map((item) => ({ ...item, quoteId: quote.id })))
          .returning()
      : [];

    return { quote, items: savedItems };
  });

  return mapQuoteRow(saved.quote, saved.items.map(mapQuoteItemRow));
}

const QUOTE_VALIDITY_DAYS = 7;
const recifeToday = sql`(now() at time zone 'America/Recife')::date`;

function quoteId(id: number) {
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw httpError(400, 'Orçamento inválido.');
  return id;
}

/** Envia, recusa ou expira um orçamento sem abrir o formulário. Aprovação só gerando o contrato. */
async function setQuoteStatus(id: number, input: Record<string, unknown>) {
  const status = String(input.status ?? '');
  if (!['draft', 'sent', 'rejected', 'expired'].includes(status)) throw httpError(400, 'Situação inválida.');
  const rows = await getDb().update(rentalQuotes)
    .set({ status: status as RentalQuoteRow['status'] })
    .where(and(eq(rentalQuotes.id, quoteId(id)), sql`${rentalQuotes.status} <> 'approved'`))
    .returning();
  if (!rows[0]) throw httpError(409, 'Orçamento aprovado não muda de situação.');
  return mapQuoteRow(rows[0], (await loadQuoteItemsByQuoteId([id])).get(id) ?? []);
}

/** Renova a validade por mais 7 dias a partir de hoje; expirado volta a enviado. */
async function renewQuote(id: number) {
  const rows = await getDb().update(rentalQuotes).set({
    validUntil: sql<string>`${recifeToday} + ${QUOTE_VALIDITY_DAYS}::int`,
    status: sql<RentalQuoteRow['status']>`case when ${rentalQuotes.status} = 'expired' then 'sent' else ${rentalQuotes.status} end`,
  }).where(and(eq(rentalQuotes.id, quoteId(id)), sql`${rentalQuotes.status} in ('draft', 'sent', 'expired')`)).returning();
  if (!rows[0]) throw httpError(409, 'Só dá para renovar orçamento em aberto ou expirado.');
  return mapQuoteRow(rows[0], (await loadQuoteItemsByQuoteId([id])).get(id) ?? []);
}

/** Marca como expirados os rascunhos e enviados que passaram da validade. */
async function expireOverdueQuotes() {
  const rows = await getDb().update(rentalQuotes).set({ status: 'expired' })
    .where(sql`${rentalQuotes.status} in ('draft', 'sent') and ${rentalQuotes.validUntil} < ${recifeToday}`)
    .returning({ id: rentalQuotes.id });
  return { expired: rows.length };
}

/** Copia itens, condições e lead para um rascunho novo, com início hoje e validade de 7 dias. */
async function duplicateQuote(id: number) {
  const db = getDb();
  const [source] = await db.select().from(rentalQuotes).where(eq(rentalQuotes.id, quoteId(id)));
  if (!source) throw httpError(404, 'Orçamento não encontrado.');
  const items = await db.select().from(rentalQuoteItems).where(eq(rentalQuoteItems.quoteId, id))
    .orderBy(asc(rentalQuoteItems.sortOrder), asc(rentalQuoteItems.id));
  const saved = await db.transaction(async tx => {
    // O link público é do orçamento original; a cópia não herda.
    const { id: _id, quoteNumber: _n, createdAt: _c, updatedAt: _u, publicToken: _t, ...copy } = source;
    // Orçamento sem identificação: a cópia começa sem lead, para o vendedor escolher o certo.
    const identity = GENERIC_QUOTE_NAME.test(source.leadName ?? '') ? {
      leadId: null, leadName: '', leadDocument: '', leadEmail: '', leadPhone: '', leadAddress: '', leadCity: '', leadState: '',
      customerId: null, customerName: '', customerDocument: '', customerEmail: '', customerPhone: '', customerAddress: '',
      customerCity: '', customerState: '',
    } : {};
    const [quote] = await tx.insert(rentalQuotes).values({
      ...copy, ...identity, status: 'draft',
      startDate: sql<string>`${recifeToday}`,
      validUntil: sql<string>`${recifeToday} + ${QUOTE_VALIDITY_DAYS}::int`,
      notes: [`Copiado do orçamento ${source.quoteNumber}.`, source.notes].filter(Boolean).join('\n'),
    }).returning();
    if (!quote) throw httpError(500, 'Não foi possível duplicar o orçamento.');
    const copied = items.length ? await tx.insert(rentalQuoteItems).values(items.map(({ id: _i, quoteId: _q, createdAt: _ca, ...item }) =>
      ({ ...item, quoteId: quote.id }))).returning() : [];
    return { quote, items: copied };
  });
  return mapQuoteRow(saved.quote, saved.items.map(mapQuoteItemRow));
}

async function optionalLeadInput(value: unknown): Promise<LeadRow | null> {
  const input = optionalRecordInput(value);

  if (!input) {
    return null;
  }

  const leadId = optionalNumber(input.id);

  if (!leadId) {
    return null;
  }

  const [lead] = await getDb().select().from(leads).where(eq(leads.id, leadId));

  if (!lead) {
    throw httpError(400, 'Lead/interessado inválido.');
  }

  return lead;
}

function quoteCustomerSnapshot(quote: RentalQuoteRow, lead: LeadRow | null) {
  return {
    name: quote.leadName || quote.customerName || lead?.nome || '',
    document: quote.leadDocument || quote.customerDocument || lead?.document || '',
    email: quote.leadEmail || quote.customerEmail || lead?.email || '',
    phone: quote.leadPhone || quote.customerPhone || lead?.whatsapp || lead?.phone || '',
    address: quote.leadAddress || quote.customerAddress || lead?.address || '',
    city: quote.leadCity || quote.customerCity || lead?.city || '',
    state: quote.leadState || quote.customerState || lead?.state || '',
  };
}

async function convertRentalQuoteToContract(id: number, input: Record<string, unknown> = {}) {
  // "Para quem é o contrato?": cliente escolhido na conversão, quando não é o lead do orçamento.
  const chosenId = optionalNumber(input.customerId);
  const [chosen] = chosenId ? await getDb().select().from(customers).where(eq(customers.id, chosenId)) : [];
  if (chosenId && (!chosen || chosen.status !== 'active' || GENERIC_QUOTE_NAME.test(chosen.nome.trim()))) {
    throw httpError(400, 'Cliente inválido para o contrato.');
  }
  if (!Number.isFinite(id) || id <= 0) {
    throw httpError(400, 'Orçamento inválido.');
  }

  const [quote] = await getDb().select().from(rentalQuotes).where(eq(rentalQuotes.id, id));

  if (!quote) {
    throw httpError(404, 'Orçamento não encontrado.');
  }

  let lead: LeadRow | null = null;

  if (quote.leadId) {
    const [leadRow] = await getDb().select().from(leads).where(eq(leads.id, quote.leadId));

    if (!leadRow) {
      throw httpError(400, 'Lead/interessado não encontrado.');
    }

    lead = leadRow;
  }

  if (!quote.sellerId) {
    throw httpError(400, 'Selecione um vendedor antes de transformar o orçamento em contrato.');
  }

  const quoteItems = await getDb()
    .select()
    .from(rentalQuoteItems)
    .where(eq(rentalQuoteItems.quoteId, quote.id))
    .orderBy(asc(rentalQuoteItems.sortOrder), asc(rentalQuoteItems.id));

  if (!quoteItems.length) {
    throw httpError(400, 'Adicione pelo menos um equipamento antes de transformar o orçamento em contrato.');
  }

  const [profile] = await getDb()
    .select({ contractTerms: companyProfile.contractTerms })
    .from(companyProfile)
    .where(eq(companyProfile.id, 1));
  const endDate = calculateRentalEndDate(
    quote.startDate,
    normalizeBillingPeriod(quote.billingPeriod),
    periodCountInput(quote.rentalPeriodCount)
  );
  const contractNotes = [`Convertido do orçamento ${quote.quoteNumber}.`, quote.notes]
    .filter(Boolean)
    .join('\n');
  const customerSnapshot = chosen
    ? { name: chosen.nome, document: chosen.document, email: chosen.email,
        phone: chosen.whatsapp || chosen.phone, address: chosen.address, city: chosen.city, state: chosen.state }
    : quoteCustomerSnapshot(quote, lead);

  if (!chosen && GENERIC_QUOTE_NAME.test(customerSnapshot.name.trim())) {
    throw httpError(400, 'Escolha para quem é o contrato.');
  }

  if (!customerSnapshot.name) {
    throw httpError(400, 'Informe o interessado antes de transformar o orçamento em contrato.');
  }

  const saved = await getDb().transaction(async (tx) => {
    let customerId = chosen?.id ?? lead?.customerId ?? quote.customerId ?? null;
    if (chosen) {
      // O orçamento passa para o atendimento do cliente escolhido (ou fica sem), para
      // que fechar o contrato não marque como ganho o atendimento de outra pessoa.
      const [own] = lead?.customerId === chosen.id ? [lead]
        : await tx.select().from(leads).where(eq(leads.customerId, chosen.id)).orderBy(desc(leads.id)).limit(1);
      await tx.update(rentalQuotes).set({
        leadId: own?.id ?? null,
        customerId: chosen.id, customerName: chosen.nome, customerDocument: chosen.document, customerEmail: chosen.email,
        customerPhone: customerSnapshot.phone, customerAddress: chosen.address, customerCity: chosen.city, customerState: chosen.state,
        leadName: chosen.nome, leadDocument: chosen.document, leadEmail: chosen.email, leadPhone: customerSnapshot.phone,
        leadAddress: chosen.address, leadCity: chosen.city, leadState: chosen.state,
      }).where(eq(rentalQuotes.id, quote.id));
    } else if (lead && quote.customerId && lead.customerId !== quote.customerId) {
      throw httpError(409, 'O vínculo do atendimento mudou. Revise o orçamento antes de converter.');
    }

    if (!customerId) {
      const [customer] = await tx
        .insert(customers)
        .values({
          nome: customerSnapshot.name,
          document: customerSnapshot.document,
          email: customerSnapshot.email,
          phone: customerSnapshot.phone,
          whatsapp: customerSnapshot.phone,
          zipCode: '',
          address: customerSnapshot.address,
          city: customerSnapshot.city,
          state: customerSnapshot.state,
          notes: [
            lead
              ? `Criado automaticamente a partir do atendimento #${lead.id}.`
              : `Criado automaticamente a partir do orçamento ${quote.quoteNumber}.`,
            lead?.notes,
            quote.notes,
          ]
            .filter(Boolean)
            .join('\n'),
          status: 'active',
        })
        .returning();

      if (!customer) {
        throw httpError(500, 'Não foi possível criar o cliente a partir do orçamento.');
      }

      customerId = customer.id;

      if (lead) {
        await tx.update(leads).set({ customerId }).where(eq(leads.id, lead.id));
      }
    }

    if (!customerId) {
      throw httpError(500, 'Não foi possível definir o cliente do contrato.');
    }

    await tx.update(customers).set({isCustomer:true}).where(and(eq(customers.id,customerId),eq(customers.isCustomer,false)));
    const [contract] = await tx
      .insert(rentalContracts)
      .values({
        customerId,
        sourceQuoteId: quote.id,
        customerName: customerSnapshot.name,
        customerDocument: customerSnapshot.document,
        customerEmail: customerSnapshot.email,
        customerPhone: customerSnapshot.phone,
        customerAddress: customerSnapshot.address,
        customerCity: customerSnapshot.city,
        customerState: customerSnapshot.state,
        sellerId: quote.sellerId,
        sellerName: quote.sellerName,
        sellerEmail: quote.sellerEmail,
        sellerPhone: quote.sellerPhone,
        billingPeriod: normalizeBillingPeriod(quote.billingPeriod),
        rentalPeriodCount: periodCountInput(quote.rentalPeriodCount),
        startDate: quote.startDate,
        endDate: endDate || null,
        dueDate: quote.startDate,
        paymentDate: null,
        paymentMethod: 'pix',
        financialStatus: 'pending',
        deliveryAddress: quote.deliveryAddress,
        worksiteAddress: quote.worksiteAddress,
        notes: contractNotes,
        terms: profile?.contractTerms ?? '',
        subtotalCents: quote.subtotalCents,
        shippingCents: quote.shippingCents,
        discountCents: quote.discountCents,
        surchargeCents: quote.surchargeCents,
        totalCents: quote.totalCents,
        status: 'active',
        operationalCode: 'SR',
      })
      .returning();

    if (!contract) {
      throw httpError(500, 'Não foi possível criar o contrato a partir do orçamento.');
    }

    const savedItems = await tx
      .insert(rentalContractItems)
      .values(
        quoteItems.map((item) => ({
          contractId: contract.id,
          equipmentId: item.equipmentId,
          equipmentName: item.equipmentName,
          quantity: item.quantity,
          billingPeriod: normalizeBillingPeriod(item.billingPeriod),
          unitPriceCents: item.unitPriceCents,
          totalPriceCents: item.totalPriceCents,
          assetValueCents: item.assetValueCents,
          sortOrder: item.sortOrder,
        }))
      )
      .returning();

    await tx.update(rentalQuotes).set({ status: 'approved' }).where(eq(rentalQuotes.id, quote.id));

    return { contract, items: savedItems };
  });

  return mapContractRow(saved.contract, saved.items.map((item) => mapContractItemRow(item)));
}

async function loadCategories(includeArchived: boolean): Promise<CategoryRow[]> {
  return getDb()
    .select()
    .from(categories)
    .where(includeArchived ? undefined : eq(categories.status, 'active'))
    .orderBy(categoryCodeOrderSql(), asc(categories.categoryCode), asc(categories.sortOrder), asc(categories.nome));
}

/** Contrato com o ciclo completo: entrega, devolução, renovações e parcelas. */
async function rentalContractDetail(id: number, canReadFinance: boolean) {
  const contract = await loadRentalContractById(id);
  const db = getDb();
  const [cycle] = await db.execute(sql`
    select c.delivered_at::text as "deliveredAt", c.returned_at::text as "returnedAt",
      prev.id as "renewedFromId", prev.contract_number::text as "renewedFrom",
      next.id as "renewedById", next.contract_number::text as "renewedBy"
    from public.rental_contracts c
      left join public.rental_contracts prev on prev.id = c.renewed_from_id
      left join lateral (select n.id, n.contract_number from public.rental_contracts n
        where n.renewed_from_id = c.id and n.status <> 'cancelled' order by n.start_date, n.id limit 1) next on true
    where c.id = ${id}`);
  const receivables = canReadFinance ? await db.execute(sql`
    select a.id, a.due_date::text as "dueDate", a.original_amount_cents::bigint as cents, a.paid,
      a.paid_on::text as "paidOn", a.paid_cents::bigint as "paidCents", a.payment_method as "paymentMethod"
    from reconciliation.open_receivables a
    where replace(a.contract_number, '.', '') = replace(${contract.contractNumber}, '.', '')
    order by a.due_date, a.id`) : null;
  const text = (v: unknown) => (v == null ? null : String(v));
  return {
    contract,
    cycle: {
      deliveredAt: text(cycle?.['deliveredAt']), returnedAt: text(cycle?.['returnedAt']),
      renewedFromId: cycle?.['renewedFromId'] == null ? null : Number(cycle['renewedFromId']),
      renewedFrom: text(cycle?.['renewedFrom']),
      renewedById: cycle?.['renewedById'] == null ? null : Number(cycle['renewedById']),
      renewedBy: text(cycle?.['renewedBy']),
    },
    receivables: receivables?.map((r) => ({
      id: Number(r['id']), dueDate: String(r['dueDate']), cents: Number(r['cents']), paid: r['paid'] === true,
      paidOn: text(r['paidOn']), paidCents: r['paidCents'] == null ? null : Number(r['paidCents']),
      paymentMethod: text(r['paymentMethod']),
    })) ?? null,
  };
}

async function loadRentalContractById(id: number) {
  const [row] = await getDb().select().from(rentalContracts).where(eq(rentalContracts.id, id));

  if (!row) {
    throw httpError(404, 'Contrato não encontrado.');
  }

  const itemsByContractId = await loadContractItemsByContractId([row.id]);
  return mapContractRow(row, itemsByContractId.get(row.id) ?? []);
}

async function loadContractsById(contractIds: number[]): Promise<Map<number, ReturnType<typeof mapContractRow>>> {
  const uniqueIds = [...new Set(contractIds.filter((id) => Number.isFinite(id) && id > 0))];
  const contractsById = new Map<number, ReturnType<typeof mapContractRow>>();

  if (!uniqueIds.length) {
    return contractsById;
  }

  const rows = await getDb()
    .select()
    .from(rentalContracts)
    .where(inArray(rentalContracts.id, uniqueIds));
  const itemsByContractId = await loadContractItemsByContractId(uniqueIds);

  for (const row of rows) {
    contractsById.set(row.id, mapContractRow(row, itemsByContractId.get(row.id) ?? []));
  }

  return contractsById;
}

async function loadCategoryById(id: number): Promise<CategoryRow | null> {
  const [row] = await getDb().select().from(categories).where(eq(categories.id, id));
  return row ?? null;
}

async function loadPricesByEquipmentId(
  equipmentIds: number[]
): Promise<Map<number, ReturnType<typeof mapPriceRow>>> {
  const pricesByEquipmentId = new Map<number, ReturnType<typeof mapPriceRow>>();

  if (!equipmentIds.length) {
    return pricesByEquipmentId;
  }

  const rows = await getDb()
    .select()
    .from(equipmentPrices)
    .where(inArray(equipmentPrices.equipmentId, equipmentIds));

  for (const row of rows) {
    pricesByEquipmentId.set(row.equipmentId, mapPriceRow(row));
  }

  return pricesByEquipmentId;
}

async function loadContractItemsByContractId(
  contractIds: number[]
): Promise<Map<number, ReturnType<typeof mapContractItemRow>[]>> {
  const itemsByContractId = new Map<number, ReturnType<typeof mapContractItemRow>[]>();

  if (!contractIds.length) {
    return itemsByContractId;
  }

  const rows = await getDb()
    .select({
      item: rentalContractItems,
      equipmentCode: equipments.equipmentCode,
      equipmentCategoryCode: categories.categoryCode,
      equipmentCategoryName: categories.nome,
    })
    .from(rentalContractItems)
    .leftJoin(equipments, eq(rentalContractItems.equipmentId, equipments.id))
    .leftJoin(categories, eq(equipments.categoryId, categories.id))
    .where(inArray(rentalContractItems.contractId, contractIds))
    .orderBy(asc(rentalContractItems.sortOrder), asc(rentalContractItems.id));

  for (const row of rows) {
    const items = itemsByContractId.get(row.item.contractId) ?? [];
    items.push(mapContractItemRow(row.item, {
      equipmentCode: row.equipmentCode ?? '',
      equipmentCategoryCode: row.equipmentCategoryCode ?? '',
      equipmentCategoryName: row.equipmentCategoryName ?? '',
    }));
    itemsByContractId.set(row.item.contractId, items);
  }

  return itemsByContractId;
}

async function loadQuoteItemsByQuoteId(
  quoteIds: number[]
): Promise<Map<number, ReturnType<typeof mapQuoteItemRow>[]>> {
  const itemsByQuoteId = new Map<number, ReturnType<typeof mapQuoteItemRow>[]>();

  if (!quoteIds.length) {
    return itemsByQuoteId;
  }

  const rows = await getDb()
    .select()
    .from(rentalQuoteItems)
    .where(inArray(rentalQuoteItems.quoteId, quoteIds))
    .orderBy(asc(rentalQuoteItems.sortOrder), asc(rentalQuoteItems.id));

  for (const row of rows) {
    const items = itemsByQuoteId.get(row.quoteId) ?? [];
    items.push(mapQuoteItemRow(row));
    itemsByQuoteId.set(row.quoteId, items);
  }

  return itemsByQuoteId;
}

async function resolveAvailableEquipmentSlug(slug: string): Promise<string> {
  const baseSlug = slug || 'equipamento';
  const rows = await getDb()
    .select({ slug: equipments.slug })
    .from(equipments)
    .where(like(equipments.slug, `${baseSlug}%`));
  const existingSlugs = new Set(
    rows
      .map((row) => row.slug)
      .filter((itemSlug) => itemSlug === baseSlug || itemSlug.startsWith(`${baseSlug}-`))
  );

  if (!existingSlugs.has(baseSlug)) {
    return baseSlug;
  }

  for (let suffix = 2; suffix < 1000; suffix += 1) {
    const candidate = `${baseSlug}-${suffix}`;

    if (!existingSlugs.has(candidate)) {
      return candidate;
    }
  }

  return `${baseSlug}-${Date.now()}`;
}

function normalizeContractItem(
  item: Record<string, unknown>,
  index: number,
  billingPeriod: RentalBillingPeriod,
  rentalPeriodCount: number
) {
  const quantity = Math.max(1, Math.trunc(Number(item.quantity) || 1));
  const unitPriceCents = centsInput(item.unitPriceCents);

  return {
    equipmentId: numberInput(item.equipmentId),
    equipmentName: textInput(item.equipmentName),
    quantity,
    billingPeriod,
    unitPriceCents,
    totalPriceCents: quantity * unitPriceCents * rentalPeriodCount,
    assetValueCents: centsInput(item.assetValueCents),
    sortOrder: index + 1,
  };
}

function normalizeQuoteItem(
  item: Record<string, unknown>,
  index: number,
  billingPeriod: RentalBillingPeriod,
  rentalPeriodCount: number
) {
  const quantity = Math.max(1, Math.trunc(Number(item.quantity) || 1));
  const unitPriceCents = centsInput(item.unitPriceCents);

  return {
    equipmentId: numberInput(item.equipmentId),
    equipmentName: textInput(item.equipmentName),
    quantity,
    billingPeriod,
    unitPriceCents,
    totalPriceCents: quantity * unitPriceCents * rentalPeriodCount,
    assetValueCents: centsInput(item.assetValueCents),
    sortOrder: index + 1,
  };
}

function rentalTotalCents(
  subtotalCents: number,
  shippingCents: number,
  discountCents: number,
  surchargeCents: number
): number {
  return Math.max(0, subtotalCents + shippingCents - discountCents + surchargeCents);
}

function calculateRentalEndDate(
  startDate: string,
  billingPeriod: RentalBillingPeriod,
  rentalPeriodCount: number
): string {
  if (!startDate) {
    return '';
  }

  const [year, month, day] = startDate.split('-').map(Number);

  if (!year || !month || !day) {
    return '';
  }

  const date = new Date(year, month - 1, day);
  const periodCount = periodCountInput(rentalPeriodCount);

  if (billingPeriod === 'monthly') {
    return addMonths(date, periodCount);
  }

  const daysByPeriod: Record<Exclude<RentalBillingPeriod, 'monthly'>, number> = {
    daily: 1,
    weekly: 7,
    fortnightly: 15,
  };
  date.setDate(date.getDate() + daysByPeriod[billingPeriod] * periodCount);

  return dateInputValue(date);
}

function addMonths(date: Date, months: number): string {
  const targetYear = date.getFullYear();
  const targetMonth = date.getMonth() + months;
  const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const result = new Date(targetYear, targetMonth, Math.min(date.getDate(), daysInTargetMonth));

  return dateInputValue(result);
}

function dateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function categoryCodeOrderSql(): SQL {
  return sql`coalesce(nullif(regexp_replace(${categories.categoryCode}, '\\D', '', 'g'), '')::integer, 2147483647)`;
}

function mapCategoryRow(row: CategoryRow) {
  return {
    id: row.id,
    codigo: row.categoryCode || String(row.id),
    nome: row.nome,
    slug: row.slug,
    name: row.name,
    icone: row.icone,
    avatar: row.avatar,
    avatarHero: row.avatarHero ?? undefined,
    avatarCard: row.avatarCard ?? undefined,
    video: row.video ?? undefined,
    objetivo: row.objetivo,
    status: row.status,
    sortOrder: row.sortOrder,
  };
}

function mapEquipmentRow(
  row: EquipmentRow,
  category?: CategoryRow,
  prices?: ReturnType<typeof mapPriceRow>
) {
  if (!category) {
    return null;
  }

  const mappedCategory = mapCategoryRow(category);

  return {
    id: row.id,
    nome: row.nome,
    nomeTecnico: row.technicalName,
    slug: row.slug,
    avatar: row.avatar ?? undefined,
    video: row.video ?? undefined,
    descricao: row.descricao,
    aplicacao: row.aplicacao,
    tipoDeServico: row.tipoDeServico,
    periodoDeLocacao: row.periodoDeLocacao,
    diferenciais: row.diferenciais,
    equipamentoCategoria: mappedCategory,
    precos: prices ?? emptyEquipmentPrices(),
    codigo: row.equipmentCode,
    codigoInterno: formatInternalCode(mappedCategory.codigo, row.equipmentCode),
    assetValueCents: row.assetValueCents,
    totalInvestedCents: row.totalInvestedCents,
    notes: row.notes,
    stockQuantity: row.stockQuantity,
    tracking: row.tracking,
    status: row.status,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapPriceRow(row: EquipmentPriceRow) {
  return {
    dailyPriceCents: row.dailyPriceCents,
    weeklyPriceCents: row.weeklyPriceCents,
    fortnightlyPriceCents: row.fortnightlyPriceCents,
    monthlyPriceCents: row.monthlyPriceCents,
    currency: row.currency,
  };
}

function mapCustomerRow(row: CustomerRow) {
  return {
    isCustomer: row.isCustomer,
    personType: row.personType ?? documentType(row.document),
    id: row.id,
    nome: row.nome,
    document: row.document || undefined,
    email: row.email || undefined,
    phone: row.phone || undefined,
    whatsapp: row.whatsapp || undefined,
    zipCode: row.zipCode || undefined,
    address: row.address || undefined,
    city: row.city || undefined,
    state: row.state || undefined,
    notes: row.notes || undefined,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapLeadRow(row: LeadRow) {
  return {
    personType: row.personType ?? documentType(row.document),
    id: row.id,
    nome: row.nome,
    document: row.document || undefined,
    email: row.email || undefined,
    phone: row.phone || undefined,
    whatsapp: row.whatsapp || undefined,
    zipCode: row.zipCode || undefined,
    address: row.address || undefined,
    city: row.city || undefined,
    state: row.state || undefined,
    contactName: row.contactName,
    contactId: row.contactId,
    equipmentIds: row.equipmentIds,
    stage: row.stage, attendedOn: row.attendedOn, closedOn: row.closedOn,
    followUpOn: row.followUpOn, lossReason: row.lossReason, movements: row.movements,
    ownerId: row.ownerId, equipmentId: row.equipmentId, nextAction: row.nextAction,
    origin: normalizeLeadOrigin(row.origin),
    interestCategoryId: row.interestCategoryId ?? undefined,
    interestCategoryIds: row.interestCategoryIds ?? [],
    interestCategoryName: row.interestCategoryName || undefined,
    notes: row.notes || undefined,
    customerId: row.customerId ?? undefined,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function safeAvatarUrl(value: string | null): string | undefined {
  if (!value) return undefined;
  try {
    return new URL(value).protocol === 'https:' ? value : undefined;
  } catch {
    return undefined;
  }
}

function mapStaffUserRow(row: StaffUserRow) {
  return {
    id: row.id,
    authUserId: row.authUserId ?? undefined,
    nome: row.nome,
    role: normalizeStaffUserRole(row.role),
    document: row.document || undefined,
    email: row.email || undefined,
    phone: row.phone || undefined,
    whatsapp: row.whatsapp || undefined,
    address: row.address || undefined,
    notes: row.notes || undefined,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapCompanyProfileRow(row: CompanyProfileViewRow) {
  return {
    id: row.id,
    legalName: row.legalName,
    tradeName: row.tradeName || undefined,
    document: row.document || undefined,
    pixKey: row.pixKey || undefined,
    email: row.email || undefined,
    phone: row.phone || undefined,
    whatsapp: row.whatsapp || undefined,
    address: row.address || undefined,
    city: row.city || undefined,
    state: row.state || undefined,
    zipCode: row.zipCode || undefined,
    instagramLogin: row.instagramLogin || undefined,
    contractTerms: row.contractTerms || undefined,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapContractRow(row: RentalContractRow, items: ReturnType<typeof mapContractItemRow>[]) {
  return {
    id: row.id,
    contractNumber: row.contractNumber,
    previousContractNumber: row.previousContractNumber || undefined,
    customerId: row.customerId,
    customerName: row.customerName,
    customerDocument: row.customerDocument || undefined,
    customerEmail: row.customerEmail || undefined,
    customerPhone: row.customerPhone || undefined,
    customerAddress: row.customerAddress || undefined,
    customerCity: row.customerCity || undefined,
    customerState: row.customerState || undefined,
    sellerId: row.sellerId ?? undefined,
    sellerName: row.sellerName || undefined,
    sellerEmail: row.sellerEmail || undefined,
    sellerPhone: row.sellerPhone || undefined,
    billingPeriod: normalizeBillingPeriod(row.billingPeriod),
    rentalPeriodCount: periodCountInput(row.rentalPeriodCount),
    startDate: row.startDate,
    endDate: row.endDate ?? undefined,
    dueDate: row.dueDate ?? undefined,
    paymentDate: row.paymentDate ?? undefined,
    paymentMethod: normalizeContractPaymentMethod(row.paymentMethod),
    financialStatus: normalizeRentalFinancialStatus(row.financialStatus),
    deliveryAddress: row.deliveryAddress || undefined,
    worksiteAddress: row.worksiteAddress || undefined,
    notes: row.notes || undefined,
    terms: row.terms || undefined,
    subtotalCents: row.subtotalCents,
    shippingCents: row.shippingCents,
    discountCents: row.discountCents,
    surchargeCents: row.surchargeCents,
    totalCents: row.totalCents,
    status: normalizeContractStatus(row.status),
    operationalCode: normalizeOperationalCode(row.operationalCode),
    items,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapContractItemRow(
  row: RentalContractItemRow,
  equipment?: {
    equipmentCode?: string;
    equipmentCategoryCode?: string;
    equipmentCategoryName?: string;
  }
) {
  return {
    id: row.id,
    contractId: row.contractId,
    equipmentId: row.equipmentId,
    equipmentName: row.equipmentName,
    equipmentCategoryName: equipment?.equipmentCategoryName || undefined,
    equipmentCategoryCode: equipment?.equipmentCategoryCode || undefined,
    equipmentCode: equipment?.equipmentCode || undefined,
    quantity: row.quantity,
    billingPeriod: normalizeBillingPeriod(row.billingPeriod),
    unitPriceCents: row.unitPriceCents,
    totalPriceCents: row.totalPriceCents,
    assetValueCents: row.assetValueCents,
    sortOrder: row.sortOrder,
  };
}

function mapInvoiceChargeRow(
  row: InvoicePixChargeRow,
  contract?: ReturnType<typeof mapContractRow>,
  qrCodeDataUrl?: string
) {
  return {
    id: row.id,
    contractId: row.contractId,
    contractNumber: contract?.contractNumber,
    invoiceNumber: row.invoiceNumber,
    txid: row.txid,
    brcode: row.brcode,
    qrCodeDataUrl,
    pixKey: row.pixKey,
    receiverName: row.receiverName,
    receiverCity: row.receiverCity,
    amountCents: row.amountCents,
    dueDate: row.dueDate,
    additionalInfo: row.additionalInfo || undefined,
    status: normalizeInvoiceChargeStatus(row.status),
    endToEndId: row.endToEndId || undefined,
    paidAmountCents: row.paidAmountCents,
    paidAt: row.paidAt ?? undefined,
    payerIspb: row.payerIspb || undefined,
    payerBankName: row.payerBankName || undefined,
    payerName: row.payerName || undefined,
    payerDocument: row.payerDocument || undefined,
    riskScore: row.riskScore,
    riskBand: row.riskBand || undefined,
    riskVerdict: row.riskVerdict || undefined,
    riskSignals: row.riskSignals,
    riskEvidences: row.riskEvidences,
    customerName: contract?.customerName,
    customerDocument: contract?.customerDocument,
    customerPhone: contract?.customerPhone,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapFinancialTransactionRow(row: FinancialTransactionRow) {
  return {
    id: row.id,
    entryId: `manual-${row.id}`,
    type: normalizeFinancialType(row.type),
    source: 'manual' as const,
    description: row.description,
    category: row.category || undefined,
    expenseKind: row.type === 'expense' ? normalizeFinancialExpenseKind(row.expenseKind) : undefined,
    amountCents: row.amountCents,
    movementDate: row.movementDate,
    status: normalizeFinancialStatus(row.status),
    notes: row.notes || undefined,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapFinancialCategoryRow(row: FinancialTransactionCategoryRow) {
  return {
    id: row.id,
    type: normalizeFinancialType(row.type),
    name: row.name,
    expenseKind: row.type === 'expense' ? normalizeFinancialExpenseKind(row.expenseKind) : undefined,
    status: normalizeCatalogStatus(row.status),
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapInvoiceChargeFinancialEntry(
  row: InvoicePixChargeRow,
  contract?: ReturnType<typeof mapContractRow>
) {
  const status = invoiceChargeFinancialStatus(row.status);
  const paidDate = row.paidAt ? row.paidAt.slice(0, 10) : '';

  return {
    id: row.id,
    entryId: `invoice-${row.id}`,
    type: 'income' as const,
    source: 'invoice_pix' as const,
    sourceId: row.id,
    description: `${row.invoiceNumber} | Locação ${contract?.contractNumber ?? `#${row.contractId}`}`,
    category: 'Fatura PIX',
    amountCents: row.paidAmountCents > 0 ? row.paidAmountCents : row.amountCents,
    movementDate: paidDate || row.dueDate,
    status,
    notes: row.additionalInfo || undefined,
    contractId: row.contractId,
    contractNumber: contract?.contractNumber,
    customerName: contract?.customerName,
    customerDocument: contract?.customerDocument,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapQuoteRow(row: RentalQuoteRow, items: ReturnType<typeof mapQuoteItemRow>[]) {
  return {
    id: row.id,
    quoteNumber: row.quoteNumber,
    leadId: row.leadId ?? undefined,
    leadName: row.leadName || row.customerName,
    leadDocument: row.leadDocument || row.customerDocument || undefined,
    leadEmail: row.leadEmail || row.customerEmail || undefined,
    leadPhone: row.leadPhone || row.customerPhone || undefined,
    leadAddress: row.leadAddress || row.customerAddress || undefined,
    leadCity: row.leadCity || row.customerCity || undefined,
    leadState: row.leadState || row.customerState || undefined,
    leadOrigin: normalizeLeadOrigin(row.leadOrigin),
    leadInterestCategoryId: row.leadInterestCategoryId ?? undefined,
    leadInterestCategoryName: row.leadInterestCategoryName || undefined,
    customerId: row.customerId ?? undefined,
    customerName: row.customerName,
    customerDocument: row.customerDocument || undefined,
    customerEmail: row.customerEmail || undefined,
    customerPhone: row.customerPhone || undefined,
    customerAddress: row.customerAddress || undefined,
    customerCity: row.customerCity || undefined,
    customerState: row.customerState || undefined,
    sellerId: row.sellerId ?? undefined,
    sellerName: row.sellerName || undefined,
    sellerEmail: row.sellerEmail || undefined,
    sellerPhone: row.sellerPhone || undefined,
    billingPeriod: normalizeBillingPeriod(row.billingPeriod),
    rentalPeriodCount: periodCountInput(row.rentalPeriodCount),
    startDate: row.startDate,
    validUntil: row.validUntil ?? undefined,
    deliveryAddress: row.deliveryAddress || undefined,
    worksiteAddress: row.worksiteAddress || undefined,
    notes: row.notes || undefined,
    subtotalCents: row.subtotalCents,
    shippingCents: row.shippingCents,
    discountCents: row.discountCents,
    surchargeCents: row.surchargeCents,
    totalCents: row.totalCents,
    status: normalizeQuoteStatus(row.status),
    items,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapQuoteItemRow(row: RentalQuoteItemRow) {
  return {
    id: row.id,
    quoteId: row.quoteId,
    equipmentId: row.equipmentId,
    equipmentName: row.equipmentName,
    quantity: row.quantity,
    billingPeriod: normalizeBillingPeriod(row.billingPeriod),
    unitPriceCents: row.unitPriceCents,
    totalPriceCents: row.totalPriceCents,
    assetValueCents: row.assetValueCents,
    sortOrder: row.sortOrder,
  };
}

async function readJson(event: HandlerEvent): Promise<Record<string, unknown>> {
  if (!event.body) {
    return {};
  }

  try {
    return JSON.parse(event.body) as Record<string, unknown>;
  } catch {
    throw httpError(400, 'JSON inválido.');
  }
}

function requireMethod(event: HandlerEvent, method: string, handler: () => Promise<ResponseShape>) {
  if (event.httpMethod !== method) {
    return Promise.resolve(json({ error: 'Método não suportado.' }, 405));
  }

  return handler();
}

type ResponseShape = ReturnType<typeof json>;

function json(body: unknown, statusCode = 200) {
  return {
    statusCode,
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  };
}

function errorResponse(error: unknown) {
  const statusCode = typeof error === 'object' && error && 'statusCode' in error
    ? Number((error as { statusCode: unknown }).statusCode) || 500
    : 500;
  const message = error instanceof Error ? error.message : 'Erro inesperado.';
  if (statusCode >= 500) {
    let cause: unknown = error;
    const codes: string[] = [];
    for (let depth = 0; depth < 4 && cause && typeof cause === 'object'; depth++) {
      if ('code' in cause && typeof cause.code === 'string' && /^[A-Z0-9_]{1,48}$/.test(cause.code)) {
        codes.push(cause.code);
      }
      cause = 'cause' in cause ? cause.cause : undefined;
    }
    if (codes.includes('MG001')) return json({error: 'CPF/CNPJ já cadastrado. Selecione a pessoa ou empresa existente.'}, 409);
    if (codes.includes('MG002')) return json({error: 'Este nome já consta nos contatos. Selecione o contato ou diferencie o nome.'}, 409);
    console.error('gestor-api error', statusCode, codes);
  }
  return json({ error: statusCode >= 500 ? 'Não foi possível concluir a operação.' : message }, statusCode);
}

function httpError(statusCode: number, message: string) {
  const error = new Error(message) as Error & { statusCode: number };
  error.statusCode = statusCode;
  return error;
}

function queryValue(event: HandlerEvent, key: string): string {
  return event.queryStringParameters?.[key]?.trim() ?? '';
}

function booleanQuery(event: HandlerEvent, key: string): boolean {
  return ['1', 'true', 'yes'].includes(queryValue(event, key).toLowerCase());
}

function dateQueryValue(event: HandlerEvent, key: string): string {
  const value = queryValue(event, key);

  if (!value) {
    return '';
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw httpError(400, `Parâmetro ${key} inválido.`);
  }

  return value;
}

function requiredDateInput(value: unknown, message: string): string {
  const normalized = textInput(value);

  if (!normalized) {
    throw httpError(400, message);
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    throw httpError(400, 'Data inválida.');
  }

  return normalized;
}

function datetimeInput(value: unknown): string {
  const normalized = textInput(value);
  const date = normalized ? new Date(normalized) : new Date();

  if (Number.isNaN(date.getTime())) {
    throw httpError(400, 'Data/hora de pagamento inválida.');
  }

  return date.toISOString();
}

function contractDateModeQuery(event: HandlerEvent): 'overlap' | 'start' | 'end' {
  const value = queryValue(event, 'dateMode');

  if (!value) {
    return 'overlap';
  }

  if (value === 'overlap' || value === 'start' || value === 'end') {
    return value;
  }

  throw httpError(400, 'Parâmetro dateMode inválido.');
}

function textInput(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function nullableTextInput(value: unknown): string | null {
  const normalized = textInput(value);
  return normalized || null;
}

function numberInput(value: unknown, fallback?: number): number {
  const numberValue = Number(value);

  if (Number.isFinite(numberValue)) {
    return Math.trunc(numberValue);
  }

  if (fallback !== undefined) {
    return fallback;
  }

  throw httpError(400, 'Número inválido.');
}

function optionalNumber(value: unknown): number | undefined {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) && numberValue > 0 ? Math.trunc(numberValue) : undefined;
}

function centsInput(value: unknown, fallback = 0): number {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? Math.max(0, Math.round(numberValue)) : fallback;
}

function periodCountInput(value: unknown): number {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? Math.max(1, Math.trunc(numberValue)) : 1;
}

function stockInput(value: unknown): number {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? Math.max(0, Math.trunc(numberValue)) : 0;
}

function recordInput(value: unknown): Record<string, unknown> {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }

  throw httpError(400, 'Objeto inválido.');
}

function optionalRecordInput(value: unknown): Record<string, unknown> | null {
  if (value === undefined || value === null) {
    return null;
  }

  return recordInput(value);
}

function arrayInput(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function priceInput(value: unknown) {
  const price = recordInput(value);

  return {
    dailyPriceCents: centsInput(price.dailyPriceCents),
    weeklyPriceCents: centsInput(price.weeklyPriceCents),
    fortnightlyPriceCents: centsInput(price.fortnightlyPriceCents),
    monthlyPriceCents: centsInput(price.monthlyPriceCents),
    currency: 'BRL' as const,
  };
}

function normalizeCatalogStatus(value: unknown): CatalogStatus {
  return value === 'archived' ? 'archived' : 'active';
}

function normalizeStaffUserRole(value: unknown): StaffUserRole {
  return value === 'admin' || value === 'operador' || value === 'financeiro'
    ? value
    : 'vendedor';
}

function normalizeLeadOrigin(value: unknown): LeadOrigin {
  const normalized = textInput(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  switch (normalized) {
    case 'indicacao':
    case 'google':
    case 'instagram':
    case 'facebook':
    case 'visita_comercial':
    case 'ligacao_comercial':
    case 'cliente':
    case 'loja':
    case 'whatsapp':
    case 'site':
      return normalized;
    default:
      return 'whatsapp';
  }
}

function normalizeBillingPeriod(value: unknown): RentalBillingPeriod {
  return value === 'weekly' || value === 'fortnightly' || value === 'monthly' ? value : 'daily';
}

function normalizeContractStatus(value: unknown): RentalContractStatus {
  if (value === 'active' || value === 'closed' || value === 'returned' || value === 'cancelled') {
    return value;
  }

  return 'draft';
}

function normalizeRentalFinancialStatus(value: unknown): RentalFinancialStatus {
  if (
    value === 'paid' ||
    value === 'overdue' ||
    value === 'partial' ||
    value === 'cancelled'
  ) {
    return value;
  }

  return 'pending';
}

function normalizeOperationalCode(value: unknown): RentalOperationalCode {
  if (value === 'CR' || value === 'SR/C') {
    return value;
  }

  return 'SR';
}

function normalizeContractPaymentMethod(value: unknown): RentalPaymentMethod {
  const normalized = textInput(value);

  if (
    normalized === 'pix' ||
    normalized === 'cash' ||
    normalized === 'credit_card' ||
    normalized === 'debit_card' ||
    normalized === 'bank_transfer' ||
    normalized === 'boleto' ||
    normalized === 'courtesy' ||
    normalized === 'other'
  ) {
    return normalized;
  }

  return 'not_defined';
}

function normalizeInvoiceChargeStatus(value: unknown): InvoicePixChargeStatus {
  if (
    value === 'paid' ||
    value === 'review' ||
    value === 'rejected' ||
    value === 'cancelled'
  ) {
    return value;
  }

  return 'pending';
}

function normalizeFinancialType(value: unknown): FinancialEntryType {
  return value === 'expense' ? 'expense' : 'income';
}

function normalizeFinancialExpenseKind(value: unknown): FinancialExpenseKind {
  return value === 'fixed' ? 'fixed' : 'variable';
}

function optionalFinancialType(value: unknown): FinancialEntryType | null {
  const normalized = textInput(value);

  if (!normalized || normalized === 'all') {
    return null;
  }

  return normalizeFinancialType(normalized);
}

function normalizeFinancialStatus(value: unknown): FinancialEntryStatus {
  if (value === 'pending' || value === 'cancelled') {
    return value;
  }

  return 'confirmed';
}

function optionalFinancialStatus(value: unknown): FinancialEntryStatus | null {
  const normalized = textInput(value);

  if (!normalized || normalized === 'all') {
    return null;
  }

  return normalizeFinancialStatus(normalized);
}

function invoiceChargeFinancialStatus(value: InvoicePixChargeStatus): FinancialEntryStatus {
  if (value === 'paid') {
    return 'confirmed';
  }

  if (value === 'cancelled' || value === 'rejected') {
    return 'cancelled';
  }

  return 'pending';
}

function compareFinancialEntriesDesc(
  left: ReturnType<typeof mapFinancialTransactionRow> | ReturnType<typeof mapInvoiceChargeFinancialEntry>,
  right: ReturnType<typeof mapFinancialTransactionRow> | ReturnType<typeof mapInvoiceChargeFinancialEntry>
): number {
  const dateComparison = String(right.movementDate).localeCompare(String(left.movementDate));

  if (dateComparison !== 0) {
    return dateComparison;
  }

  return String(right.createdAt ?? '').localeCompare(String(left.createdAt ?? ''));
}

function optionalInvoiceChargeStatus(value: unknown): InvoicePixChargeStatus | null {
  const normalized = textInput(value);

  if (!normalized || normalized === 'all') {
    return null;
  }

  return normalizeInvoiceChargeStatus(normalized);
}

function invoiceChargeStatusAfterRisk(
  verdict: 'approved' | 'review' | 'rejected',
  expectedAmountCents: number,
  paidAmountCents: number
): InvoicePixChargeStatus {
  if (verdict === 'rejected') {
    return 'rejected';
  }

  if (verdict === 'review' || expectedAmountCents !== paidAmountCents) {
    return 'review';
  }

  return 'paid';
}

function normalizeQuoteStatus(value: unknown): RentalQuoteStatus {
  if (value === 'sent' || value === 'approved' || value === 'rejected' || value === 'expired') {
    return value;
  }

  return 'draft';
}

function emptyEquipmentPrices() {
  return {
    dailyPriceCents: 0,
    weeklyPriceCents: 0,
    fortnightlyPriceCents: 0,
    monthlyPriceCents: 0,
    currency: 'BRL' as const,
  };
}

function formatInternalCode(categoryCode?: string, equipmentCode?: string): string {
  const normalizedCategoryCode = categoryCode?.trim() ?? '';
  const normalizedEquipmentCode = equipmentCode?.trim() ?? '';

  if (!normalizedCategoryCode) {
    return normalizedEquipmentCode;
  }

  if (!normalizedEquipmentCode) {
    return normalizedCategoryCode;
  }

  if (normalizedEquipmentCode.includes('/')) {
    return normalizedEquipmentCode
      .split('/')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => `${normalizedCategoryCode}.${part}`)
      .join(' / ');
  }

  return `${normalizedCategoryCode}.${normalizedEquipmentCode}`;
}

function parseInternalCodeSearch(value: string): { categoryCode: string; equipmentCode?: string } | null {
  const match = value.trim().match(/^(\d+)(?:[.\s-]+(\d+))?/);

  if (!match) {
    return null;
  }

  const categoryCode = match[1];
  const equipmentCode = match[2] ? normalizeEquipmentCode(match[2]) : undefined;

  return { categoryCode, equipmentCode };
}

function normalizeEquipmentCode(value: string): string {
  const digits = value.replace(/\D/g, '');

  if (!digits) {
    return value.trim();
  }

  return digits.padStart(3, '0');
}
