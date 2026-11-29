import { SCHEMA_SQL, SEED_SQL } from './sql.js';
import { splitSqlStatements, type D1DatabaseLike, type DbAdapter, type SqlParam, type SqlRunResult } from './types.js';

let d1SchemaVerified = false;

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

  async exec(sqlScript: string): Promise<void> {
    const stmts = splitSqlStatements(sqlScript);
    if (stmts.length === 0) return;
    await this.d1.batch(stmts.map((s) => this.d1.prepare(s)));
  }

  private async ensureUpgrades(): Promise<void> {
    if (d1SchemaVerified) return;
    const upgrades = [
      "ALTER TABLE skus ADD COLUMN gst_rate REAL NOT NULL DEFAULT 5",
      "ALTER TABLE skus ADD COLUMN hsn_code TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE khata_customers ADD COLUMN email TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE khata_customers ADD COLUMN gstin TEXT NOT NULL DEFAULT ''",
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
    ];
    for (const stmt of upgrades) {
      try {
        await this.run(stmt);
      } catch {
        // Column or table already exists
      }
    }
    d1SchemaVerified = true;
  }

  async ensureSeeded(): Promise<void> {
    if (this.seeded) return;
    try {
      const [countRow, dealsRow] = await Promise.all([
        this.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM skus'),
        this.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM crm_deals'),
      ]);
      if (countRow && Number(countRow.cnt) > 0 && dealsRow && Number(dealsRow.cnt) > 0) {
        await this.ensureUpgrades();
        this.seeded = true;
        return;
      }
    } catch {
      // Schema not created yet
    }
    await this.resetDemoData();
    this.seeded = true;
  }

  async resetDemoData(): Promise<void> {
    d1SchemaVerified = false;
    this.seeded = false;
    await this.exec(SCHEMA_SQL);
    await this.ensureUpgrades();
    await this.exec(SEED_SQL);
    let check = await this.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM skus');
    if (!check || Number(check.cnt) <= 0) {
      await this.exec(SEED_SQL);
      check = await this.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM skus');
      if (!check || Number(check.cnt) <= 0) {
        d1SchemaVerified = false;
        throw new Error('D1 demo seed verification failed: skus table is empty after seeding.');
      }
    }
    d1SchemaVerified = true;
    this.seeded = true;
  }
}
