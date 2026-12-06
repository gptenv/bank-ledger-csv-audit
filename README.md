# Bank Ledger CSV Audit

Reconcile structured bank statement rows against bookkeeping ledger rows before import or period close. It verifies statement arithmetic and per-row running balances, matches transactions using amount/date tolerances and normalized descriptions, and flags duplicates, unmatched rows, and ambiguous candidates. It does not read PDFs, connect to bank accounts, categorize entries, or store submitted transaction data.

The stateless MCP server is at `/mcp`. Its `audit_bank_ledger_preview` tool is a free trial for up to 10 statement and 10 ledger rows. Full audits cost 0.04 USDC on Base through x402 at `POST /v1/audit`; Stripe Checkout is available by MCP for CAD $0.50 when `STRIPE_SECRET_KEY` is configured, or through `POST /v1/stripe-checkout` and `POST /v1/stripe-result`. The payment page also lists ETH/EVM, Bitcoin, Interac e-Transfer, and PayPal arrangements.

The private ChatGPT plugin package source is in [`chatgpt-plugin/`](chatgpt-plugin/). It connects to the production `/mcp` endpoint and includes an audit workflow skill.

## Input conventions

- Use ISO `YYYY-MM-DD` dates and three-letter ISO currency codes.
- Use integer cents for every amount. Statement debits are negative; credits are positive.
- The statement has opening and closing balances. Optional row balances are checked after each transaction.
- Ledger descriptions are compared after case and punctuation normalization. Amount and date tolerances are configurable; ambiguous candidates are reported rather than guessed.
- Each side supports up to 2,000 rows. The service processes the supplied rows in memory and does not retain them.

## Local development

Run `npm ci`, `npm test`, and `npm run build`. Deploy with `npx wrangler deploy`. Set the `STRIPE_SECRET_KEY` Worker secret from the SaladFinder Stripe account to activate card checkout. The Stripe account connection currently requires reauthentication; without the secret, Stripe routes return HTTP 503. The x402 route and free preview remain available.

## Example

Fetch `/example` for a complete synthetic request and result. The sample contains no real bank or customer data.
