import type { DbAdapter } from './types.js';

interface CandidateCustomerRow {
  id: number;
  khata_balance: number;
  last_transaction_at: string | null;
  created_at?: string | null;
  archived?: number | null;
  archive_exempt?: number | null;
}

function parseTimestampMs(raw?: string | null): number | null {
  const clean = String(raw || '').trim();
  if (!clean) return null;
  const iso = clean.includes('T') ? clean : `${clean.replace(' ', 'T')}Z`;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Automatically archive customer accounts that have been inactive for more than 3 months
 * and have zero remaining debt (`khata_balance <= 0`). Customers with any debt remain active.
 */
export async function archiveInactiveZeroDebtCustomers(
  db: DbAdapter,
  nowMs: number = Date.now()
): Promise<{ archivedIds: number[]; archivedCount: number }> {
  const cutoff = new Date(nowMs);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - 3);
  const cutoffMs = cutoff.getTime();
  const nowIso = new Date(nowMs).toISOString().replace('T', ' ').slice(0, 19);

  let candidates: CandidateCustomerRow[] = [];
  try {
    candidates = await db.all<CandidateCustomerRow>(
      `SELECT id, khata_balance, last_transaction_at, created_at, archived, archive_exempt
       FROM khata_customers
       WHERE COALESCE(archived, 0) = 0
         AND COALESCE(archive_exempt, 0) = 0
         AND khata_balance <= 0`
    );
  } catch {
    // Fallback if legacy test schema lacks created_at / archive_exempt before migration
    candidates = await db.all<CandidateCustomerRow>(
      `SELECT id, khata_balance, last_transaction_at, archived
       FROM khata_customers
       WHERE COALESCE(archived, 0) = 0
         AND khata_balance <= 0`
    );
  }

  const archivedIds: number[] = [];
  for (const row of candidates) {
    if (Number(row.khata_balance || 0) > 0) continue;
    const activityMs =
      parseTimestampMs(row.last_transaction_at) ?? parseTimestampMs(row.created_at);
    if (activityMs !== null && activityMs < cutoffMs) {
      archivedIds.push(Number(row.id));
    }
  }

  if (archivedIds.length > 0) {
    await db.batch(
      archivedIds.map((id) => ({
        sql: `UPDATE khata_customers
              SET archived = 1,
                  archived_at = COALESCE(archived_at, ?)
              WHERE id = ? AND khata_balance <= 0`,
        params: [nowIso, id],
      }))
    );
  }

  return {
    archivedIds,
    archivedCount: archivedIds.length,
  };
}
