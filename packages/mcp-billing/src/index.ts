import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import type { DbAdapter } from '@torus/db';
import { archiveInactiveZeroDebtCustomers } from '@torus/db';
import {
  parsePhoneParts,
  roundMoney,
  roundQty,
  validateStructuredPhone,
  type BatchDeduction,
  type ConfidenceFlag,
  type KhataCustomer,
  type SqliteDiffEntry,
  type TransactionLineItem,
} from '@torus/shared';

interface RawCustomerRow {
  id: number;
  name: string;
  aliases: string;
  phone: string;
  phone_country_code?: string | null;
  phone_number?: string | null;
  email?: string | null;
  address: string;
  gstin?: string | null;
  khata_balance: number;
  credit_limit: number;
  last_transaction_at: string | null;
  archived?: number | null;
  archived_at?: string | null;
  archive_exempt?: number | null;
}

interface RawTxRow {
  id: number;
  tx_type: string;
  customer_id: number | null;
  customer_name?: string | null;
  total_amount: number;
  transcript: string | null;
  summary: string;
  items_json: string;
  confidence_flags_json: string;
  undone: number;
  created_at: string;
}

function parseCustomer(row: RawCustomerRow): KhataCustomer {
  let aliases: string[] = [];
  try {
    aliases = JSON.parse(row.aliases);
  } catch {
    aliases = [];
  }
  const phoneParts = parsePhoneParts(row.phone, row.phone_country_code, row.phone_number);
  return {
    id: row.id,
    name: row.name,
    aliases,
    phone: phoneParts.formatted || row.phone || '',
    phone_country_code: phoneParts.countryCode,
    phone_number: phoneParts.localNumber,
    email: row.email || '',
    address: row.address || '',
    gstin: row.gstin || '',
    khata_balance: roundMoney(Number(row.khata_balance)),
    credit_limit: roundMoney(Number(row.credit_limit)),
    last_transaction_at: row.last_transaction_at,
    archived: Boolean(row.archived),
    archived_at: row.archived_at ?? null,
    archive_exempt: Boolean(row.archive_exempt),
  };
}

function matchCustomer(query: string, customers: KhataCustomer[]): KhataCustomer | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  for (const c of customers) {
    if (c.name.toLowerCase() === q) return c;
    if (c.aliases.some((a) => a.toLowerCase() === q)) return c;
  }
  for (const c of customers) {
    if (
      q.includes(c.name.toLowerCase()) ||
      c.name.toLowerCase().includes(q) ||
      c.aliases.some((a) => q.includes(a.toLowerCase()) || a.toLowerCase().includes(q))
    ) {
      return c;
    }
  }
  return null;
}

export function createBillingMcpServer(db: DbAdapter): McpServer {
  const server = new McpServer({
    name: 'billing_khata_mcp',
    version: '1.0.0',
  });

  server.tool(
    'get_khata_ledger',
    'Fetch Khata customer accounts, credit balances, and optionally filter by customer name (e.g., "Sharma ji").',
    {
      customer_query: z.string().optional(),
    },
    async ({ customer_query }) => {
      await db.ensureSeeded();
      await archiveInactiveZeroDebtCustomers(db);
      const rows = await db.all<RawCustomerRow>(
        'SELECT * FROM khata_customers ORDER BY khata_balance DESC, id ASC'
      );
      const customers = rows.map(parseCustomer);
      const matched = customer_query ? matchCustomer(customer_query, customers) : null;
      const totalOutstanding = roundMoney(customers.reduce((sum, c) => sum + c.khata_balance, 0));

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: matched
                ? `Found Khata account ${matched.name} (₹${matched.khata_balance} due)`
                : `Loaded ${customers.length} Khata accounts (₹${totalOutstanding} total outstanding)`,
              sqliteDiff: [],
              data: {
                customers: matched ? [matched] : customers,
                matched_customer: matched,
                total_outstanding: totalOutstanding,
              },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'create_bill_entry',
    'Create a billing / Khata transaction record, update Khata balance for credit sales, and store exact batch deductions for atomic undo.',
    {
      tx_type: z.enum(['sale_cash', 'sale_upi', 'sale_khata']),
      customer_id: z.number().int().nullable().optional(),
      customer_name: z.string().nullable().optional(),
      transcript: z.string().optional(),
      summary: z.string(),
      items: z.array(z.record(z.unknown())),
      confidence_flags: z.array(z.record(z.unknown())).optional(),
      override_total: z.number().nonnegative().optional(),
    },
    async ({ tx_type, customer_id, customer_name, transcript, summary, items, confidence_flags, override_total }) => {
      await db.ensureSeeded();
      const sqliteDiff: SqliteDiffEntry[] = [];

      const lineItems = items as unknown as TransactionLineItem[];
      const flags = (confidence_flags ?? []) as unknown as ConfidenceFlag[];
      const totalAmount =
        override_total !== undefined && Number.isFinite(Number(override_total))
          ? roundMoney(Number(override_total))
          : roundMoney(lineItems.reduce((sum, item) => sum + Number(item.line_total ?? 0), 0));

      const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);

      const { txId, finalCustomer } = await db.runInTransaction(async () => {
        let resolvedCustomer: KhataCustomer | null = null;
        if (customer_id) {
          const row = await db.get<RawCustomerRow>('SELECT * FROM khata_customers WHERE id = ?', [
            customer_id,
          ]);
          if (row) resolvedCustomer = parseCustomer(row);
        } else if (customer_name) {
          const rows = await db.all<RawCustomerRow>('SELECT * FROM khata_customers');
          resolvedCustomer = matchCustomer(customer_name, rows.map(parseCustomer));
        }

        if (tx_type === 'sale_khata' && resolvedCustomer) {
          const prevBalance = resolvedCustomer.khata_balance;
          const nextBalance = roundMoney(prevBalance + totalAmount);
          await db.run(
            'UPDATE khata_customers SET khata_balance = ?, last_transaction_at = ?, archived = 0, archived_at = NULL, archive_exempt = 0 WHERE id = ?',
            [nextBalance, nowIso, resolvedCustomer.id]
          );
          sqliteDiff.push({
            table: 'khata_customers',
            action: 'UPDATE',
            rowKey: `id=${resolvedCustomer.id} (${resolvedCustomer.name})`,
            before: { khata_balance: prevBalance },
            after: { khata_balance: nextBalance },
          });
          resolvedCustomer = { ...resolvedCustomer, khata_balance: nextBalance };
        }

        const res = await db.run(
          `INSERT INTO transactions (tx_type, customer_id, total_amount, transcript, summary, items_json, confidence_flags_json, undone, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
          [
            tx_type,
            resolvedCustomer?.id ?? null,
            totalAmount,
            transcript ?? null,
            summary,
            JSON.stringify(lineItems),
            JSON.stringify(flags),
            nowIso,
          ]
        );

        sqliteDiff.push({
          table: 'transactions',
          action: 'INSERT',
          rowKey: `id=${res.lastInsertRowid}`,
          before: null,
          after: {
            id: res.lastInsertRowid,
            tx_type,
            customer: resolvedCustomer?.name ?? 'Walk-in',
            total_amount: totalAmount,
            summary,
          },
        });

        return { txId: res.lastInsertRowid, finalCustomer: resolvedCustomer };
      });

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Recorded ${tx_type} #${txId} for ₹${totalAmount}${finalCustomer ? ` (${finalCustomer.name})` : ''}`,
              sqliteDiff,
              data: {
                transaction: {
                  id: txId,
                  tx_type,
                  customer_id: finalCustomer?.id ?? null,
                  customer_name: finalCustomer?.name ?? null,
                  total_amount: totalAmount,
                  transcript: transcript ?? null,
                  summary,
                  items: lineItems,
                  confidence_flags: flags,
                  undone: false,
                  created_at: nowIso,
                },
                customer_updated: finalCustomer,
              },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'record_khata_payment',
    'Record a Khata udhaar payment received from a regular customer and decrease their balance.',
    {
      customer_query: z.string(),
      amount: z.number().positive(),
      payment_method: z.enum(['Cash', 'UPI', 'Card', 'Bank Transfer']).optional(),
      transcript: z.string().optional(),
    },
    async ({ customer_query, amount, payment_method, transcript }) => {
      await db.ensureSeeded();
      const outcome = await db.runInTransaction(async () => {
        const rows = await db.all<RawCustomerRow>('SELECT * FROM khata_customers');
        const customer = matchCustomer(customer_query, rows.map(parseCustomer));
        if (!customer) {
          return { found: false as const };
        }

        const sqliteDiff: SqliteDiffEntry[] = [];
        const prevBal = customer.khata_balance;
        const appliedToBalance = roundMoney(Math.max(0, Math.min(prevBal, amount)));
        const nextBal = roundMoney(Math.max(0, prevBal - amount));
        const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);

        await db.run(
          'UPDATE khata_customers SET khata_balance = ?, last_transaction_at = ? WHERE id = ?',
          [nextBal, nowIso, customer.id]
        );
        sqliteDiff.push({
          table: 'khata_customers',
          action: 'UPDATE',
          rowKey: `id=${customer.id} (${customer.name})`,
          before: { khata_balance: prevBal },
          after: { khata_balance: nextBal },
        });

        const viaPart = payment_method ? ` (via ${payment_method})` : '';
        const summary = `Received ₹${amount} Khata payment${viaPart} from ${customer.name} (new balance ₹${nextBal})`;
        const res = await db.run(
          `INSERT INTO transactions (tx_type, customer_id, total_amount, transcript, summary, items_json, confidence_flags_json, undone, created_at)
           VALUES ('khata_payment', ?, ?, ?, ?, '[]', ?, 0, ?)`,
          [
            customer.id,
            roundMoney(amount),
            transcript ?? null,
            summary,
            JSON.stringify({ applied_to_balance: appliedToBalance }),
            nowIso,
          ]
        );

        sqliteDiff.push({
          table: 'transactions',
          action: 'INSERT',
          rowKey: `id=${res.lastInsertRowid}`,
          before: null,
          after: {
            tx_type: 'khata_payment',
            customer: customer.name,
            amount,
            ...(payment_method ? { payment_method } : {}),
          },
        });

        return {
          found: true as const,
          summary,
          sqliteDiff,
          data: {
            transaction_id: res.lastInsertRowid,
            customer: { ...customer, khata_balance: nextBal },
            amount_paid: roundMoney(amount),
            applied_to_balance: appliedToBalance,
            payment_method: payment_method ?? null,
            previous_balance: prevBal,
            new_balance: nextBal,
          },
        };
      });

      if (!outcome.found) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: JSON.stringify({ error: `Khata customer "${customer_query}" not found`, sqliteDiff: [] }),
            },
          ],
        };
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: outcome.summary,
              sqliteDiff: outcome.sqliteDiff,
              data: outcome.data,
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'undo_last_transaction',
    'Atomically roll back the latest active bill/Khata entry (or a specific transaction_id): restores exact FEFO/override batch stock and reverts Khata balance.',
    {
      transaction_id: z.number().int().optional(),
    },
    async ({ transaction_id }) => {
      await db.ensureSeeded();
      const result = await db.runInTransaction(async () => {
        const tx = transaction_id
          ? await db.get<RawTxRow>(
              `SELECT t.*, c.name AS customer_name
               FROM transactions t
               LEFT JOIN khata_customers c ON c.id = t.customer_id
               WHERE t.id = ?`,
              [transaction_id]
            )
          : await db.get<RawTxRow>(
              `SELECT t.*, c.name AS customer_name
               FROM transactions t
               LEFT JOIN khata_customers c ON c.id = t.customer_id
               WHERE t.undone = 0 AND t.tx_type IN ('sale_cash', 'sale_upi', 'sale_khata', 'khata_payment')
               ORDER BY t.id DESC
               LIMIT 1`
            );

        if (!tx) {
          return {
            summary: 'No active transaction available to undo.',
            sqliteDiff: [] as SqliteDiffEntry[],
            data: { undone: false, reason: 'No active transaction found' },
          };
        }

        const claimRes = await db.run(
          'UPDATE transactions SET undone = 1 WHERE id = ? AND undone = 0',
          [tx.id]
        );
        if (claimRes.changes !== 1) {
          return {
            summary: `Transaction #${tx.id} was already reverted.`,
            sqliteDiff: [] as SqliteDiffEntry[],
            data: { undone: false, reason: 'Transaction was already reverted.' },
          };
        }

        const sqliteDiff: SqliteDiffEntry[] = [
          {
            table: 'transactions',
            action: 'UPDATE',
            rowKey: `id=${tx.id}`,
            before: { undone: 0, summary: tx.summary },
            after: { undone: 1, summary: tx.summary },
          },
        ];
        let items: TransactionLineItem[] = [];
        try {
          items = JSON.parse(tx.items_json);
        } catch {
          items = [];
        }

        // Restore deducted batches
        const restoredBatches: BatchDeduction[] = [];
        for (const item of items) {
          if (item.batch_deductions && Array.isArray(item.batch_deductions)) {
            for (const ded of item.batch_deductions) {
              const batchRow = await db.get<{ id: number; batch_code: string; qty_remaining: number }>(
                'SELECT id, batch_code, qty_remaining FROM inventory_batches WHERE id = ?',
                [ded.batch_id]
              );
              if (batchRow) {
                const beforeQty = roundQty(Number(batchRow.qty_remaining));
                const restoreQty = roundQty(Number(ded.qty_deducted));
                const afterQty = roundQty(beforeQty + restoreQty);
                await db.run(
                  'UPDATE inventory_batches SET qty_remaining = ROUND(qty_remaining + ?, 4) WHERE id = ?',
                  [restoreQty, batchRow.id]
                );
                sqliteDiff.push({
                  table: 'inventory_batches',
                  action: 'UPDATE',
                  rowKey: `id=${batchRow.id} (${batchRow.batch_code})`,
                  before: { qty_remaining: beforeQty },
                  after: { qty_remaining: afterQty },
                });
                restoredBatches.push(ded);
              }
            }
          }
        }

        // Revert Khata balance if credit sale or khata payment
        if (tx.customer_id && (tx.tx_type === 'sale_khata' || tx.tx_type === 'khata_payment')) {
          const cust = await db.get<RawCustomerRow>('SELECT * FROM khata_customers WHERE id = ?', [
            tx.customer_id,
          ]);
          if (cust) {
            const prevBal = roundMoney(Number(cust.khata_balance));
            let revertAmount = Number(tx.total_amount);
            if (tx.tx_type === 'khata_payment') {
              try {
                const meta = JSON.parse(tx.confidence_flags_json || '[]') as unknown;
                if (
                  meta &&
                  typeof meta === 'object' &&
                  !Array.isArray(meta) &&
                  typeof (meta as Record<string, unknown>).applied_to_balance === 'number' &&
                  Number.isFinite((meta as Record<string, unknown>).applied_to_balance)
                ) {
                  revertAmount = roundMoney(
                    Math.max(0, Number((meta as Record<string, unknown>).applied_to_balance))
                  );
                }
              } catch {
                // Fall back to total_amount for legacy rows
              }
            }
            const delta = tx.tx_type === 'sale_khata' ? -Number(tx.total_amount) : revertAmount;
            const nextBal = roundMoney(Math.max(0, prevBal + delta));
            await db.run('UPDATE khata_customers SET khata_balance = ? WHERE id = ?', [
              nextBal,
              cust.id,
            ]);
            sqliteDiff.push({
              table: 'khata_customers',
              action: 'UPDATE',
              rowKey: `id=${cust.id} (${cust.name})`,
              before: { khata_balance: prevBal },
              after: { khata_balance: nextBal },
            });
          }
        }

        return {
          summary: `Rolled back transaction #${tx.id} (${tx.summary}) — restored ${restoredBatches.length} batch deduction(s)`,
          sqliteDiff,
          data: {
            undone: true,
            transaction_id: tx.id,
            reverted_summary: tx.summary,
            reverted_amount: Number(tx.total_amount),
            restored_batches: restoredBatches,
          },
        };
      });

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result),
          },
        ],
      };
    }
  );

  server.tool(
    'list_recent_transactions',
    'List recent billing, Khata, and bill-ingest transactions.',
    {
      limit: z.number().int().min(1).max(100).optional(),
    },
    async ({ limit }) => {
      await db.ensureSeeded();
      const rows = await db.all<RawTxRow>(
        `SELECT t.*, c.name AS customer_name
         FROM transactions t
         LEFT JOIN khata_customers c ON c.id = t.customer_id
         ORDER BY t.id DESC
         LIMIT ?`,
        [limit ?? 20]
      );
      const txs = rows.map((r) => ({
        id: r.id,
        tx_type: r.tx_type,
        customer_id: r.customer_id,
        customer_name: r.customer_name ?? null,
        total_amount: roundMoney(Number(r.total_amount)),
        transcript: r.transcript,
        summary: r.summary,
        items: (() => {
          try {
            return JSON.parse(r.items_json);
          } catch {
            return [];
          }
        })(),
        confidence_flags: (() => {
          try {
            const parsed = JSON.parse(r.confidence_flags_json);
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        })(),
        undone: Boolean(r.undone),
        created_at: r.created_at,
      }));

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Loaded ${txs.length} recent transactions`,
              sqliteDiff: [],
              data: { transactions: txs },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'create_customer',
    'Create a new customer account in the Khata / CRM ledger with optional phone, email, address, GSTIN, credit limit, and opening balance.',
    {
      name: z.string().min(1),
      phone: z.string().optional(),
      phone_country_code: z.string().optional(),
      phone_number: z.string().optional(),
      email: z.string().optional(),
      address: z.string().optional(),
      gstin: z.string().optional(),
      credit_limit: z.number().nonnegative().optional(),
      opening_balance: z.number().nonnegative().optional(),
    },
    async ({ name, phone, phone_country_code, phone_number, email, address, gstin, credit_limit, opening_balance }) => {
      await db.ensureSeeded();
      const cleanName = name.trim();
      const existingRows = await db.all<RawCustomerRow>('SELECT * FROM khata_customers');
      const existingCustomers = existingRows.map(parseCustomer);
      const exact = existingCustomers.find(
        (c) => c.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (exact) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                summary: `Customer ${exact.name} already exists (#${exact.id})`,
                sqliteDiff: [],
                data: { customer: exact, already_existed: true },
              }),
            },
          ],
        };
      }

      const parsedPhone = parsePhoneParts(phone, phone_country_code, phone_number);
      const hasPhoneInput = Boolean((phone || '').trim() || (phone_number || '').trim());
      const validatedPhone = validateStructuredPhone(
        phone_country_code?.trim() || parsedPhone.countryCode,
        phone_number !== undefined ? phone_number : parsedPhone.localNumber,
        { required: false }
      );
      if (hasPhoneInput && !validatedPhone.ok) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: JSON.stringify({ error: validatedPhone.error, sqliteDiff: [] }),
            },
          ],
        };
      }
      const cleanPhone = validatedPhone.ok ? validatedPhone.phone : '';
      const cleanCountryCode = validatedPhone.ok ? validatedPhone.countryCode : '+91';
      const cleanPhoneNumber = validatedPhone.ok ? validatedPhone.localNumber : '';
      const cleanEmail = (email || '').trim();
      const cleanAddress = (address || '').trim();
      const cleanGstin = (gstin || '').trim().toUpperCase();
      const creditLimit =
        credit_limit !== undefined ? roundMoney(Math.max(0, Number(credit_limit))) : 3000;
      const openingBal = roundMoney(Math.max(0, Number(opening_balance ?? 0)));
      const parts = cleanName
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((p) => p.length >= 2);
      const aliases = Array.from(new Set([cleanName.toLowerCase(), ...parts]));

      const res = await db.run(
        `INSERT INTO khata_customers (name, aliases, phone, phone_country_code, phone_number, email, address, gstin, khata_balance, credit_limit)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          cleanName,
          JSON.stringify(aliases),
          cleanPhone,
          cleanCountryCode,
          cleanPhoneNumber,
          cleanEmail,
          cleanAddress,
          cleanGstin,
          openingBal,
          creditLimit,
        ]
      );

      const created: KhataCustomer = {
        id: res.lastInsertRowid,
        name: cleanName,
        aliases,
        phone: cleanPhone,
        phone_country_code: cleanCountryCode,
        phone_number: cleanPhoneNumber,
        email: cleanEmail,
        address: cleanAddress,
        gstin: cleanGstin,
        khata_balance: openingBal,
        credit_limit: creditLimit,
        last_transaction_at: null,
      };

      const sqliteDiff: SqliteDiffEntry[] = [
        {
          table: 'khata_customers',
          action: 'INSERT',
          rowKey: `id=${created.id} (${created.name})`,
          before: null,
          after: {
            id: created.id,
            name: created.name,
            phone: created.phone || '(not set)',
            email: created.email || '(not set)',
            address: created.address || '(not set)',
            gstin: created.gstin || '(none)',
            credit_limit: created.credit_limit,
            khata_balance: created.khata_balance,
          },
        },
      ];

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Added customer ${created.name} (#${created.id}, credit limit ₹${created.credit_limit})`,
              sqliteDiff,
              data: { customer: created, already_existed: false },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'update_customer',
    'Update an existing Khata / CRM customer account details (name, phone, email, address, GSTIN, credit limit, or archive status).',
    {
      customer_id: z.number().int().positive(),
      name: z.string().min(1).optional(),
      phone: z.string().optional(),
      phone_country_code: z.string().optional(),
      phone_number: z.string().optional(),
      email: z.string().optional(),
      address: z.string().optional(),
      gstin: z.string().optional(),
      credit_limit: z.number().nonnegative().optional(),
      archived: z.boolean().optional(),
    },
    async ({
      customer_id,
      name,
      phone,
      phone_country_code,
      phone_number,
      email,
      address,
      gstin,
      credit_limit,
      archived,
    }) => {
      await db.ensureSeeded();
      const row = await db.get<RawCustomerRow>('SELECT * FROM khata_customers WHERE id = ?', [
        customer_id,
      ]);
      if (!row) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: JSON.stringify({ error: `Customer #${customer_id} not found`, sqliteDiff: [] }),
            },
          ],
        };
      }
      const prev = parseCustomer(row);
      const nextName = name !== undefined && name.trim() ? name.trim() : prev.name;
      let nextPhone = prev.phone;
      let nextCountryCode = prev.phone_country_code || '+91';
      let nextPhoneNumber = prev.phone_number || '';
      if (phone !== undefined || phone_country_code !== undefined || phone_number !== undefined) {
        const parsed = parsePhoneParts(phone, phone_country_code, phone_number);
        const codeCandidate =
          phone_country_code !== undefined
            ? phone_country_code.trim()
            : phone !== undefined
              ? parsed.countryCode
              : nextCountryCode;
        const localCandidate =
          phone_number !== undefined
            ? phone_number
            : phone !== undefined
              ? parsed.localNumber
              : nextPhoneNumber;
        const validated = validateStructuredPhone(codeCandidate, localCandidate, {
          required: false,
        });
        if (!validated.ok) {
          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: JSON.stringify({ error: validated.error, sqliteDiff: [] }),
              },
            ],
          };
        }
        nextPhone = validated.phone;
        nextCountryCode = validated.countryCode;
        nextPhoneNumber = validated.localNumber;
      }
      const nextEmail = email !== undefined ? email.trim() : prev.email;
      const nextAddress = address !== undefined ? address.trim() : prev.address;
      const nextGstin = gstin !== undefined ? gstin.trim().toUpperCase() : prev.gstin || '';
      const nextLimit =
        credit_limit !== undefined ? roundMoney(Math.max(0, Number(credit_limit))) : prev.credit_limit;

      if (archived === true && prev.khata_balance > 0) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                error: `Cannot archive ${prev.name} while ₹${prev.khata_balance} debt remains.`,
                sqliteDiff: [],
              }),
            },
          ],
        };
      }

      const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const nextArchived = archived !== undefined ? archived : Boolean(prev.archived);
      const nextArchivedAt =
        archived === true
          ? prev.archived_at || nowIso
          : archived === false
            ? null
            : prev.archived_at ?? null;
      const nextArchiveExempt =
        archived === false ? 1 : archived === true ? 0 : prev.archive_exempt ? 1 : 0;

      const nameParts = nextName
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((p) => p.length >= 2);
      const nextAliases = Array.from(new Set([...prev.aliases, nextName.toLowerCase(), ...nameParts]));

      await db.run(
        `UPDATE khata_customers
         SET name = ?, aliases = ?, phone = ?, phone_country_code = ?, phone_number = ?, email = ?, address = ?, gstin = ?, credit_limit = ?, archived = ?, archived_at = ?, archive_exempt = ?
         WHERE id = ?`,
        [
          nextName,
          JSON.stringify(nextAliases),
          nextPhone,
          nextCountryCode,
          nextPhoneNumber,
          nextEmail,
          nextAddress,
          nextGstin,
          nextLimit,
          nextArchived ? 1 : 0,
          nextArchivedAt,
          nextArchiveExempt,
          customer_id,
        ]
      );

      const updated: KhataCustomer = {
        ...prev,
        name: nextName,
        aliases: nextAliases,
        phone: nextPhone,
        phone_country_code: nextCountryCode,
        phone_number: nextPhoneNumber,
        email: nextEmail,
        address: nextAddress,
        gstin: nextGstin,
        credit_limit: nextLimit,
        archived: nextArchived,
        archived_at: nextArchivedAt,
        archive_exempt: Boolean(nextArchiveExempt),
      };

      const sqliteDiff: SqliteDiffEntry[] = [
        {
          table: 'khata_customers',
          action: 'UPDATE',
          rowKey: `id=${updated.id} (${updated.name})`,
          before: {
            name: prev.name,
            phone: prev.phone,
            email: prev.email,
            address: prev.address,
            gstin: prev.gstin,
            credit_limit: prev.credit_limit,
          },
          after: {
            name: updated.name,
            phone: updated.phone,
            email: updated.email,
            address: updated.address,
            gstin: updated.gstin,
            credit_limit: updated.credit_limit,
          },
        },
      ];

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Updated customer ${updated.name} (#${updated.id})`,
              sqliteDiff,
              data: { customer: updated },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'delete_customer',
    'Remove a newly added customer account (for undoing accidental voice additions).',
    {
      customer_id: z.number().int().positive(),
    },
    async ({ customer_id }) => {
      await db.ensureSeeded();
      const row = await db.get<RawCustomerRow>('SELECT * FROM khata_customers WHERE id = ?', [
        customer_id,
      ]);
      if (!row) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: JSON.stringify({ error: `Customer #${customer_id} not found`, sqliteDiff: [] }),
            },
          ],
        };
      }
      const prev = parseCustomer(row);
      // Safely detach optional foreign-key references before removing the customer record
      await db.run('UPDATE transactions SET customer_id = NULL WHERE customer_id = ?', [customer_id]);
      await db.run('UPDATE crm_deals SET customer_id = NULL WHERE customer_id = ?', [customer_id]);
      await db.run('UPDATE sales_orders SET customer_id = NULL WHERE customer_id = ?', [customer_id]);
      await db.run('UPDATE invoices SET customer_id = NULL WHERE customer_id = ?', [customer_id]);
      await db.run('DELETE FROM khata_customers WHERE id = ?', [customer_id]);
      const sqliteDiff: SqliteDiffEntry[] = [
        {
          table: 'khata_customers',
          action: 'DELETE',
          rowKey: `id=${prev.id} (${prev.name})`,
          before: { name: prev.name, phone: prev.phone, address: prev.address },
          after: null,
        },
      ];
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Removed customer ${prev.name} (#${prev.id})`,
              sqliteDiff,
              data: { deleted: true, customer_id: prev.id, name: prev.name },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'list_employee_log',
    'Employee Log: list staff with their latest sign-in or sign-out and the recent punch history.',
    {},
    async () => {
      await db.ensureSeeded();
      const employees = await db.all<Record<string, unknown>>('SELECT id, name, role FROM employees ORDER BY name');
      const logs = await db.all<Record<string, unknown>>(
        `SELECT l.id, l.employee_id, e.name, l.action, l.created_at
         FROM employee_logs l JOIN employees e ON e.id = l.employee_id
         ORDER BY datetime(l.created_at) DESC, l.id DESC LIMIT 20`
      );
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Employee Log: ${employees.length} staff, ${logs.length} recent punches`,
              sqliteDiff: [],
              data: { employees, logs },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'punch_employee',
    'Employee Log: record a sign-in or sign-out for a staff member by id or name.',
    {
      action: z.enum(['in', 'out']),
      employee_id: z.number().int().positive().optional(),
      employee_name: z.string().optional(),
    },
    async ({ action, employee_id, employee_name }) => {
      await db.ensureSeeded();
      const person = employee_id
        ? await db.get<{ id: number; name: string }>('SELECT id, name FROM employees WHERE id = ?', [employee_id])
        : await db.get<{ id: number; name: string }>(
            'SELECT id, name FROM employees WHERE lower(name) = lower(?) LIMIT 1',
            [String(employee_name || '').trim()]
          );
      if (!person) {
        return {
          isError: true,
          content: [{ type: 'text', text: JSON.stringify({ error: 'Employee not found', summary: 'Employee not found' }) }],
        };
      }
      await db.run('INSERT INTO employee_logs (employee_id, action) VALUES (?, ?)', [person.id, action]);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `${person.name} signed ${action === 'in' ? 'in' : 'out'}`,
              sqliteDiff: [
                {
                  table: 'employee_logs',
                  action: 'INSERT',
                  rowKey: `employee=${person.id}`,
                  before: null,
                  after: { name: person.name, action },
                },
              ],
              data: { employee_id: person.id, name: person.name, action },
            }),
          },
        ],
      };
    }
  );

  return server;
}

export async function handleBillingMcpRequest(request: Request, db: DbAdapter): Promise<Response> {
  const server = createBillingMcpServer(db);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}
