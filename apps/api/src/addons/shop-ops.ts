import type { DbAdapter } from '@torus/db';

const DEMO_SEED = `
INSERT INTO employees (id, name, role) VALUES
  (1, 'Ramesh', 'Counter'),
  (2, 'Sunita', 'Billing'),
  (3, 'Imran', 'Stock');

INSERT INTO employee_logs (employee_id, action, created_at) VALUES
  (1, 'in', datetime('now', '-8 hours')),
  (1, 'out', datetime('now', '-3 hours')),
  (1, 'in', datetime('now', '-2 hours')),
  (2, 'in', datetime('now', '-7 hours')),
  (3, 'in', datetime('now', '-6 hours')),
  (3, 'out', datetime('now', '-40 minutes'));

INSERT INTO fridges (id, name, location, target_min, target_max, temperature_c, door_open, kind) VALUES
  (1, 'Dairy chiller', 'Aisle', 2, 6, 3.4, 0, 'chiller'),
  (2, 'Beverage cooler', 'Front', 2, 8, 9.6, 1, 'chiller'),
  (3, 'Deep freezer', 'Back store', -22, -14, -17.2, 0, 'deep_freezer');
`;

export interface StaffMember {
  id: number;
  name: string;
  role: string;
  status: 'in' | 'out' | 'none';
  last_at: string | null;
}

export interface StaffLog {
  id: number;
  employee_id: number;
  name: string;
  role: string;
  action: 'in' | 'out';
  created_at: string;
}

export type FridgeKind = 'chiller' | 'freezer' | 'deep_freezer';

export interface FridgeUnit {
  id: number;
  name: string;
  location: string;
  kind: FridgeKind;
  target_min: number;
  target_max: number;
  temperature_c: number;
  door_open: boolean;
  updated_at: string;
  alert: string | null;
}

const FRIDGE_PRESETS: Record<FridgeKind, { target_min: number; target_max: number; temperature_c: number }> = {
  chiller: { target_min: 2, target_max: 6, temperature_c: 3.8 },
  freezer: { target_min: -20, target_max: -12, temperature_c: -16 },
  deep_freezer: { target_min: -28, target_max: -18, temperature_c: -23 },
};

async function ensureShopOps(db: DbAdapter) {
  if ((await db.getStoreState()) === 'wiped') return;
  const row = await db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM employees');
  if (!row || Number(row.cnt) === 0) await db.exec(DEMO_SEED);
}

function fridgeAlert(unit: { temperature_c: number; target_min: number; target_max: number; door_open: number }): string | null {
  if (Number(unit.door_open) === 1) return 'Door open';
  if (unit.temperature_c < unit.target_min || unit.temperature_c > unit.target_max) return 'Temperature out of range';
  return null;
}

export async function loadStaff(db: DbAdapter) {
  await ensureShopOps(db);
  const people = await db.all<{ id: number; name: string; role: string }>(
    'SELECT id, name, role FROM employees ORDER BY name'
  );
  const logs = await db.all<StaffLog>(
    `SELECT l.id, l.employee_id, e.name, e.role, l.action, l.created_at
     FROM employee_logs l
     JOIN employees e ON e.id = l.employee_id
     ORDER BY datetime(l.created_at) DESC, l.id DESC
     LIMIT 40`
  );
  const employees: StaffMember[] = people.map((person) => {
    const latest = logs.find((log) => log.employee_id === person.id);
    return {
      id: person.id,
      name: person.name,
      role: person.role,
      status: latest ? latest.action : 'none',
      last_at: latest?.created_at ?? null,
    };
  });
  return { employees, logs };
}

export async function addEmployee(db: DbAdapter, name: string, role: string) {
  await ensureShopOps(db);
  const cleanName = name.trim();
  const cleanRole = role.trim() || 'Staff';
  if (!cleanName) throw new Error('Name is required');
  await db.run('INSERT INTO employees (name, role) VALUES (?, ?)', [cleanName, cleanRole]);
  return loadStaff(db);
}

export async function punchEmployee(db: DbAdapter, id: number, action: 'in' | 'out') {
  await ensureShopOps(db);
  const person = await db.get<{ id: number }>('SELECT id FROM employees WHERE id = ?', [id]);
  if (!person) return null;
  const latest = await db.get<{ action: string }>(
    `SELECT action FROM employee_logs WHERE employee_id = ? ORDER BY datetime(created_at) DESC, id DESC LIMIT 1`,
    [id]
  );
  if (latest?.action !== action) {
    await db.run('INSERT INTO employee_logs (employee_id, action) VALUES (?, ?)', [id, action]);
  }
  return loadStaff(db);
}

function normalizeKind(name: string, kind: string | null | undefined): FridgeKind {
  const raw = String(kind || '').toLowerCase();
  if (raw === 'freezer' || raw === 'deep_freezer' || raw === 'chiller') return raw;
  if (name.toLowerCase().includes('deep')) return 'deep_freezer';
  return 'chiller';
}

export async function loadFridges(db: DbAdapter): Promise<FridgeUnit[]> {
  await ensureShopOps(db);
  await db.run(
    `UPDATE fridges SET kind = 'deep_freezer'
     WHERE lower(name) LIKE '%deep%' AND (kind IS NULL OR kind = '' OR kind = 'chiller')`
  );
  const rows = await db.all<{
    id: number;
    name: string;
    location: string;
    kind?: string | null;
    target_min: number;
    target_max: number;
    temperature_c: number;
    door_open: number;
    updated_at: string;
  }>('SELECT * FROM fridges ORDER BY id');
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    location: row.location,
    kind: normalizeKind(row.name, row.kind),
    target_min: row.target_min,
    target_max: row.target_max,
    temperature_c: row.temperature_c,
    door_open: Number(row.door_open) === 1,
    updated_at: row.updated_at,
    alert: fridgeAlert(row),
  }));
}

export async function registerFridge(
  db: DbAdapter,
  input: { name: string; location?: string; kind: FridgeKind }
) {
  await ensureShopOps(db);
  const name = input.name.trim();
  if (!name) throw new Error('Unit name is required');
  const preset = FRIDGE_PRESETS[input.kind] || FRIDGE_PRESETS.freezer;
  await db.run(
    `INSERT INTO fridges (name, location, target_min, target_max, temperature_c, door_open, kind)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
    [name, (input.location || 'Back store').trim() || 'Back store', preset.target_min, preset.target_max, preset.temperature_c, input.kind]
  );
  return loadFridges(db);
}

export async function setFridgeDoor(db: DbAdapter, id: number, open: boolean) {
  await ensureShopOps(db);
  const existing = await db.get<{ id: number }>('SELECT id FROM fridges WHERE id = ?', [id]);
  if (!existing) return null;
  await db.run(
    `UPDATE fridges SET door_open = ?, updated_at = datetime('now') WHERE id = ?`,
    [open ? 1 : 0, id]
  );
  return loadFridges(db);
}

export async function readFridgeSensors(db: DbAdapter) {
  await ensureShopOps(db);
  const rows = await db.all<{ id: number; temperature_c: number; door_open: number; target_min: number; target_max: number }>(
    'SELECT id, temperature_c, door_open, target_min, target_max FROM fridges'
  );
  for (const row of rows) {
    const drift = Number(row.door_open) === 1 ? 0.8 : -0.3;
    let next = Math.round((row.temperature_c + drift) * 10) / 10;
    if (Number(row.door_open) === 0) {
      const mid = (row.target_min + row.target_max) / 2;
      next = Math.round((next + (mid - next) * 0.15) * 10) / 10;
    }
    await db.run(
      `UPDATE fridges SET temperature_c = ?, updated_at = datetime('now') WHERE id = ?`,
      [next, row.id]
    );
  }
  return loadFridges(db);
}
