import { topUpDemoDataOnAdapter, WIPE_TABLES_SQL } from './seed-data.js';
import { SCHEMA_SQL, SEED_SQL } from './sql.js';
import {
  splitCustomerPhone,
  splitSqlStatements,
  type D1DatabaseLike,
  type DbAdapter,
  type ResetDemoOptions,
  type SqlBatchStatement,
  type SqlParam,
  type SqlRunResult,
  type StoreState,
  type TopUpDemoResult,
  type WipeAllOptions,
} from './types.js';

let d1SchemaVerified = false;

/** Test-only. A fresh Worker isolate starts with this flag false. */
export function clearD1SchemaCache(): void {
  d1SchemaVerified = false;
}

export class D1Adapter implements DbAdapter {
  readonly dialect = 'd1' as const;
  private seeded = false;

  constructor(private readonly d1: D1DatabaseLike) {}

  async all<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const stmt = this.d1.prepare(sql);
    const bound = params.length > 0 ? stmt.bind(...params) : stmt;
    const res = await bound.all<T>();
    return res.results ?? [];
  }

  async get<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | null> {
    const stmt = this.d1.prepare(sql);
    const bound = params.length > 0 ? stmt.bind(...params) : stmt;
    const row = await bound.first<T>();
    return row ?? null;
  }

  async run(sql: string, params: SqlParam[] = []): Promise<SqlRunResult> {
    const stmt = this.d1.prepare(sql);
    const bound = params.length > 0 ? stmt.bind(...params) : stmt;
    const res = await bound.run();
    return {
      changes: Number(res.meta?.changes ?? 0),
      lastInsertRowid: Number(res.meta?.last_row_id ?? 0),
    };
  }

  async batch(statements: SqlBatchStatement[]): Promise<SqlRunResult[]> {
    if (statements.length === 0) return [];
    const prepared = statements.map(({ sql, params = [] }) => {
      const stmt = this.d1.prepare(sql);
      return params.length > 0 ? stmt.bind(...params) : stmt;
    });
    const results = await this.d1.batch<{ meta?: { changes?: number; last_row_id?: number } }>(
      prepared
    );
    return results.map((res) => ({
      changes: Number(res?.meta?.changes ?? 0),
      lastInsertRowid: Number(res?.meta?.last_row_id ?? 0),
    }));
  }

  async runInTransaction<T>(fn: () => Promise<T>): Promise<T> {
    // Cloudflare D1 does not support explicit SQL BEGIN/COMMIT statements over prepare().run();
    // multi-statement atomicity on D1 is provided via batch().
    return fn();
  }

  async exec(sqlScript: string): Promise<void> {
    const stmts = splitSqlStatements(sqlScript);
    if (stmts.length === 0) return;
    await this.d1.batch(stmts.map((s) => this.d1.prepare(s)));
  }

  private async ensureUpgrades(): Promise<void> {
    if (d1SchemaVerified) return;
    const upgrades = [
      'ALTER TABLE skus ADD COLUMN gst_rate REAL NOT NULL DEFAULT 5',
      "ALTER TABLE skus ADD COLUMN hsn_code TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE skus ADD COLUMN barcode TEXT NOT NULL DEFAULT ''",
      'ALTER TABLE skus ADD COLUMN fridge_id INTEGER DEFAULT NULL',
      "ALTER TABLE fridges ADD COLUMN kind TEXT NOT NULL DEFAULT 'chiller'",
      "ALTER TABLE suppliers ADD COLUMN email TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE khata_customers ADD COLUMN email TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE khata_customers ADD COLUMN gstin TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE khata_customers ADD COLUMN phone_country_code TEXT NOT NULL DEFAULT '+91'",
      "ALTER TABLE khata_customers ADD COLUMN phone_number TEXT NOT NULL DEFAULT ''",
      'ALTER TABLE khata_customers ADD COLUMN archived INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE khata_customers ADD COLUMN archived_at TEXT DEFAULT NULL',
      'ALTER TABLE khata_customers ADD COLUMN archive_exempt INTEGER NOT NULL DEFAULT 0',
      "ALTER TABLE khata_customers ADD COLUMN created_at TEXT NOT NULL DEFAULT ''",
      `CREATE TABLE IF NOT EXISTS email_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        record_type TEXT NOT NULL,
        record_id INTEGER NOT NULL,
        customer_id INTEGER DEFAULT NULL REFERENCES khata_customers(id),
        recipient_email TEXT NOT NULL,
        subject TEXT NOT NULL,
        body TEXT NOT NULL,
        delivery_mode TEXT NOT NULL DEFAULT 'demo_simulated',
        status TEXT NOT NULL DEFAULT 'sent',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS shop_profile (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        shop_name TEXT NOT NULL DEFAULT 'Torus Retail Mart',
        gstin TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        state_name TEXT NOT NULL DEFAULT 'Maharashtra (27)',
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS store_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS cctv_cameras (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        location TEXT NOT NULL,
        stream_label TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'demo',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS cctv_zones (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        camera_id INTEGER NOT NULL REFERENCES cctv_cameras(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        kind TEXT NOT NULL,
        sku_id INTEGER DEFAULT NULL REFERENCES skus(id),
        category TEXT DEFAULT NULL,
        x REAL NOT NULL,
        y REAL NOT NULL,
        w REAL NOT NULL,
        h REAL NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS cctv_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        camera_id INTEGER NOT NULL REFERENCES cctv_cameras(id) ON DELETE CASCADE,
        zone_id INTEGER DEFAULT NULL REFERENCES cctv_zones(id),
        track_label TEXT NOT NULL,
        event_type TEXT NOT NULL,
        dwell_seconds INTEGER NOT NULL DEFAULT 0,
        sku_id INTEGER DEFAULT NULL REFERENCES skus(id),
        sku_name TEXT DEFAULT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS cctv_alerts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        camera_id INTEGER NOT NULL REFERENCES cctv_cameras(id),
        zone_id INTEGER DEFAULT NULL REFERENCES cctv_zones(id),
        track_label TEXT NOT NULL,
        sku_id INTEGER DEFAULT NULL REFERENCES skus(id),
        sku_name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        reason TEXT NOT NULL,
        transaction_id INTEGER DEFAULT NULL REFERENCES transactions(id),
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        resolved_at TEXT DEFAULT NULL
      )`,
      'CREATE INDEX IF NOT EXISTS idx_cctv_events_created ON cctv_events(created_at DESC)',
      'CREATE INDEX IF NOT EXISTS idx_cctv_alerts_status ON cctv_alerts(status, created_at DESC)',
      `CREATE TABLE IF NOT EXISTS employees (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS employee_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        action TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      'CREATE INDEX IF NOT EXISTS idx_employee_logs_created ON employee_logs(created_at DESC)',
      `CREATE TABLE IF NOT EXISTS fridges (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        location TEXT NOT NULL,
        target_min REAL NOT NULL,
        target_max REAL NOT NULL,
        temperature_c REAL NOT NULL,
        door_open INTEGER NOT NULL DEFAULT 0,
        kind TEXT NOT NULL DEFAULT 'chiller',
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    ];
    for (const stmt of upgrades) {
      try {
        await this.run(stmt);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!/duplicate column|already exists|no such table/i.test(msg)) {
          throw err;
        }
      }
    }

    try {
      const rows = await this.all<{
        id: number;
        phone?: string | null;
        phone_country_code?: string | null;
        phone_number?: string | null;
      }>('SELECT id, phone, phone_country_code, phone_number FROM khata_customers');
      const updates: SqlBatchStatement[] = [];
      for (const r of rows) {
        const raw = String(r.phone || '').trim();
        const curCode = String(r.phone_country_code || '').trim();
        const curLocal = String(r.phone_number || '').trim();
        if (!raw && !curLocal) continue;
        const parsed = splitCustomerPhone(raw || `${curCode}${curLocal}`);
        if (
          parsed.formatted &&
          (raw !== parsed.formatted || curCode !== parsed.countryCode || curLocal !== parsed.localNumber)
        ) {
          updates.push({
            sql: 'UPDATE khata_customers SET phone = ?, phone_country_code = ?, phone_number = ? WHERE id = ?',
            params: [parsed.formatted, parsed.countryCode, parsed.localNumber, r.id],
          });
        }
      }
      if (updates.length > 0) {
        await this.batch(updates);
      }
    } catch {
      // Ignore if khata_customers does not exist yet
    }
    d1SchemaVerified = true;
  }

  async getStoreState(): Promise<StoreState> {
    try {
      await this.ensureUpgrades();
      const row = await this.get<{ value: string }>(
        "SELECT value FROM store_meta WHERE key = 'store_state'"
      );
      return row?.value === 'wiped' ? 'wiped' : 'seeded';
    } catch {
      return 'seeded';
    }
  }

  async ensureSeeded(): Promise<void> {
    if (this.seeded) return;
    try {
      await this.ensureUpgrades();
      const metaRow = await this.get<{ value: string }>(
        "SELECT value FROM store_meta WHERE key = 'store_state'"
      );
      if (metaRow?.value === 'wiped') {
        this.seeded = true;
        return;
      }
      const countRow = await this.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM skus');
      if (countRow && Number(countRow.cnt) > 0) {
        this.seeded = true;
        return;
      }
    } catch {
      // Schema not created yet
    }
    await this.resetDemoData({ preserveShopProfile: true });
    this.seeded = true;
  }

  async wipeAllData(options: WipeAllOptions = {}): Promise<void> {
    d1SchemaVerified = false;
    this.seeded = false;
    await this.exec(SCHEMA_SQL);
    await this.ensureUpgrades();
    await this.exec(WIPE_TABLES_SQL);
    if (options.includeShopProfile === true) {
      await this.run('DELETE FROM shop_profile');
    }
    await this.run(
      `INSERT INTO store_meta (key, value, updated_at)
       VALUES ('store_state', 'wiped', datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = 'wiped', updated_at = datetime('now')`
    );
    d1SchemaVerified = true;
    this.seeded = true;
  }

  async resetDemoData(options: ResetDemoOptions = {}): Promise<void> {
    const preserveShopProfile = options.preserveShopProfile !== false;
    d1SchemaVerified = false;
    this.seeded = false;
    await this.exec(SCHEMA_SQL);
    await this.ensureUpgrades();
    await this.exec(SEED_SQL);
    if (!preserveShopProfile) {
      await this.run('DELETE FROM shop_profile');
    }
    await this.run(
      `INSERT INTO store_meta (key, value, updated_at)
       VALUES ('store_state', 'seeded', datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = 'seeded', updated_at = datetime('now')`
    );
    let check = await this.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM skus');
    if (!check || Number(check.cnt) <= 0) {
      await this.exec(SEED_SQL);
      await this.run(
        `INSERT INTO store_meta (key, value, updated_at)
         VALUES ('store_state', 'seeded', datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = 'seeded', updated_at = datetime('now')`
      );
      check = await this.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM skus');
      if (!check || Number(check.cnt) <= 0) {
        d1SchemaVerified = false;
        throw new Error('D1 demo seed verification failed: skus table is empty after seeding.');
      }
    }
    d1SchemaVerified = true;
    this.seeded = true;
  }

  async topUpDemoData(): Promise<TopUpDemoResult> {
    if (!d1SchemaVerified) {
      await this.exec(SCHEMA_SQL);
      await this.ensureUpgrades();
    }
    const result = await topUpDemoDataOnAdapter(this);
    this.seeded = true;
    return result;
  }
}
