import { z } from 'zod';
import { createProductWorker } from './product-worker.mjs';
import { auditBankLedger, example } from './ledger.mjs';

const row = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().min(1).max(500),
  amount_cents: z.number().int().safe(),
  balance_cents: z.number().int().safe().optional(),
});

const inputSchema = z.object({
  statement: z.object({
    currency: z.string().regex(/^[A-Z]{3}$/),
    opening_balance_cents: z.number().int().safe(),
    closing_balance_cents: z.number().int().safe(),
    rows: z.array(row).max(2000),
  }),
  ledger_rows: z.array(row.omit({ balance_cents: true })).max(2000),
  date_tolerance_days: z.number().int().min(0).max(31).default(3),
  amount_tolerance_cents: z.number().int().min(0).max(100000).default(0),
});

const app = createProductWorker({
  operationId: 'audit_bank_ledger',
  name: 'Bank Ledger CSV Audit',
  path: '/v1/audit',
  description: 'Match structured bank statement rows against ledger rows, verify running balances, and flag duplicates, unmatched transactions, and ambiguous matches before import or period close.',
  price: '0.04',
  example,
  schema: z.toJSONSchema(inputSchema),
  mcpInputSchema: inputSchema,
  run: auditBankLedger,
  privacy: 'Submit structured transaction rows only. This service makes no bank connections, does not read PDFs, calls no AI providers, and does not store submitted rows.',
  guide: [
    { href: '/example', label: 'Try the free sample' },
  ],
});

export default app;
