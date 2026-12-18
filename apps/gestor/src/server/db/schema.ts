import { sql } from 'drizzle-orm';
import {
  check,
  boolean,
  bigint,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

import type { GestorRole } from '../../gestor-permissions';

export type CatalogStatus = 'active' | 'archived';
export type StaffUserRole = GestorRole;
export type RentalBillingPeriod = 'daily' | 'weekly' | 'fortnightly' | 'monthly';
export type RentalContractStatus = 'draft' | 'active' | 'closed' | 'returned' | 'cancelled';
export type RentalFinancialStatus = 'pending' | 'paid' | 'overdue' | 'partial' | 'cancelled';
export type RentalOperationalCode = 'CR' | 'SR' | 'SR/C';
export type RentalPaymentMethod =
  | 'not_defined'
  | 'pix'
  | 'cash'
  | 'credit_card'
  | 'debit_card'
  | 'bank_transfer'
  | 'boleto'
  | 'courtesy'
  | 'other';
export type InvoicePixChargeStatus = 'pending' | 'paid' | 'review' | 'rejected' | 'cancelled';
export type FinancialEntryType = 'income' | 'expense';
export type FinancialEntryStatus = 'pending' | 'confirmed' | 'cancelled';
export type FinancialExpenseKind = 'fixed' | 'variable';
export type RentalQuoteStatus = 'draft' | 'sent' | 'approved' | 'rejected' | 'expired';
export type LeadOrigin =
  | 'indicacao'
  | 'google'
  | 'instagram'
  | 'facebook'
  | 'visita_comercial'
  | 'ligacao_comercial'
  | 'cliente'
  | 'loja'
  | 'whatsapp'
  | 'site';

export const catalogStatus = pgEnum('catalog_status', ['active', 'archived']);

const createdAt = () =>
  timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow();
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow();

export const categories = pgTable('categories', {
  id: integer('id').primaryKey(),
  categoryCode: text('category_code').notNull().default(''),
  nome: text('nome').notNull(),
  slug: text('slug').notNull(),
  name: text('name').notNull().default(''),
  icone: text('icone').notNull().default(''),
  avatar: text('avatar').notNull().default(''),
  avatarHero: text('avatar_hero'),
  avatarCard: text('avatar_card'),
  video: text('video'),
  objetivo: text('objetivo').notNull().default(''),
  status: catalogStatus('status').notNull().default('active'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [
  uniqueIndex('categories_slug_key').on(table.slug),
  uniqueIndex('categories_category_code_idx').on(table.categoryCode),
  index('categories_status_idx').on(table.status),
]);

export const equipments = pgTable('equipments', {
  id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
  categoryId: integer('category_id')
    .notNull()
    .references(() => categories.id, { onUpdate: 'cascade' }),
  nome: text('nome').notNull(),
  technicalName: text('technical_name').notNull().default(''),
  slug: text('slug').notNull(),
  avatar: text('avatar'),
  video: text('video'),
  descricao: text('descricao').notNull().default(''),
  aplicacao: text('aplicacao').notNull().default(''),
  tipoDeServico: text('tipo_de_servico').notNull().default(''),
  periodoDeLocacao: text('periodo_de_locacao').notNull().default(''),
  diferenciais: text('diferenciais').notNull().default(''),
  equipmentCode: text('equipment_code').notNull().default(''),
  assetValueCents: integer('asset_value_cents').notNull().default(0),
  totalInvestedCents: integer('total_invested_cents').notNull().default(0),
  notes: text('notes').notNull().default(''),
  stockQuantity: integer('stock_quantity').notNull().default(0),
  maintenanceQuantity: integer('maintenance_quantity').notNull().default(0),
  tracking: text('tracking').notNull().default('quantity').$type<'quantity' | 'unit'>(),
  status: catalogStatus('status').notNull().default('active'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [
  uniqueIndex('products_slug_key').on(table.slug),
  index('equipments_category_id_idx').on(table.categoryId),
  index('equipments_status_idx').on(table.status),
  index('equipments_equipment_code_idx').on(table.equipmentCode),
  check('equipments_asset_value_cents_check', sql`${table.assetValueCents} >= 0`),
  check('equipments_total_invested_cents_check', sql`${table.totalInvestedCents} >= 0`),
  check('equipments_stock_quantity_check', sql`${table.stockQuantity} >= 0`),
]);

export const equipmentPrices = pgTable('equipment_prices', {
  equipmentId: integer('equipment_id')
    .primaryKey()
    .references(() => equipments.id, { onDelete: 'cascade' }),
  dailyPriceCents: integer('daily_price_cents').notNull().default(0),
  weeklyPriceCents: integer('weekly_price_cents').notNull().default(0),
  fortnightlyPriceCents: integer('fortnightly_price_cents').notNull().default(0),
  monthlyPriceCents: integer('monthly_price_cents').notNull().default(0),
  currency: text('currency').notNull().default('BRL').$type<'BRL'>(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [
  check('equipment_prices_daily_price_cents_check', sql`${table.dailyPriceCents} >= 0`),
  check('equipment_prices_weekly_price_cents_check', sql`${table.weeklyPriceCents} >= 0`),
  check('equipment_prices_fortnightly_price_cents_check', sql`${table.fortnightlyPriceCents} >= 0`),
  check('equipment_prices_monthly_price_cents_check', sql`${table.monthlyPriceCents} >= 0`),
  check('equipment_prices_currency_check', sql`${table.currency} = 'BRL'`),
]);

export const customers = pgTable('customers', {
  isCustomer: boolean('is_customer').notNull().default(true),
  personType: text('person_type'),
  id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
  nome: text('nome').notNull(),
  document: text('document').notNull().default(''),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  whatsapp: text('whatsapp').notNull().default(''),
  zipCode: text('zip_code').notNull().default(''),
  address: text('address').notNull().default(''),
  city: text('city').notNull().default(''),
  state: text('state').notNull().default(''),
  notes: text('notes').notNull().default(''),
  status: catalogStatus('status').notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [
  index('customers_status_idx').on(table.status),
  index('customers_nome_idx').on(table.nome),
  index('customers_document_idx').on(table.document),
]);

export const leads = pgTable('leads', {
  contactId: integer('contact_id'),
  personType: text('person_type'),
  contactName: text('contact_name').notNull().default(''),
  equipmentIds: integer('equipment_ids').array().notNull().default(sql`'{}'`),
  stage: text('stage').notNull().default('Novo'),
  followUpOn: date('follow_up_on'),
  lossReason: text('loss_reason').notNull().default(''),
  movements: jsonb('stage_movements').notNull().default(sql`'[]'::jsonb`).$type<{stage: string; at: string}[]>(),
  attendedOn: date('attended_on'),
  closedOn: date('closed_on'),
  nextAction: text('next_action').notNull().default(''),
  ownerId: integer('owner_id').references(() => staffUsers.id, { onDelete: 'set null' }),
  equipmentId: integer('equipment_id').references(() => equipments.id, { onDelete: 'set null' }),
  id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
  nome: text('nome').notNull(),
  document: text('document').notNull().default(''),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  whatsapp: text('whatsapp').notNull().default(''),
  zipCode: text('zip_code').notNull().default(''),
  address: text('address').notNull().default(''),
  city: text('city').notNull().default(''),
  state: text('state').notNull().default(''),
  origin: text('origin').notNull().default('whatsapp').$type<LeadOrigin>(),
  interestCategoryIds: integer('interest_category_ids').array().notNull().default(sql`'{}'`),
  interestCategoryId: integer('interest_category_id').references(() => categories.id, { onUpdate: 'cascade' }),
  interestCategoryName: text('interest_category_name').notNull().default(''),
  notes: text('notes').notNull().default(''),
  customerId: integer('customer_id').references(() => customers.id, { onUpdate: 'cascade' }),
  status: catalogStatus('status').notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [
  index('leads_status_idx').on(table.status),
  index('leads_nome_idx').on(table.nome),
  index('leads_origin_idx').on(table.origin),
  index('leads_interest_category_id_idx').on(table.interestCategoryId),
  index('leads_customer_id_idx').on(table.customerId),
  check('leads_origin_check', sql`${table.origin} in ('indicacao', 'google', 'instagram', 'facebook', 'visita_comercial', 'ligacao_comercial', 'cliente', 'loja', 'whatsapp', 'site')`),
]);

export const staffUsers = pgTable('staff_users', {
  id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
  authUserId: uuid('auth_user_id'),
  nome: text('nome').notNull(),
  role: text('role').notNull().default('vendedor').$type<StaffUserRole>(),
  document: text('document').notNull().default(''),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  whatsapp: text('whatsapp').notNull().default(''),
  address: text('address').notNull().default(''),
  notes: text('notes').notNull().default(''),
  status: catalogStatus('status').notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [
  index('staff_users_status_idx').on(table.status),
  index('staff_users_nome_idx').on(table.nome),
  index('staff_users_role_idx').on(table.role),
  index('staff_users_auth_user_id_idx').on(table.authUserId),
  check('staff_users_role_check', sql`${table.role} in ('admin', 'vendedor', 'operador', 'financeiro')`),
]);

export const companyProfile = pgTable('company_profile', {
  id: integer('id').primaryKey(),
  legalName: text('legal_name').notNull(),
  tradeName: text('trade_name').notNull().default(''),
  document: text('document').notNull().default(''),
  pixKey: text('pix_key').notNull().default(''),
  email: text('email').notNull().default(''),
  gmailPassword: text('gmail_password').notNull().default(''),
  phone: text('phone').notNull().default(''),
  whatsapp: text('whatsapp').notNull().default(''),
  address: text('address').notNull().default(''),
  city: text('city').notNull().default(''),
  state: text('state').notNull().default(''),
  zipCode: text('zip_code').notNull().default(''),
  instagramLogin: text('instagram_login').notNull().default(''),
  instagramPassword: text('instagram_password').notNull().default(''),
  contractTerms: text('contract_terms').notNull().default(''),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [
  check('company_profile_id_check', sql`${table.id} = 1`),
]);

export const rentalContracts = pgTable('rental_contracts', {
  sourceQuoteId: integer('source_quote_id').references(() => rentalQuotes.id, { onDelete: 'set null' }),
  id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
  contractNumber: text('contract_number')
    .notNull()
    .default(sql`public.format_rental_contract_number(nextval('public.rental_contract_number_seq'))`),
  previousContractNumber: text('previous_contract_number'),
  customerId: integer('customer_id')
    .notNull()
    .references(() => customers.id, { onUpdate: 'cascade' }),
  customerName: text('customer_name').notNull().default(''),
  customerDocument: text('customer_document').notNull().default(''),
  customerEmail: text('customer_email').notNull().default(''),
  customerPhone: text('customer_phone').notNull().default(''),
  customerAddress: text('customer_address').notNull().default(''),
  customerCity: text('customer_city').notNull().default(''),
  customerState: text('customer_state').notNull().default(''),
  sellerId: integer('seller_id').references(() => staffUsers.id, { onUpdate: 'cascade' }),
  sellerName: text('seller_name').notNull().default(''),
  sellerEmail: text('seller_email').notNull().default(''),
  sellerPhone: text('seller_phone').notNull().default(''),
  billingPeriod: text('billing_period')
    .notNull()
    .default('daily')
    .$type<RentalBillingPeriod>(),
  rentalPeriodCount: integer('rental_period_count').notNull().default(1),
  startDate: date('start_date', { mode: 'string' }).notNull(),
  endDate: date('end_date', { mode: 'string' }),
  dueDate: date('due_date', { mode: 'string' }),
  paymentDate: date('payment_date', { mode: 'string' }),
  paymentMethod: text('payment_method')
    .notNull()
    .default('not_defined')
    .$type<RentalPaymentMethod>(),
  financialStatus: text('financial_status')
    .notNull()
    .default('pending')
    .$type<RentalFinancialStatus>(),
  deliveryAddress: text('delivery_address').notNull().default(''),
  worksiteAddress: text('worksite_address').notNull().default(''),
  notes: text('notes').notNull().default(''),
  terms: text('terms').notNull().default(''),
  subtotalCents: integer('subtotal_cents').notNull().default(0),
  shippingCents: integer('shipping_cents').notNull().default(0),
  discountCents: integer('discount_cents').notNull().default(0),
  surchargeCents: integer('surcharge_cents').notNull().default(0),
  totalCents: integer('total_cents').notNull().default(0),
  status: text('status').notNull().default('draft').$type<RentalContractStatus>(),
  operationalCode: text('operational_code')
    .notNull()
    .default('SR')
    .$type<RentalOperationalCode>(),
  /** Contrato que este renova (issue #34). Preenchido pelos triggers da migration 20261216212015. */
  renewedFromId: integer('renewed_from_id').references((): AnyPgColumn => rentalContracts.id, { onDelete: 'set null' }),
  deliveredAt: timestamp('delivered_at', { withTimezone: true, mode: 'string' }),
  returnedAt: timestamp('returned_at', { withTimezone: true, mode: 'string' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [
  uniqueIndex('rental_contracts_contract_number_key').on(table.contractNumber),
  index('rental_contracts_customer_id_idx').on(table.customerId),
  index('rental_contracts_seller_id_idx').on(table.sellerId),
  index('rental_contracts_status_idx').on(table.status),
  index('rental_contracts_start_date_idx').on(table.startDate),
  index('rental_contracts_due_date_idx').on(table.dueDate),
  index('rental_contracts_financial_status_idx').on(table.financialStatus),
  index('rental_contracts_operational_code_idx').on(table.operationalCode),
  check('rental_contracts_billing_period_check', sql`${table.billingPeriod} in ('daily', 'weekly', 'fortnightly', 'monthly')`),
  check('rental_contracts_rental_period_count_check', sql`${table.rentalPeriodCount} > 0`),
  check('rental_contracts_status_check', sql`${table.status} in ('draft', 'active', 'closed', 'returned', 'cancelled')`),
  check('rental_contracts_payment_method_check', sql`${table.paymentMethod} in ('not_defined', 'pix', 'cash', 'credit_card', 'debit_card', 'bank_transfer', 'boleto', 'courtesy', 'other')`),
  check('rental_contracts_financial_status_check', sql`${table.financialStatus} in ('pending', 'paid', 'overdue', 'partial', 'cancelled')`),
  check('rental_contracts_operational_code_check', sql`${table.operationalCode} in ('CR', 'SR', 'SR/C')`),
  check('rental_contracts_subtotal_cents_check', sql`${table.subtotalCents} >= 0`),
  check('rental_contracts_shipping_cents_check', sql`${table.shippingCents} >= 0`),
  check('rental_contracts_discount_cents_check', sql`${table.discountCents} >= 0`),
  check('rental_contracts_surcharge_cents_check', sql`${table.surchargeCents} >= 0`),
  check('rental_contracts_total_cents_check', sql`${table.totalCents} >= 0`),
]);

export const rentalContractItems = pgTable('rental_contract_items', {
  id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
  contractId: integer('contract_id')
    .notNull()
    .references(() => rentalContracts.id, { onDelete: 'cascade' }),
  equipmentId: integer('equipment_id')
    .notNull()
    .references(() => equipments.id, { onUpdate: 'cascade' }),
  equipmentName: text('equipment_name').notNull().default(''),
  quantity: integer('quantity').notNull().default(1),
  billingPeriod: text('billing_period')
    .notNull()
    .default('daily')
    .$type<RentalBillingPeriod>(),
  unitPriceCents: integer('unit_price_cents').notNull().default(0),
  totalPriceCents: integer('total_price_cents').notNull().default(0),
  assetValueCents: integer('asset_value_cents').notNull().default(0),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [
  index('rental_contract_items_contract_id_idx').on(table.contractId),
  index('rental_contract_items_equipment_id_idx').on(table.equipmentId),
  check('rental_contract_items_quantity_check', sql`${table.quantity} > 0`),
  check('rental_contract_items_billing_period_check', sql`${table.billingPeriod} in ('daily', 'weekly', 'fortnightly', 'monthly')`),
  check('rental_contract_items_unit_price_cents_check', sql`${table.unitPriceCents} >= 0`),
  check('rental_contract_items_total_price_cents_check', sql`${table.totalPriceCents} >= 0`),
  check('rental_contract_items_asset_value_cents_check', sql`${table.assetValueCents} >= 0`),
]);

export const invoicePixCharges = pgTable('invoice_pix_charges', {
  id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
  contractId: integer('contract_id')
    .notNull()
    .references(() => rentalContracts.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
  invoiceNumber: text('invoice_number').notNull(),
  txid: text('txid').notNull(),
  brcode: text('brcode').notNull(),
  pixKey: text('pix_key').notNull(),
  receiverName: text('receiver_name').notNull().default(''),
  receiverCity: text('receiver_city').notNull().default(''),
  amountCents: integer('amount_cents').notNull().default(0),
  dueDate: date('due_date', { mode: 'string' }).notNull(),
  additionalInfo: text('additional_info').notNull().default(''),
  status: text('status').notNull().default('pending').$type<InvoicePixChargeStatus>(),
  endToEndId: text('end_to_end_id').notNull().default(''),
  paidAmountCents: integer('paid_amount_cents').notNull().default(0),
  paidAt: timestamp('paid_at', { withTimezone: true, mode: 'string' }),
  payerIspb: text('payer_ispb').notNull().default(''),
  payerBankName: text('payer_bank_name').notNull().default(''),
  payerName: text('payer_name').notNull().default(''),
  payerDocument: text('payer_document').notNull().default(''),
  riskScore: integer('risk_score').notNull().default(0),
  riskBand: text('risk_band').notNull().default('low'),
  riskVerdict: text('risk_verdict').notNull().default('approved'),
  riskSignals: jsonb('risk_signals').notNull().default(sql`'[]'::jsonb`).$type<unknown[]>(),
  riskEvidences: jsonb('risk_evidences').notNull().default(sql`'[]'::jsonb`).$type<unknown[]>(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [
  uniqueIndex('invoice_pix_charges_txid_key').on(table.txid),
  uniqueIndex('invoice_pix_charges_end_to_end_id_key')
    .on(table.endToEndId)
    .where(sql`${table.endToEndId} <> ''`),
  index('invoice_pix_charges_contract_id_idx').on(table.contractId),
  index('invoice_pix_charges_status_idx').on(table.status),
  index('invoice_pix_charges_due_date_idx').on(table.dueDate),
  check('invoice_pix_charges_amount_cents_check', sql`${table.amountCents} >= 0`),
  check('invoice_pix_charges_paid_amount_cents_check', sql`${table.paidAmountCents} >= 0`),
  check('invoice_pix_charges_risk_score_check', sql`${table.riskScore} >= 0`),
  check('invoice_pix_charges_status_check', sql`${table.status} in ('pending', 'paid', 'review', 'rejected', 'cancelled')`),
]);

export const financialTransactions = pgTable('financial_transactions', {
  id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
  type: text('type').notNull().$type<FinancialEntryType>(),
  source: text('source').notNull().default('manual'),
  description: text('description').notNull(),
  category: text('category').notNull().default(''),
  expenseKind: text('expense_kind').$type<FinancialExpenseKind>(),
  amountCents: integer('amount_cents').notNull().default(0),
  movementDate: date('movement_date', { mode: 'string' }).notNull(),
  status: text('status').notNull().default('confirmed').$type<FinancialEntryStatus>(),
  notes: text('notes').notNull().default(''),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [
  index('financial_transactions_type_idx').on(table.type),
  index('financial_transactions_status_idx').on(table.status),
  index('financial_transactions_movement_date_idx').on(table.movementDate),
  check('financial_transactions_type_check', sql`${table.type} in ('income', 'expense')`),
  check('financial_transactions_status_check', sql`${table.status} in ('pending', 'confirmed', 'cancelled')`),
  check('financial_transactions_amount_cents_check', sql`${table.amountCents} >= 0`),
  check('financial_transactions_expense_kind_check', sql`(${table.type} = 'expense' and ${table.expenseKind} in ('fixed', 'variable')) or (${table.type} = 'income' and ${table.expenseKind} is null)`),
]);

export const financialTransactionCategories = pgTable('financial_transaction_categories', {
  id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
  type: text('type').notNull().$type<FinancialEntryType>(),
  name: text('name').notNull(),
  expenseKind: text('expense_kind').$type<FinancialExpenseKind>(),
  status: text('status').notNull().default('active').$type<CatalogStatus>(),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [
  uniqueIndex('financial_transaction_categories_type_name_key').on(table.type, table.name),
  index('financial_transaction_categories_type_idx').on(table.type),
  index('financial_transaction_categories_status_idx').on(table.status),
  check('financial_transaction_categories_type_check', sql`${table.type} in ('income', 'expense')`),
  check('financial_transaction_categories_status_check', sql`${table.status} in ('active', 'archived')`),
  check('financial_transaction_categories_expense_kind_check', sql`(${table.type} = 'expense' and ${table.expenseKind} in ('fixed', 'variable')) or (${table.type} = 'income' and ${table.expenseKind} is null)`),
]);

export const rentalQuotes = pgTable('rental_quotes', {
  id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
  quoteNumber: text('quote_number').notNull().default(sql`public.next_rental_quote_number()`),
  leadId: integer('lead_id')
    .references(() => leads.id, { onUpdate: 'cascade' }),
  leadName: text('lead_name').notNull().default(''),
  leadDocument: text('lead_document').notNull().default(''),
  leadEmail: text('lead_email').notNull().default(''),
  leadPhone: text('lead_phone').notNull().default(''),
  leadAddress: text('lead_address').notNull().default(''),
  leadCity: text('lead_city').notNull().default(''),
  leadState: text('lead_state').notNull().default(''),
  leadOrigin: text('lead_origin').notNull().default('whatsapp').$type<LeadOrigin>(),
  leadInterestCategoryId: integer('lead_interest_category_id').references(() => categories.id, { onUpdate: 'cascade' }),
  leadInterestCategoryName: text('lead_interest_category_name').notNull().default(''),
  customerId: integer('customer_id').references(() => customers.id, { onUpdate: 'cascade' }),
  customerName: text('customer_name').notNull().default(''),
  customerDocument: text('customer_document').notNull().default(''),
  customerEmail: text('customer_email').notNull().default(''),
  customerPhone: text('customer_phone').notNull().default(''),
  customerAddress: text('customer_address').notNull().default(''),
  customerCity: text('customer_city').notNull().default(''),
  customerState: text('customer_state').notNull().default(''),
  sellerId: integer('seller_id').references(() => staffUsers.id, { onUpdate: 'cascade' }),
  sellerName: text('seller_name').notNull().default(''),
  sellerEmail: text('seller_email').notNull().default(''),
  sellerPhone: text('seller_phone').notNull().default(''),
  billingPeriod: text('billing_period')
    .notNull()
    .default('daily')
    .$type<RentalBillingPeriod>(),
  rentalPeriodCount: integer('rental_period_count').notNull().default(1),
  startDate: date('start_date', { mode: 'string' }).notNull().defaultNow(),
  validUntil: date('valid_until', { mode: 'string' }),
  deliveryAddress: text('delivery_address').notNull().default(''),
  worksiteAddress: text('worksite_address').notNull().default(''),
  notes: text('notes').notNull().default(''),
  subtotalCents: integer('subtotal_cents').notNull().default(0),
  shippingCents: integer('shipping_cents').notNull().default(0),
  discountCents: integer('discount_cents').notNull().default(0),
  surchargeCents: integer('surcharge_cents').notNull().default(0),
  totalCents: integer('total_cents').notNull().default(0),
  status: text('status').notNull().default('draft').$type<RentalQuoteStatus>(),
  /** Situação anterior de um orçamento recusado porque o atendimento foi perdido (volta se reabrir). */
  leadLostStatus: text('lead_lost_status').$type<'draft' | 'sent'>(),
  /** Link de leitura do orçamento gerado pelo site (sem login). */
  publicToken: uuid('public_token'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [
  uniqueIndex('rental_quotes_quote_number_key').on(table.quoteNumber),
  index('rental_quotes_quote_number_idx').on(table.quoteNumber),
  index('rental_quotes_lead_id_idx').on(table.leadId),
  index('rental_quotes_customer_id_idx').on(table.customerId),
  index('rental_quotes_seller_id_idx').on(table.sellerId),
  index('rental_quotes_status_idx').on(table.status),
  check('rental_quotes_billing_period_check', sql`${table.billingPeriod} in ('daily', 'weekly', 'fortnightly', 'monthly')`),
  check('rental_quotes_rental_period_count_check', sql`${table.rentalPeriodCount} > 0`),
  check('rental_quotes_status_check', sql`${table.status} in ('draft', 'sent', 'approved', 'rejected', 'expired')`),
  check('rental_quotes_lead_origin_check', sql`${table.leadOrigin} in ('indicacao', 'google', 'instagram', 'facebook', 'visita_comercial', 'ligacao_comercial', 'cliente', 'loja', 'whatsapp', 'site')`),
  check('rental_quotes_amounts_check', sql`${table.subtotalCents} >= 0 and ${table.shippingCents} >= 0 and ${table.totalCents} >= 0`),
  check('rental_quotes_discount_cents_check', sql`${table.discountCents} >= 0`),
  check('rental_quotes_surcharge_cents_check', sql`${table.surchargeCents} >= 0`),
]);

export const leadImportHistory = pgTable('lead_import_history', {
  leadId: integer('lead_id').primaryKey().references(() => leads.id, {onDelete: 'restrict'}),
  sourceId: text('source_id').notNull(),
  negotiationKey: uuid('negotiation_key').notNull(),
  batchId: uuid('batch_id').notNull(),
  sheetName: text('sheet_name').notNull(),
  sourceRow: integer('source_row').notNull(),
  originalInterest: text('original_interest').notNull().default(''),
  originalOwner: text('original_owner').notNull().default(''),
  originalReference: text('original_reference').notNull().default(''),
  originalAmountCents: bigint('original_amount_cents', {mode: 'number'}),
  originalAttendedDate: text('original_attended_date').notNull().default(''),
  originalClosedDate: text('original_closed_date').notNull().default(''),
  originalStage: text('original_stage').notNull().default(''),
  confirmedQuoteId: integer('confirmed_quote_id').references(() => rentalQuotes.id, {onDelete: 'restrict'}),
  confirmedContractId: integer('confirmed_contract_id').references(() => rentalContracts.id, {onDelete: 'restrict'}),
  importedAt: timestamp('imported_at', {withTimezone: true, mode: 'string'}).notNull().defaultNow(),
}, table => [uniqueIndex('lead_import_history_source_id_negotiation_key_key').on(table.sourceId, table.negotiationKey)]);

export const rentalQuoteItems = pgTable('rental_quote_items', {
  id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
  quoteId: integer('quote_id')
    .notNull()
    .references(() => rentalQuotes.id, { onDelete: 'cascade' }),
  equipmentId: integer('equipment_id')
    .notNull()
    .references(() => equipments.id, { onUpdate: 'cascade' }),
  equipmentName: text('equipment_name').notNull(),
  quantity: integer('quantity').notNull().default(1),
  billingPeriod: text('billing_period')
    .notNull()
    .default('daily')
    .$type<RentalBillingPeriod>(),
  unitPriceCents: integer('unit_price_cents').notNull().default(0),
  totalPriceCents: integer('total_price_cents').notNull().default(0),
  assetValueCents: integer('asset_value_cents').notNull().default(0),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: createdAt(),
}, (table) => [
  index('rental_quote_items_quote_id_idx').on(table.quoteId),
  check('rental_quote_items_quantity_check', sql`${table.quantity} > 0`),
  check('rental_quote_items_billing_period_check', sql`${table.billingPeriod} in ('daily', 'weekly', 'fortnightly', 'monthly')`),
  check('rental_quote_items_unit_price_cents_check', sql`${table.unitPriceCents} >= 0`),
  check('rental_quote_items_total_price_cents_check', sql`${table.totalPriceCents} >= 0`),
  check('rental_quote_items_asset_value_cents_check', sql`${table.assetValueCents} >= 0`),
]);
