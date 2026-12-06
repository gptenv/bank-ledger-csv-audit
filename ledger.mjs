const MAX_ROWS = 2000;
const DAY_MS = 86_400_000;

function assertRows(value, name) {
  if (!Array.isArray(value) || value.length > MAX_ROWS) throw new Error(`${name} must contain at most ${MAX_ROWS} rows.`);
}

function validDate(value, label) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(`${value}T00:00:00Z`))) {
    throw new Error(`${label} must be an ISO date in YYYY-MM-DD format.`);
  }
  const parsed = Date.parse(`${value}T00:00:00Z`);
  if (new Date(parsed).toISOString().slice(0, 10) !== value) throw new Error(`${label} must be a real calendar date.`);
  return parsed;
}

function normalizeText(value) {
  return value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

function validateRows(rows, label, hasBalance = false) {
  assertRows(rows, label);
  return rows.map((row, index) => {
    const rowLabel = `${label}[${index}]`;
    if (!row || typeof row !== 'object' || typeof row.description !== 'string' || !row.description.trim() || row.description.length > 500 ||
        !Number.isSafeInteger(row.amount_cents) || Math.abs(row.amount_cents) > 1_000_000_000_000) {
      throw new Error(`${rowLabel} requires a bounded description and signed integer amount_cents.`);
    }
    const date = validDate(row.date, `${rowLabel}.date`);
    if (hasBalance && row.balance_cents !== undefined && (!Number.isSafeInteger(row.balance_cents) || Math.abs(row.balance_cents) > 1_000_000_000_000)) {
      throw new Error(`${rowLabel}.balance_cents must be a bounded integer.`);
    }
    return { ...row, dateMs: date, normalizedDescription: normalizeText(row.description), index };
  });
}

function statementDuplicates(rows) {
  const seen = new Map();
  const duplicates = [];
  for (const row of rows) {
    const key = `${row.date}|${row.amount_cents}|${row.normalizedDescription}`;
    if (seen.has(key)) duplicates.push({ first_row: seen.get(key), duplicate_row: row.index });
    else seen.set(key, row.index);
  }
  return duplicates;
}

export function auditBankLedger({ statement, ledger_rows: ledgerRows, date_tolerance_days: dateToleranceDays = 3, amount_tolerance_cents: amountToleranceCents = 0 } = {}) {
  if (!statement || typeof statement !== 'object' || !/^[A-Z]{3}$/.test(statement.currency ?? '') ||
      !Number.isSafeInteger(statement.opening_balance_cents) || !Number.isSafeInteger(statement.closing_balance_cents)) {
    throw new Error('statement requires an ISO currency code and integer opening and closing balances in cents.');
  }
  if (!Number.isInteger(dateToleranceDays) || dateToleranceDays < 0 || dateToleranceDays > 31 ||
      !Number.isSafeInteger(amountToleranceCents) || amountToleranceCents < 0 || amountToleranceCents > 100_000) {
    throw new Error('Tolerances must be between 0–31 days and 0–100000 cents.');
  }
  const statementRows = validateRows(statement.rows, 'statement.rows', true);
  const ledger = validateRows(ledgerRows, 'ledger_rows');
  const computedClosing = statement.opening_balance_cents + statementRows.reduce((sum, row) => sum + row.amount_cents, 0);
  if (!Number.isSafeInteger(computedClosing)) throw new Error('Statement balance arithmetic exceeds the supported range.');
  let running = statement.opening_balance_cents;
  const balanceMismatches = [];
  for (const row of statementRows) {
    running += row.amount_cents;
    if (row.balance_cents !== undefined && row.balance_cents !== running) {
      balanceMismatches.push({ row: row.index, expected_balance_cents: running, observed_balance_cents: row.balance_cents });
    }
  }

  const availableLedger = new Set(ledger.map(row => row.index));
  const candidates = statementRows.map(row => ({
    row,
    options: ledger.filter(candidate => Math.abs(candidate.amount_cents - row.amount_cents) <= amountToleranceCents &&
      Math.abs(candidate.dateMs - row.dateMs) <= dateToleranceDays * DAY_MS && availableLedger.has(candidate.index))
      .map(candidate => ({ candidate, day_distance: Math.abs(candidate.dateMs - row.dateMs) / DAY_MS,
        description_match: candidate.normalizedDescription === row.normalizedDescription }))
      .sort((a, b) => Number(b.description_match) - Number(a.description_match) || a.day_distance - b.day_distance || a.candidate.index - b.candidate.index),
  })).sort((a, b) => a.options.length - b.options.length || a.row.index - b.row.index);

  const matches = [];
  const unmatchedStatement = [];
  const ambiguous = [];
  for (const { row, options } of candidates) {
    const best = options[0];
    const tied = options.filter(option => option.description_match === best?.description_match && option.day_distance === best?.day_distance);
    if (!best) {
      unmatchedStatement.push(row.index);
    } else if (tied.length > 1) {
      ambiguous.push({ statement_row: row.index, ledger_rows: tied.map(option => option.candidate.index) });
    } else {
      availableLedger.delete(best.candidate.index);
      matches.push({ statement_row: row.index, ledger_row: best.candidate.index,
        date_difference_days: best.day_distance, description_match: best.description_match });
    }
  }

  const unmatchedLedger = [...availableLedger].sort((a, b) => a - b);
  const statementBalancesMatch = computedClosing === statement.closing_balance_cents && balanceMismatches.length === 0;
  return {
    currency: statement.currency,
    ready: statementBalancesMatch && unmatchedStatement.length === 0 && unmatchedLedger.length === 0 && ambiguous.length === 0 &&
      matches.every(match => match.description_match) && statementDuplicates(statementRows).length === 0,
    statement: { row_count: statementRows.length, opening_balance_cents: statement.opening_balance_cents,
      stated_closing_balance_cents: statement.closing_balance_cents, computed_closing_balance_cents: computedClosing,
      balance_matches: statementBalancesMatch, balance_mismatches: balanceMismatches },
    ledger_row_count: ledger.length,
    matches: matches.sort((a, b) => a.statement_row - b.statement_row),
    unmatched_statement_rows: unmatchedStatement.sort((a, b) => a - b),
    unmatched_ledger_rows: unmatchedLedger,
    ambiguous_matches: ambiguous.sort((a, b) => a.statement_row - b.statement_row),
    duplicate_statement_rows: statementDuplicates(statementRows),
    tolerances: { date_days: dateToleranceDays, amount_cents: amountToleranceCents },
  };
}

export const example = {
  statement: { currency: 'CAD', opening_balance_cents: 10000, closing_balance_cents: 14850,
    rows: [
      { date: '2026-11-01', description: 'Coffee shop', amount_cents: -650, balance_cents: 9350 },
      { date: '2026-11-02', description: 'Client invoice 104', amount_cents: 5500, balance_cents: 14850 },
    ] },
  ledger_rows: [
    { date: '2026-11-01', description: 'Coffee shop', amount_cents: -650 },
    { date: '2026-11-02', description: 'Client invoice 104', amount_cents: 5500 },
  ],
};
