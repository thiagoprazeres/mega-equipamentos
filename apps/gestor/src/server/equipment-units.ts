import { sql } from 'drizzle-orm';
import { nextAssetTags } from './asset-tags';
import { getDb } from './db/client';

/**
 * Unidades físicas de equipamento (issue #6): cada máquina com patrimônio,
 * nº de série, situação e o contrato em que está. Os modelos controlados por
 * unidade têm o total e a manutenção contados pelo banco (gatilhos da migration).
 */

export type UnitStatus = 'available' | 'maintenance' | 'retired';
export type EquipmentTracking = 'quantity' | 'unit';

export interface EquipmentUnit {
  id: number;
  equipmentId: number;
  equipmentName: string;
  category: string;
  assetTag: string;
  serialNumber: string;
  status: UnitStatus;
  /** Situação na prática: "rented" quando está fora num contrato ativo. */
  situation: UnitStatus | 'rented';
  acquiredOn: string | null;
  assetValueCents: number;
  notes: string;
  contract: { id: number; number: string; customer: string; outAt: string; endDate: string } | null;
}

export interface UnitHistoryEntry {
  contractId: number; contractNumber: string; customer: string; status: string;
  outAt: string; returnedAt: string | null;
}

const UNIT_STATUSES: readonly UnitStatus[] = ['available', 'maintenance', 'retired'];

function httpError(statusCode: number, message: string) {
  const error = new Error(message) as Error & { statusCode: number };
  error.statusCode = statusCode;
  return error;
}

function validId(value: unknown, label: string): number {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw httpError(400, `${label} inválido.`);
  return id;
}

function text(value: unknown, max: number, label: string): string {
  const v = typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
  if (v.length > max) throw httpError(400, `${label}: no máximo ${max} caracteres.`);
  return v;
}

const unitSelect = sql`
  select u.id, u.equipment_id as "equipmentId", e.nome as "equipmentName", coalesce(cat.nome, '') as category,
    u.asset_tag as "assetTag", u.serial_number as "serialNumber", u.status,
    u.acquired_on::text as "acquiredOn", u.asset_value_cents::bigint as "assetValueCents", u.notes,
    c.id as "contractId", c.contract_number as "contractNumber", c.customer_name as "customer",
    to_char(iu.out_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "outAt", c.end_date::text as "endDate"
  from public.equipment_units u
  join public.equipments e on e.id = u.equipment_id
  left join public.categories cat on cat.id = e.category_id
  left join public.rental_contract_item_units iu on iu.unit_id = u.id and iu.returned_at is null
  left join public.rental_contract_items i on i.id = iu.contract_item_id
  left join public.rental_contracts c on c.id = i.contract_id`;

function mapUnit(r: Record<string, unknown>): EquipmentUnit {
  const status = String(r['status']) as UnitStatus;
  const contract = r['contractId'] == null ? null : {
    id: Number(r['contractId']), number: String(r['contractNumber'] ?? ''), customer: String(r['customer'] ?? ''),
    outAt: String(r['outAt']), endDate: String(r['endDate'] ?? ''),
  };
  return {
    id: Number(r['id']), equipmentId: Number(r['equipmentId']), equipmentName: String(r['equipmentName']),
    category: String(r['category']), assetTag: String(r['assetTag']), serialNumber: String(r['serialNumber']),
    status, situation: contract && status !== 'retired' ? 'rented' : status,
    acquiredOn: r['acquiredOn'] ? String(r['acquiredOn']) : null,
    assetValueCents: Number(r['assetValueCents']), notes: String(r['notes']), contract,
  };
}

export async function listUnits(equipmentId?: number): Promise<EquipmentUnit[]> {
  const filter = equipmentId ? sql`where u.equipment_id = ${validId(equipmentId, 'Equipamento')}` : sql``;
  const rows = await getDb().execute(sql`${unitSelect} ${filter} order by cat.nome nulls last, e.nome, u.asset_tag`);
  return rows.map(mapUnit);
}

async function unitById(id: number): Promise<EquipmentUnit> {
  const rows = await getDb().execute(sql`${unitSelect} where u.id = ${id}`);
  if (!rows.length) throw httpError(404, 'Unidade não encontrada.');
  return mapUnit(rows[0]);
}

export async function unitHistory(unitId: number): Promise<UnitHistoryEntry[]> {
  const id = validId(unitId, 'Unidade');
  const rows = await getDb().execute(sql`
    select c.id as "contractId", c.contract_number as "contractNumber", c.customer_name as customer, c.status,
      to_char(iu.out_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "outAt", to_char(iu.returned_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "returnedAt"
    from public.rental_contract_item_units iu
    join public.rental_contract_items i on i.id = iu.contract_item_id
    join public.rental_contracts c on c.id = i.contract_id
    where iu.unit_id = ${id}
    order by iu.out_at desc`);
  return rows.map(r => ({
    contractId: Number(r['contractId']), contractNumber: String(r['contractNumber']), customer: String(r['customer']),
    status: String(r['status']), outAt: String(r['outAt']), returnedAt: r['returnedAt'] ? String(r['returnedAt']) : null,
  }));
}

function unitPayload(input: Record<string, unknown>) {
  const assetTag = text(input['assetTag'], 40, 'Patrimônio');
  if (!assetTag) throw httpError(400, 'Informe o patrimônio da unidade.');
  const status = (input['status'] ?? 'available') as UnitStatus;
  if (!UNIT_STATUSES.includes(status)) throw httpError(400, 'Situação inválida.');
  const acquired = text(input['acquiredOn'], 10, 'Data de aquisição');
  if (acquired && !/^\d{4}-\d{2}-\d{2}$/.test(acquired)) throw httpError(400, 'Data de aquisição inválida.');
  const cents = Number(input['assetValueCents'] ?? 0);
  if (!Number.isSafeInteger(cents) || cents < 0 || cents > 2147483647) throw httpError(400, 'Valor patrimonial inválido.');
  return {
    assetTag, serialNumber: text(input['serialNumber'], 80, 'Nº de série'), status,
    acquiredOn: acquired || null, assetValueCents: cents, notes: text(input['notes'], 2000, 'Observações'),
  };
}

async function ensureTagFree(tag: string, exceptId?: number) {
  const rows = await getDb().execute(sql`
    select 1 from public.equipment_units where upper(trim(asset_tag)) = upper(${tag})
      and (${exceptId ?? null}::int is null or id <> ${exceptId ?? null}::int) limit 1`);
  if (rows.length) throw httpError(409, `O patrimônio ${tag} já está em outra unidade.`);
}

export async function createUnit(equipmentId: number, input: Record<string, unknown>) {
  const eqId = validId(equipmentId, 'Equipamento');
  const p = unitPayload(input);
  await ensureTagFree(p.assetTag);
  const rows = await getDb().execute(sql`
    insert into public.equipment_units (equipment_id, asset_tag, serial_number, status, acquired_on, asset_value_cents, notes)
    select id, ${p.assetTag}, ${p.serialNumber}, ${p.status}, ${p.acquiredOn}::date, ${p.assetValueCents}, ${p.notes}
    from public.equipments where id = ${eqId}
    returning id`);
  if (!rows.length) throw httpError(404, 'Equipamento não encontrado.');
  return unitById(Number(rows[0]['id']));
}

export async function updateUnit(unitId: number, input: Record<string, unknown>) {
  const id = validId(unitId, 'Unidade');
  const p = unitPayload(input);
  await ensureTagFree(p.assetTag, id);
  const current = await unitById(id);
  if (p.status === 'retired' && current.contract) {
    throw httpError(409, `A unidade está no contrato ${current.contract.number}. Registre a devolução antes de dar baixa.`);
  }
  await getDb().execute(sql`
    update public.equipment_units set asset_tag = ${p.assetTag}, serial_number = ${p.serialNumber}, status = ${p.status},
      acquired_on = ${p.acquiredOn}::date, asset_value_cents = ${p.assetValueCents}, notes = ${p.notes}
    where id = ${id}`);
  return unitById(id);
}

/** Exclui só unidade cadastrada por engano (sem histórico); as demais recebem baixa. */
export async function deleteUnit(unitId: number) {
  const id = validId(unitId, 'Unidade');
  const used = await getDb().execute(sql`select 1 from public.rental_contract_item_units where unit_id = ${id} limit 1`);
  if (used.length) throw httpError(409, 'A unidade já saiu em contrato. Use "Baixada" em vez de excluir.');
  const rows = await getDb().execute(sql`delete from public.equipment_units where id = ${id} returning id`);
  if (!rows.length) throw httpError(404, 'Unidade não encontrada.');
  return { ok: true };
}

/**
 * Muda o modo de controle. Ao passar para "por unidade" sem unidades cadastradas,
 * cria uma unidade para cada peça do total atual, com patrimônio sugerido.
 */
export async function setTracking(equipmentId: number, input: Record<string, unknown>) {
  const id = validId(equipmentId, 'Equipamento');
  const tracking = input['tracking'];
  if (tracking !== 'quantity' && tracking !== 'unit') throw httpError(400, 'Modo de controle inválido.');
  return getDb().transaction(async tx => {
    const [eq] = await tx.execute(sql`
      select e.id, e.stock_quantity::int as total, e.maintenance_quantity::int as maintenance, e.tracking,
        e.asset_value_cents::int as "assetCents", coalesce(c.category_code, '') as cat, e.equipment_code as code
      from public.equipments e left join public.categories c on c.id = e.category_id
      where e.id = ${id} for update of e`);
    if (!eq) throw httpError(404, 'Equipamento não encontrado.');
    let created = 0;
    if (tracking === 'unit' && eq['tracking'] !== 'unit') {
      const total = Number(eq['total']);
      const [{ n }] = await tx.execute(sql`select count(*)::int as n from public.equipment_units where equipment_id = ${id}`);
      if (Number(n) === 0 && total > 0) {
        if (total > 200) throw httpError(400, 'Total acima de 200 peças: confira a quantidade antes de controlar por unidade.');
        const prefix = eq['cat'] && eq['code'] ? `${eq['cat']}.${eq['code']}` : `EQ${id}`;
        const existing = await tx.execute(sql`select asset_tag from public.equipment_units where asset_tag like ${prefix + '-%'}`);
        const tags = nextAssetTags(prefix, existing.map(r => String(r['asset_tag'])), total);
        const maintenance = Math.min(Number(eq['maintenance']), total);
        await tx.execute(sql`
          insert into public.equipment_units (equipment_id, asset_tag, status, asset_value_cents)
          values ${sql.join(tags.map((t, i) => sql`(${id}, ${t}, ${i < maintenance ? 'maintenance' : 'available'}, ${Number(eq['assetCents'])})`), sql`, `)}`);
        created = tags.length;
      }
    }
    if (tracking === 'quantity' && eq['tracking'] === 'unit') {
      const [{ n }] = await tx.execute(sql`
        select count(*)::int as n from public.rental_contract_item_units iu
        join public.equipment_units u on u.id = iu.unit_id where u.equipment_id = ${id} and iu.returned_at is null`);
      if (Number(n) > 0) throw httpError(409, 'Há unidades deste modelo em contratos. Registre as devoluções antes.');
    }
    await tx.execute(sql`update public.equipments set tracking = ${tracking}, updated_at = now() where id = ${id}`);
    return { tracking, created };
  });
}

export interface ContractUnitItem {
  itemId: number; equipmentId: number; equipmentName: string; quantity: number;
  /** Unidades que estão com o cliente agora. */
  assigned: { unitId: number; assetTag: string; outAt: string }[];
  /** Unidades que já saíram neste item e voltaram. */
  returned: { unitId: number; assetTag: string; outAt: string; returnedAt: string }[];
  /** Unidades que podem ser indicadas: disponíveis e fora de outro contrato, mais as já indicadas aqui. */
  options: { unitId: number; assetTag: string; serialNumber: string }[];
}

/** Itens de um contrato cujos equipamentos são controlados por unidade, com as unidades de cada um. */
export async function contractUnits(contractId: number): Promise<ContractUnitItem[]> {
  const id = validId(contractId, 'Contrato');
  const db = getDb();
  const items = await db.execute(sql`
    select i.id as "itemId", i.equipment_id as "equipmentId", coalesce(nullif(i.equipment_name, ''), e.nome) as "equipmentName",
      i.quantity::int as quantity
    from public.rental_contract_items i join public.equipments e on e.id = i.equipment_id
    where i.contract_id = ${id} and e.tracking = 'unit'
    order by i.sort_order, i.id`);
  if (!items.length) return [];
  const itemIds = items.map(r => Number(r['itemId']));
  const equipmentIds = [...new Set(items.map(r => Number(r['equipmentId'])))];
  const [links, options] = await Promise.all([
    db.execute(sql`
      select iu.contract_item_id as "itemId", u.id as "unitId", u.asset_tag as "assetTag",
        to_char(iu.out_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "outAt", to_char(iu.returned_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "returnedAt"
      from public.rental_contract_item_units iu join public.equipment_units u on u.id = iu.unit_id
      where iu.contract_item_id in (${sql.join(itemIds.map(v => sql`${v}`), sql`, `)})
      order by u.asset_tag, iu.out_at`),
    db.execute(sql`
      select u.id as "unitId", u.equipment_id as "equipmentId", u.asset_tag as "assetTag", u.serial_number as "serialNumber",
        (select iu.contract_item_id from public.rental_contract_item_units iu where iu.unit_id = u.id and iu.returned_at is null) as "openItem"
      from public.equipment_units u
      where u.equipment_id in (${sql.join(equipmentIds.map(v => sql`${v}`), sql`, `)}) and u.status = 'available'
      order by u.asset_tag`),
  ]);
  return items.map(r => {
    const itemId = Number(r['itemId']), equipmentId = Number(r['equipmentId']);
    const mine = links.filter(l => Number(l['itemId']) === itemId);
    const assigned = mine.filter(l => !l['returnedAt'])
      .map(l => ({ unitId: Number(l['unitId']), assetTag: String(l['assetTag']), outAt: String(l['outAt']) }));
    return {
      itemId, equipmentId, equipmentName: String(r['equipmentName']), quantity: Number(r['quantity']),
      assigned,
      returned: mine.filter(l => l['returnedAt']).map(l => ({
        unitId: Number(l['unitId']), assetTag: String(l['assetTag']), outAt: String(l['outAt']), returnedAt: String(l['returnedAt']),
      })),
      options: [
        ...assigned.map(a => ({ unitId: a.unitId, assetTag: a.assetTag, serialNumber: '' })),
        ...options.filter(o => Number(o['equipmentId']) === equipmentId && o['openItem'] == null)
          .map(o => ({ unitId: Number(o['unitId']), assetTag: String(o['assetTag']), serialNumber: String(o['serialNumber']) })),
      ],
    };
  });
}

/**
 * Indica quais unidades saíram num item do contrato. Substitui as que estão
 * abertas nesse item: as removidas voltam para a empresa.
 */
export async function assignContractUnits(contractId: number, input: Record<string, unknown>) {
  const id = validId(contractId, 'Contrato');
  const itemId = validId(input['itemId'], 'Item');
  const unitIds = Array.isArray(input['unitIds']) ? [...new Set(input['unitIds'].map(v => validId(v, 'Unidade')))] : null;
  if (!unitIds) throw httpError(400, 'Selecione as unidades.');
  await getDb().transaction(async tx => {
    const [item] = await tx.execute(sql`
      select i.id, i.equipment_id as "equipmentId", i.quantity::int as quantity, c.status, e.tracking
      from public.rental_contract_items i
      join public.rental_contracts c on c.id = i.contract_id
      join public.equipments e on e.id = i.equipment_id
      where i.id = ${itemId} and i.contract_id = ${id} for update of c`);
    if (!item) throw httpError(404, 'Item do contrato não encontrado.');
    if (item['status'] !== 'active' && item['status'] !== 'draft') {
      throw httpError(409, 'Só dá para indicar unidades em contrato ativo ou em rascunho.');
    }
    if (unitIds.length > Number(item['quantity'])) {
      throw httpError(400, `O item tem ${item['quantity']} peça(s); selecione no máximo isso.`);
    }
    if (unitIds.length) {
      const units = await tx.execute(sql`
        select u.id, u.asset_tag as tag, u.equipment_id as "equipmentId", u.status,
          (select i2.contract_id from public.rental_contract_item_units iu
             join public.rental_contract_items i2 on i2.id = iu.contract_item_id
           where iu.unit_id = u.id and iu.returned_at is null and iu.contract_item_id <> ${itemId} limit 1) as "elsewhere"
        from public.equipment_units u where u.id in (${sql.join(unitIds.map(v => sql`${v}`), sql`, `)})
        for update of u`);
      if (units.length !== unitIds.length) throw httpError(404, 'Unidade não encontrada.');
      for (const u of units) {
        if (Number(u['equipmentId']) !== Number(item['equipmentId'])) throw httpError(400, `A unidade ${u['tag']} é de outro equipamento.`);
        if (u['status'] === 'retired') throw httpError(409, `A unidade ${u['tag']} foi baixada.`);
        if (u['status'] === 'maintenance') throw httpError(409, `A unidade ${u['tag']} está em manutenção.`);
        if (u['elsewhere'] != null) throw httpError(409, `A unidade ${u['tag']} está em outro contrato.`);
      }
    }
    const keep = unitIds.length ? sql`and unit_id not in (${sql.join(unitIds.map(v => sql`${v}`), sql`, `)})` : sql``;
    // Removida por engano logo depois de indicada: some sem deixar histórico.
    await tx.execute(sql`delete from public.rental_contract_item_units
      where contract_item_id = ${itemId} and returned_at is null and out_at > now() - interval '1 day' ${keep}`);
    await tx.execute(sql`update public.rental_contract_item_units set returned_at = greatest(now(), out_at)
      where contract_item_id = ${itemId} and returned_at is null ${keep}`);
    for (const unitId of unitIds) {
      await tx.execute(sql`insert into public.rental_contract_item_units (contract_item_id, unit_id)
        select ${itemId}, ${unitId} where not exists (
          select 1 from public.rental_contract_item_units where contract_item_id = ${itemId} and unit_id = ${unitId} and returned_at is null)`);
    }
  });
  return contractUnits(id);
}
