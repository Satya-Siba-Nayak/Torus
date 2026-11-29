export type SqlParam = string | number | null | Uint8Array;

export type StoreState = 'seeded' | 'wiped';

export interface ResetDemoOptions {
  preserveShopProfile?: boolean;
}

export interface WipeAllOptions {
  includeShopProfile?: boolean;
}

export interface TopUpDemoResult {
  skusCount: number;
  customersCount: number;
  suppliersCount: number;
  transactionsCount: number;
}

export interface SqlRunResult {
  changes: number;
  lastInsertRowid: number;
}

export interface SqlBatchStatement {
  sql: string;
  params?: SqlParam[];
}

export interface DbAdapter {
  readonly dialect: 'sqlite' | 'd1';
  all<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | null>;
  run(sql: string, params?: SqlParam[]): Promise<SqlRunResult>;
  batch(statements: SqlBatchStatement[]): Promise<SqlRunResult[]>;
  runInTransaction<T>(fn: () => Promise<T>): Promise<T>;
  exec(sqlScript: string): Promise<void>;
  ensureSeeded(): Promise<void>;
  resetDemoData(options?: ResetDemoOptions): Promise<void>;
  wipeAllData(options?: WipeAllOptions): Promise<void>;
  topUpDemoData(): Promise<TopUpDemoResult>;
  getStoreState(): Promise<StoreState>;
}

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ meta?: { changes?: number; last_row_id?: number } }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch<T = unknown>(statements: D1PreparedStatementLike[]): Promise<T[]>;
  exec(query: string): Promise<unknown>;
}

export function splitSqlStatements(script: string): string[] {
  const withoutLineComments = script
    .split('\n')
    .map((line) => (line.trim().startsWith('--') ? '' : line))
    .join('\n');

  const statements: string[] = [];
  let current = '';
  let inSingleQuote = false;

  for (let i = 0; i < withoutLineComments.length; i++) {
    const ch = withoutLineComments[i];
    if (ch === "'" && withoutLineComments[i - 1] !== '\\') {
      if (inSingleQuote && withoutLineComments[i + 1] === "'") {
        current += "''";
        i++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      current += ch;
    } else if (ch === ';' && !inSingleQuote) {
      const trimmed = current.trim();
      if (trimmed.length > 0) statements.push(trimmed);
      current = '';
    } else {
      current += ch;
    }
  }
  const trailing = current.trim();
  if (trailing.length > 0) statements.push(trailing);
  return statements;
}

const KNOWN_CALLING_CODES = ['+971', '+966', '+974', '+91', '+44', '+65', '+61', '+49', '+81', '+1'];

export function splitCustomerPhone(rawPhone?: string | null): {
  countryCode: string;
  localNumber: string;
  formatted: string;
} {
  const raw = String(rawPhone || '').trim();
  if (!raw) return { countryCode: '+91', localNumber: '', formatted: '' };
  const compact = raw.replace(/[\s\-()]/g, '');
  if (compact.startsWith('+')) {
    for (const code of KNOWN_CALLING_CODES) {
      if (compact.startsWith(code)) {
        const rest = compact.slice(code.length).replace(/\D/g, '');
        if (rest) return { countryCode: code, localNumber: rest, formatted: `${code}${rest}` };
      }
    }
    const generic = compact.match(/^(\+\d{1,3})(\d{10})$/);
    if (generic) {
      return {
        countryCode: generic[1],
        localNumber: generic[2],
        formatted: `${generic[1]}${generic[2]}`,
      };
    }
  }
  const digits = compact.replace(/\D/g, '');
  if (!digits) return { countryCode: '+91', localNumber: '', formatted: '' };
  if (digits.length === 11 && digits.startsWith('0')) {
    const local = digits.slice(1);
    return { countryCode: '+91', localNumber: local, formatted: `+91${local}` };
  }
  if (digits.length > 10) {
    for (const code of KNOWN_CALLING_CODES) {
      const codeDigits = code.slice(1);
      if (digits.startsWith(codeDigits) && digits.length - codeDigits.length === 10) {
        const local = digits.slice(codeDigits.length);
        return { countryCode: code, localNumber: local, formatted: `${code}${local}` };
      }
    }
  }
  return { countryCode: '+91', localNumber: digits, formatted: `+91${digits}` };
}
