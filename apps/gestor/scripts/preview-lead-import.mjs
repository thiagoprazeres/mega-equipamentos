import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import postgres from 'postgres';

// Preview only. Stable keys are assigned during reconciliation and kept in the manifest.
const manifest = JSON.parse(await readFile(process.argv[2], 'utf8'));
const { DB_URL } = JSON.parse(execFileSync('supabase', ['status', '--workdir', 'tmp/preview', '-o', 'json'], {encoding: 'utf8'}));
const url = new URL(DB_URL);
if (url.hostname !== '127.0.0.1' || url.port !== '55422') throw new Error('Banco de prévia obrigatório.');
const db = postgres(DB_URL, { max: 1 });
try {
  const result = await db.begin(async tx => {
    let inserted = 0;
    for (const row of manifest.rows) {
      await tx`select pg_advisory_xact_lock(hashtextextended(${manifest.sourceId + ':' + row.key}, 0))`;
      const [existing] = await tx`select lead_id from lead_import_history where source_id = ${manifest.sourceId} and negotiation_key = ${row.key}`;
      if (existing) continue;
      if (!row.name?.trim()) throw new Error('Nome obrigatório na linha ' + row.sourceRow);
      // Ambiguous dates stay in history until reviewed; they never imply a won negotiation.
      const finalStage = ['Fechado', 'Perdido'].includes(row.stage);
      const closed = finalStage && row.closedOn && (!row.attendedOn || row.closedOn >= row.attendedOn) ? row.closedOn : null;
      const [lead] = await tx`insert into leads (nome, contact_name, attended_on, closed_on, stage, next_action, equipment_id, owner_id)
        values (${row.name}, ${row.contactName || ''}, ${row.attendedOn || null}, ${closed},
        ${row.stage}, ${row.nextAction || ''}, ${row.equipmentId ?? null}, ${row.ownerId ?? null}) returning id`;
      await tx`insert into lead_import_history (lead_id, source_id, negotiation_key, batch_id, sheet_name, source_row,
        original_interest, original_owner, original_reference, original_amount_cents, original_attended_date,
        original_closed_date, original_stage, confirmed_quote_id, confirmed_contract_id)
        values (${lead.id}, ${manifest.sourceId}, ${row.key}, ${manifest.batchId}, ${manifest.sheet}, ${row.sourceRow},
        ${row.interest || ''}, ${row.owner || ''}, ${row.reference || ''}, ${row.amountCents ?? null},
        ${row.rawAttendedDate ?? row.attendedOn ?? ''}, ${row.rawClosedDate ?? row.closedOn ?? ''}, ${row.rawStage ?? row.stage},
        ${row.confirmedQuoteId ?? null}, ${row.confirmedContractId ?? null})`;
      inserted++;
    }
    return { inserted, skipped: manifest.rows.length - inserted };
  });
  console.log(result);
} finally {
  await db.end();
}
