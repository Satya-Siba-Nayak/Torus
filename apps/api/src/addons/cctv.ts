import type { DbAdapter } from '@torus/db';
import type { CctvAlert, CctvCamera, CctvEvent, CctvInterest, CctvSnapshot, CctvZone } from '@torus/shared';

const DEMO_SEED = `
INSERT INTO cctv_cameras (id, name, location, stream_label, status) VALUES
  (1, 'Aisle cam', 'Snacks & dairy aisle', 'Demo replay · aisle', 'demo'),
  (2, 'Counter cam', 'Billing counter', 'Demo replay · counter', 'demo'),
  (3, 'Door cam', 'Shop entrance', 'Demo replay · door', 'demo');

INSERT INTO cctv_zones (id, camera_id, name, kind, sku_id, category, x, y, w, h) VALUES
  (1, 1, 'Biscuit shelf', 'shelf', 13, 'Snacks', 6, 14, 28, 34),
  (2, 1, 'Dairy chiller', 'shelf', 1, 'Dairy', 38, 12, 26, 38),
  (3, 1, 'Atta stack', 'shelf', 6, 'Staples', 68, 16, 26, 32),
  (4, 1, 'Maggi rack', 'shelf', 12, 'Snacks', 68, 54, 26, 28),
  (5, 2, 'Billing counter', 'counter', NULL, NULL, 18, 28, 64, 44),
  (6, 3, 'Exit door', 'door', NULL, NULL, 30, 22, 40, 56);

INSERT INTO cctv_events (camera_id, zone_id, track_label, event_type, dwell_seconds, sku_id, sku_name, created_at) VALUES
  (1, 1, 'Visitor A', 'dwell', 22, 13, 'Parle-G Gold Biscuits 100g', datetime('now', '-18 minutes')),
  (1, 2, 'Visitor B', 'dwell', 14, 1, 'Amul Taaza Toned Milk 500ml', datetime('now', '-12 minutes')),
  (1, 2, 'Visitor B', 'pickup', 14, 1, 'Amul Taaza Toned Milk 500ml', datetime('now', '-11 minutes')),
  (2, 5, 'Visitor B', 'counter', 8, 1, 'Amul Taaza Toned Milk 500ml', datetime('now', '-9 minutes')),
  (1, 3, 'Visitor C', 'dwell', 19, 6, 'Aashirvaad Shudh Chakki Atta 5kg', datetime('now', '-7 minutes')),
  (1, 4, 'Visitor D', 'dwell', 11, 12, 'Maggi 2-Minute Masala Noodles 70g', datetime('now', '-4 minutes')),
  (1, 4, 'Visitor D', 'pickup', 11, 12, 'Maggi 2-Minute Masala Noodles 70g', datetime('now', '-3 minutes')),
  (3, 6, 'Visitor D', 'exit', 0, 12, 'Maggi 2-Minute Masala Noodles 70g', datetime('now', '-2 minutes'));

INSERT INTO cctv_alerts (camera_id, zone_id, track_label, sku_id, sku_name, status, reason, transaction_id, created_at) VALUES
  (3, 6, 'Visitor D', 12, 'Maggi 2-Minute Masala Noodles 70g', 'open', 'Picked Maggi from the rack and left through the door with no matching counter bill.', NULL, datetime('now', '-2 minutes'));
`;

const SCAN_STEPS: Array<{
  cameraId: number;
  zoneId: number;
  track: string;
  skuId: number | null;
  skuName: string | null;
  dwell: number;
  eventType: 'dwell' | 'pickup' | 'counter' | 'exit';
  raiseAlert: boolean;
}> = [
  { cameraId: 1, zoneId: 1, track: 'Visitor A', skuId: 13, skuName: 'Parle-G Gold Biscuits 100g', dwell: 16, eventType: 'dwell', raiseAlert: false },
  { cameraId: 1, zoneId: 2, track: 'Visitor B', skuId: 1, skuName: 'Amul Taaza Toned Milk 500ml', dwell: 12, eventType: 'pickup', raiseAlert: false },
  { cameraId: 2, zoneId: 5, track: 'Visitor B', skuId: 1, skuName: 'Amul Taaza Toned Milk 500ml', dwell: 6, eventType: 'counter', raiseAlert: false },
  { cameraId: 1, zoneId: 4, track: 'Visitor E', skuId: 12, skuName: 'Maggi 2-Minute Masala Noodles 70g', dwell: 9, eventType: 'pickup', raiseAlert: true },
  { cameraId: 1, zoneId: 3, track: 'Visitor C', skuId: 6, skuName: 'Aashirvaad Shudh Chakki Atta 5kg', dwell: 21, eventType: 'dwell', raiseAlert: false },
];

async function recentBillCoversSku(db: DbAdapter, skuName: string): Promise<number | null> {
  const row = await db.get<{ id: number }>(
    `SELECT id FROM transactions
     WHERE undone = 0
       AND created_at >= datetime('now', '-6 hours')
       AND items_json LIKE ?
     ORDER BY id DESC
     LIMIT 1`,
    [`%${skuName}%`]
  );
  return row ? Number(row.id) : null;
}

export async function ensureCctvDemo(db: DbAdapter): Promise<void> {
  if ((await db.getStoreState()) === 'wiped') return;
  const row = await db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM cctv_cameras');
  if (row && Number(row.cnt) > 0) return;
  const skuCheck = await db.get<{ cnt: number }>(
    'SELECT COUNT(*) as cnt FROM skus WHERE id IN (1, 6, 12, 13)'
  );
  if (!skuCheck || Number(skuCheck.cnt) < 4) return;
  await db.exec(DEMO_SEED);
}

export async function loadCctvSnapshot(db: DbAdapter): Promise<CctvSnapshot> {
  await ensureCctvDemo(db);
  const cameras = await db.all<CctvCamera>('SELECT * FROM cctv_cameras ORDER BY id');
  const zones = await db.all<CctvZone>('SELECT * FROM cctv_zones ORDER BY id');
  const events = await db.all<CctvEvent>(
    'SELECT * FROM cctv_events ORDER BY datetime(created_at) DESC, id DESC LIMIT 24'
  );
  const alerts = await db.all<CctvAlert>(
    'SELECT * FROM cctv_alerts ORDER BY CASE status WHEN \'open\' THEN 0 ELSE 1 END, datetime(created_at) DESC LIMIT 20'
  );

  const interestRows = await db.all<{
    sku_id: number;
    sku_name: string;
    category: string | null;
    dwell_seconds: number;
    looks: number;
  }>(
    `SELECT e.sku_id as sku_id, e.sku_name as sku_name, z.category as category,
            SUM(e.dwell_seconds) as dwell_seconds, COUNT(*) as looks
     FROM cctv_events e
     LEFT JOIN cctv_zones z ON z.id = e.zone_id
     WHERE e.sku_id IS NOT NULL AND e.event_type IN ('dwell', 'pickup')
     GROUP BY e.sku_id, e.sku_name, z.category
     ORDER BY dwell_seconds DESC
     LIMIT 6`
  );

  const interest: CctvInterest[] = interestRows.map((row) => ({
    sku_id: Number(row.sku_id),
    sku_name: row.sku_name,
    category: row.category,
    dwell_seconds: Number(row.dwell_seconds),
    looks: Number(row.looks),
  }));

  return {
    mode: 'demo',
    note: 'Demo vision. Zones stand in for a detector. A pickup stays open until a counter bill contains that SKU.',
    cameras,
    zones,
    events,
    alerts,
    interest,
    openAlertCount: alerts.filter((alert) => alert.status === 'open').length,
  };
}

export async function runCctvScan(db: DbAdapter): Promise<{ summary: string }> {
  await ensureCctvDemo(db);
  const camCount = await db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM cctv_cameras');
  if (!camCount || Number(camCount.cnt) === 0) {
    return { summary: 'No CCTV cameras configured yet.' };
  }
  const countRow = await db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM cctv_events');
  const step = SCAN_STEPS[Number(countRow?.cnt ?? 0) % SCAN_STEPS.length];
  await db.run(
    `INSERT INTO cctv_events (camera_id, zone_id, track_label, event_type, dwell_seconds, sku_id, sku_name)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [step.cameraId, step.zoneId, step.track, step.eventType, step.dwell, step.skuId, step.skuName]
  );

  if (!step.raiseAlert || !step.skuName || !step.skuId) {
    return { summary: `${step.track} ${step.eventType} at zone ${step.zoneId}${step.skuName ? ` · ${step.skuName}` : ''}` };
  }

  const billId = await recentBillCoversSku(db, step.skuName);
  if (billId) {
    await db.run(
      `INSERT INTO cctv_alerts (camera_id, zone_id, track_label, sku_id, sku_name, status, reason, transaction_id, resolved_at)
       VALUES (?, ?, ?, ?, ?, 'cleared', ?, ?, datetime('now'))`,
      [
        step.cameraId,
        step.zoneId,
        step.track,
        step.skuId,
        step.skuName,
        `Pickup matched counter bill #${billId}.`,
        billId,
      ]
    );
    return { summary: `${step.skuName} pickup matched bill #${billId}` };
  }

  const open = await db.get<{ id: number }>(
    `SELECT id FROM cctv_alerts WHERE status = 'open' AND sku_id = ? LIMIT 1`,
    [step.skuId]
  );
  if (!open) {
    await db.run(
      `INSERT INTO cctv_alerts (camera_id, zone_id, track_label, sku_id, sku_name, status, reason)
       VALUES (?, ?, ?, ?, ?, 'open', ?)`,
      [
        3,
        6,
        step.track,
        step.skuId,
        step.skuName,
        `Picked ${step.skuName} and no matching counter bill was found.`,
      ]
    );
  }
  return { summary: `${step.track} picked ${step.skuName} with no matching bill` };
}

export async function setCctvAlertStatus(
  db: DbAdapter,
  id: number,
  status: 'dismissed' | 'cleared'
): Promise<CctvAlert | null> {
  const existing = await db.get<CctvAlert>('SELECT * FROM cctv_alerts WHERE id = ?', [id]);
  if (!existing) return null;
  let transactionId = existing.transaction_id;
  if (status === 'cleared' && !transactionId) {
    transactionId = await recentBillCoversSku(db, existing.sku_name);
  }
  await db.run(
    `UPDATE cctv_alerts
     SET status = ?, resolved_at = datetime('now'), transaction_id = COALESCE(?, transaction_id)
     WHERE id = ?`,
    [status, transactionId, id]
  );
  return db.get<CctvAlert>('SELECT * FROM cctv_alerts WHERE id = ?', [id]);
}
