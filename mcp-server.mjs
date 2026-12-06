import { env } from 'cloudflare:workers';
import { McpServer } from '@modelcontextprotocol/server';
import { createMcpHandler } from 'agents/mcp/server';
import { z } from 'zod';
import { createStripeCheckoutSession, retrieveStripePaidReport } from './stripe-payment.mjs';

function resultText(value) {
  return { content: [{ type: 'text', text: JSON.stringify(value) }] };
}

export function createBankLedgerMcpHandler({ name, run, inputSchema }) {
  return createMcpHandler(() => {
    const server = new McpServer({ name, version: '0.1.0' });
    const { statement, ledger_rows: ledgerRows, date_tolerance_days: dateToleranceDays,
      amount_tolerance_cents: amountToleranceCents } = inputSchema.shape;
    const previewInput = {
      statement: statement.extend({ rows: statement.shape.rows.max(10) }),
      ledger_rows: ledgerRows.max(10),
      date_tolerance_days: dateToleranceDays,
      amount_tolerance_cents: amountToleranceCents,
    };

    server.registerTool('audit_bank_ledger_preview', {
      description: 'Free trial: reconcile up to 10 statement rows and 10 ledger rows. Returns matches, unmatched rows, duplicates, ambiguities, and balance checks. All amounts are signed integer cents; statement debits are negative and credits positive.',
      inputSchema: previewInput,
    }, async input => {
      try { return resultText(run(input)); }
      catch (error) { return { ...resultText({ error: error.message }), isError: true }; }
    });

    server.registerTool('create_bank_ledger_audit_checkout', {
      description: 'Create a CAD $0.50 Stripe Checkout session for a full bank statement reconciliation. This does not charge until the user completes Stripe Checkout. Submit the exact same input with its session ID to retrieve the report.',
      inputSchema,
    }, async input => {
      if (!env.STRIPE_SECRET_KEY) return { ...resultText({ error: 'Stripe is not configured for this service.' }), isError: true };
      try {
        const checkout = await createStripeCheckoutSession({ input, origin: 'https://bank-ledger-csv-audit.defcronyke.workers.dev',
          secretKey: env.STRIPE_SECRET_KEY, productName: name });
        return resultText(checkout);
      } catch (error) { return { ...resultText({ error: error.message }), isError: true }; }
    });

    server.registerTool('retrieve_paid_bank_ledger_audit', {
      description: 'Retrieve a full reconciliation only after Stripe confirms the provided Checkout session is paid and matches this exact input.',
      inputSchema: { input: inputSchema, session_id: z.string().regex(/^cs_(test_|live_)?[A-Za-z0-9]+$/) },
    }, async ({ input, session_id: sessionId }) => {
      if (!env.STRIPE_SECRET_KEY) return { ...resultText({ error: 'Stripe is not configured for this service.' }), isError: true };
      try {
        const audit = await retrieveStripePaidReport({ input, sessionId, secretKey: env.STRIPE_SECRET_KEY,
          productName: name, run });
        return resultText(audit);
      } catch (error) { return { ...resultText({ error: error.message }), isError: true }; }
    });

    return server;
  }, { route: '/mcp', legacy: 'stateless' });
}
