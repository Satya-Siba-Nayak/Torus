import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { topUpDemoDataOnAdapter, WIPE_TABLES_SQL } from './seed-data.js';
import { SCHEMA_SQL, SEED_SQL } from './sql.js';
import {
  splitCustomerPhone,
  type DbAdapter,
  type ResetDemoOptions,
  type SqlBatchStatement,
  type SqlParam,
  type SqlRunResult,
  type StoreState,
  type TopUpDemoResult,
  type WipeAllOptions,
} from './types.js';

function loadSqlFile(filename: string, fallback: string): string {
  const candidates = [
    path.resolve(process.cwd(), 'db', filename),
    path.resolve(process.cwd(), '../../db', filename),
    path.resolve('/app/db', filename),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return fs.readFileSync(p, 'utf8');
    }
  }
  return fallback;
}

export class SqliteAdapter implements DbAdapter {
  readonly dialect = 'sqlite' as const;
  private db: DatabaseSync;
  private txContext = new AsyncLocalStorage<{ depth: number }>();
  private txQueue: Promise<void> = Promise.resolve();
  private savepointSeq = 0;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      const dir = path.dirname(dbPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA synchronous = NORMAL;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.db.exec('PRAGMA foreign_keys = ON;');
  }

  async all<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    const rows = stmt.all(...params) as T[];
    return rows.map((row) => ({ ...row }));
  }

  async get<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | null> {
    const stmt = this.db.prepare(sql);
    const row = stmt.get(...params) as T | undefined;
    return row ? { ...row } : null;
  }

  async run(sql: string, params: SqlParam[] = []): Promise<SqlRunResult> {
    const stmt = this.db.prepare(sql);
    const res = stmt.run(...params);
    return {
      changes: Number(res.changes ?? 0),
      lastInsertRowid: Number(res.lastInsertRowid ?? 0),
    };
  }

  async runInTransaction<T>(fn: () => Promise<T>): Promise<T> {
    const existing = this.txContext.getStore();
    if (existing) {
      const spName = `sp_${++this.savepointSeq}`;
      this.db.exec(`SAVEPOINT ${spName}`);
      try {
        const result = await this.txContext.run({ depth: existing.depth + 1 }, fn);
        this.db.exec(`RELEASE SAVEPOINT ${spName}`);
        return result;
      } catch (err) {
        try {
          this.db.exec(`ROLLBACK TO SAVEPOINT ${spName}`);
          this.db.exec(`RELEASE SAVEPOINT ${spName}`);
        } catch {
          // Ignore rollback errors if outer transaction was already aborted
        }
        throw err;
      }
    }

    let releaseLock!: () => void;
    const prev = this.txQueue;
    this.txQueue = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    await prev;

    try {
      this.db.exec('BEGIN IMMEDIATE');
      try {
        const result = await this.txContext.run({ depth: 1 }, fn);
        this.db.exec('COMMIT');
        return result;
      } catch (err) {
        try {
          this.db.exec('ROLLBACK');
        } catch {
          // Ignore rollback errors if transaction is no longer active
        }
        throw err;
      }
    } finally {
      releaseLock();
    }
  }

  async batch(statements: SqlBatchStatement[]): Promise<SqlRunResult[]> {
    if (statements.length === 0) return [];
    return this.runInTransaction(async () => {
      const results: SqlRunResult[] = [];
      for (const { sql, params = [] } of statements) {
        results.push(await this.run(sql, params));
      }
      return results;
    });
  }

  async exec(sqlScript: string): Promise<void> {
    this.db.exec(sqlScript);
  }

  private ensureUpgrades(): void {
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
    ];
    for (const stmt of upgrades) {
      try {
        this.db.exec(stmt);
      } catch {
        // Column or table already exists
      }
    }

    try {
      const rows = this.db
        .prepare('SELECT id, phone, phone_country_code, phone_number FROM khata_customers')
        .all() as Array<{
          id: number;
          phone?: string | null;
          phone_country_code?: string | null;
          phone_number?: string | null;
        }>;
      const upd = this.db.prepare(
        'UPDATE khata_customers SET phone = ?, phone_country_code = ?, phone_number = ? WHERE id = ?'
      );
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
          upd.run(parsed.formatted, parsed.countryCode, parsed.localNumber, r.id);
        }
      }
    } catch {
      // Ignore if khata_customers table does not exist yet
    }
  }

  async getStoreState(): Promise<StoreState> {
    try {
      this.ensureUpgrades();
      const row = await this.get<{ value: string }>(
        "SELECT value FROM store_meta WHERE key = 'store_state'"
      );
      return row?.value === 'wiped' ? 'wiped' : 'seeded';
    } catch {
      return 'seeded';
    }
  }

  async ensureSeeded(): Promise<void> {
    const schema = loadSqlFile('schema.sql', SCHEMA_SQL);
    this.db.exec(schema);
    this.ensureUpgrades();
    const metaRow = await this.get<{ value: string }>(
      "SELECT value FROM store_meta WHERE key = 'store_state'"
    );
    if (metaRow?.value === 'wiped') {
      return;
    }
    const countRow = await this.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM skus');
    if (!countRow || Number(countRow.cnt) === 0) {
      await this.resetDemoData({ preserveShopProfile: true });
    }
  }

  async wipeAllData(options: WipeAllOptions = {}): Promise<void> {
    const schema = loadSqlFile('schema.sql', SCHEMA_SQL);
    this.db.exec(schema);
    this.ensureUpgrades();
    this.db.exec(WIPE_TABLES_SQL);
    if (options.includeShopProfile === true) {
      this.db.exec('DELETE FROM shop_profile;');
    }
    await this.run(
      `INSERT INTO store_meta (key, value, updated_at)
       VALUES ('store_state', 'wiped', datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = 'wiped', updated_at = datetime('now')`
    );
  }

  async resetDemoData(options: ResetDemoOptions = {}): Promise<void> {
    const preserveShopProfile = options.preserveShopProfile !== false;
    const schema = loadSqlFile('schema.sql', SCHEMA_SQL);
    const seed = loadSqlFile('seed.sql', SEED_SQL);
    this.db.exec(schema);
    this.ensureUpgrades();
    this.db.exec(seed);
    if (!preserveShopProfile) {
      this.db.exec('DELETE FROM shop_profile;');
    }
    await this.run(
      `INSERT INTO store_meta (key, value, updated_at)
       VALUES ('store_state', 'seeded', datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = 'seeded', updated_at = datetime('now')`
    );
  }

  async topUpDemoData(): Promise<TopUpDemoResult> {
    const schema = loadSqlFile('schema.sql', SCHEMA_SQL);
    this.db.exec(schema);
    this.ensureUpgrades();
    return topUpDemoDataOnAdapter(this);
  }

  close(): void {
    this.db.close();
  }
}
