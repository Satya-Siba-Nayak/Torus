import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA_SQL, SEED_SQL } from './sql.js';
import type { DbAdapter, SqlParam, SqlRunResult } from './types.js';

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

  async exec(sqlScript: string): Promise<void> {
    this.db.exec(sqlScript);
  }

  private ensureUpgrades(): void {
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
        this.db.exec(stmt);
      } catch {
        // Column or table already exists
      }
    }
  }

  async ensureSeeded(): Promise<void> {
    const schema = loadSqlFile('schema.sql', SCHEMA_SQL);
    this.db.exec(schema);
    this.ensureUpgrades();
    const countRow = await this.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM skus');
    const dealsRow = await this.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM crm_deals');
    if (!countRow || Number(countRow.cnt) === 0 || !dealsRow || Number(dealsRow.cnt) === 0) {
      await this.resetDemoData();
    }
  }

  async resetDemoData(): Promise<void> {
    const schema = loadSqlFile('schema.sql', SCHEMA_SQL);
    const seed = loadSqlFile('seed.sql', SEED_SQL);
    this.db.exec(schema);
    this.ensureUpgrades();
    this.db.exec(seed);
  }

  close(): void {
    this.db.close();
  }
}
