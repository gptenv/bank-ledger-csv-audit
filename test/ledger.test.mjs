import assert from 'node:assert/strict';
import test from 'node:test';
import { auditBankLedger, example } from '../ledger.mjs';

test('example ties out statement and matches normalized descriptions', () => {
  const result = auditBankLedger(example);
  assert.equal(result.ready, true);
  assert.equal(result.statement.balance_matches, true);
  assert.equal(result.matches.length, 2);
  assert.equal(result.matches[0].description_match, true);
});

test('unmatched rows and a closing balance mismatch prevent ready status', () => {
  const input = structuredClone(example);
  input.statement.closing_balance_cents += 100;
  input.ledger_rows.pop();
  const result = auditBankLedger(input);
  assert.equal(result.ready, false);
  assert.equal(result.statement.balance_matches, false);
  assert.deepEqual(result.unmatched_statement_rows, [1]);
});

test('a weak description match is reported for review instead of marked ready', () => {
  const input = structuredClone(example);
  input.ledger_rows[0].description = 'Unrelated merchant';
  const result = auditBankLedger(input);
  assert.equal(result.matches[0].description_match, false);
  assert.equal(result.ready, false);
});

test('duplicate statement rows are reported explicitly', () => {
  const input = structuredClone(example);
  input.statement.rows.push({ ...input.statement.rows[0] });
  input.statement.closing_balance_cents -= 650;
  const result = auditBankLedger(input);
  assert.equal(result.duplicate_statement_rows.length, 1);
  assert.equal(result.ready, false);
});

test('equally good ledger candidates are left ambiguous instead of guessed', () => {
  const input = structuredClone(example);
  input.ledger_rows[0].description = 'Coffee shop';
  input.ledger_rows.push({ ...input.ledger_rows[0] });
  const result = auditBankLedger(input);
  assert.deepEqual(result.ambiguous_matches, [{ statement_row: 0, ledger_rows: [0, 2] }]);
  assert.equal(result.ready, false);
});

test('invalid calendar dates and unsupported tolerance values are rejected', () => {
  const invalidDate = structuredClone(example);
  invalidDate.statement.rows[0].date = '2026-02-31';
  assert.throws(() => auditBankLedger(invalidDate), /real calendar date/);
  assert.throws(() => auditBankLedger({ ...example, date_tolerance_days: 32 }), /Tolerances/);
});
