---
name: bank-ledger-audit
description: Use when the user wants to reconcile structured bank statement rows against bookkeeping ledger rows, check balance arithmetic, identify unmatched or duplicate transactions, or review uncertain matches before import or period close.
---

# Bank Ledger CSV Audit

Use the `audit_bank_ledger_preview` MCP tool first for a free trial when both sides have 10 or fewer rows. For larger audits, explain the CAD $0.50 checkout tool and let the user complete checkout before retrieving the report. Never claim a paid report was delivered until `retrieve_paid_bank_ledger_audit` returns it.

## Prepare the data

- Send structured rows with ISO `YYYY-MM-DD` dates and an ISO three-letter currency.
- Convert all money to integer cents. Use negative values for statement debits and positive values for credits.
- Include statement opening and closing balances. Row-level statement balances are optional.
- Preserve original descriptions; do not invent missing entries or silently change amounts.
- Keep the exact same input object when retrieving a paid audit so its session matches.

## Explain results

- Summarize whether the opening balance plus activity equals the stated closing balance and whether row balances tie.
- Describe matched, unmatched, duplicate, and ambiguous rows using row indices and the supplied descriptions.
- A `ready: false` result requires human review. Even with `ready: true`, report what the check verifies and do not make tax, fraud, or bookkeeping classification claims.
- The service processes structured rows only. It does not connect to banks, parse PDFs, categorize transactions, or retain inputs.
