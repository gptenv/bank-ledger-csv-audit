import { z } from 'zod';

const text = z.string();
const count = z.number().int().nonnegative();
const list = z.array(text);
const transfer = z.object({
  transaction_hash: text, log_index: text, recipient: text, amount_micros: text,
});
const descriptorCounts = z.object({ attestations: count, unresolved: count });
const tenderValue = z.union([text, list, z.null()]);
const record = z.record(z.string(), z.json());
const difference = z.object({
  part: count, measure: count, kind: z.enum(['measure', 'key_signature', 'key_cancellation', 'repeat', 'note', 'rest']),
  change: z.enum(['added', 'missing']), count,
}).catchall(z.json());

export const comparisonOutputs = {
  reconcile_junit: z.object({
    matches: z.boolean(), source_cases: count, unmapped_cases: count,
    expected_rows: count, observed_rows: count,
    discrepancies: z.array(z.object({ case_id: count, status_id: count, expected: count, observed: count })),
  }),
  compare_container_indexes: z.object({
    ready: z.boolean(), added: list, removed: list, missing_required: list, ambiguous: list,
    digest_changes: z.array(z.object({ platform: text, before: text, after: text })),
    descriptors: z.object({ baseline: descriptorCounts, candidate: descriptorCounts }),
  }),
  reconcile_base_usdc: z.object({
    matches: z.boolean(), expected_count: count, matched_count: count, matched_amount_micros: text,
    findings: z.array(z.object({ reference: text, codes: list, observed: transfer.nullable() })),
    extra_transfers: z.array(transfer),
  }),
  compare_tender_notices: z.object({
    ocid: text, before_release: text, after_release: text, material_changes: z.boolean(),
    changes: z.array(z.object({ field: text, before: tenderValue, after: tenderValue })),
    documents: z.array(z.object({
      id: text, change: z.enum(['added', 'removed', 'updated']), before: record.nullable(), after: record.nullable(),
    })),
    compared_fields: list.optional(),
  }),
  audit_bank_ledger: z.object({
    currency: text,
    ready: z.boolean(),
    statement: z.object({
      row_count: count, opening_balance_cents: z.number().int(), stated_closing_balance_cents: z.number().int(),
      computed_closing_balance_cents: z.number().int(), balance_matches: z.boolean(),
      balance_mismatches: z.array(z.object({ row: count, expected_balance_cents: z.number().int(), observed_balance_cents: z.number().int() })),
    }),
    ledger_row_count: count,
    matches: z.array(z.object({ statement_row: count, ledger_row: count, date_difference_days: z.number().nonnegative(), description_match: z.boolean() })),
    unmatched_statement_rows: z.array(count), unmatched_ledger_rows: z.array(count),
    ambiguous_matches: z.array(z.object({ statement_row: count, ledger_rows: z.array(count) })),
    duplicate_statement_rows: z.array(z.object({ first_row: count, duplicate_row: count })),
    tolerances: z.object({ date_days: count, amount_cents: count }),
  }),
  compare_musicxml: z.object({
    matches: z.boolean(), difference_count: count, differences: z.array(difference),
  }),
};

export const exampleOutput = z.object({
  request: record, result: record, result_schema: record,
  price_usdc: text, network: z.literal('eip155:8453'),
  http: z.object({ url: z.url(), method: z.literal('POST'), content_type: z.literal('application/json') }),
  checkout_url: z.url(),
  http_paid_verification_url: z.url().optional().describe('Independent signed paid-delivery receipt for the HTTP route.'),
  offline_kit: z.object({ url: z.url(), price_usd: text }).optional()
    .describe('Separate checkout for a downloadable kit with local QA tools and fixtures.'),
  team_review: z.object({
    direct: z.object({ url: z.url(), amount: text, currency: z.literal('CAD'), scope: text, contact_email: z.email() }),
    escrow: z.object({ url: z.url(), provider: z.literal('WURK'), scope: text }),
  }).optional(),
});
