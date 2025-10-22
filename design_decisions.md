# Design Decisions

## Why MongoDB
- Flexible schema for expenses, goals, and wallet data.
- Aggregations for insights (category breakdown, totals) are concise and performant.
- Transactions available in replica sets; we use them when present for transfers.

## JWT Access + Refresh Flow
- Access tokens are short-lived (`JWT_ACCESS_EXPIRY`), used for API calls.
- Refresh tokens are long-lived (`JWT_REFRESH_EXPIRY`), stored per-user and rotated upon refresh.
- Rotation reduces replay risk; server validates stored token equality.

## Extending to Bank APIs (Mono/Okra)
- Create a `services/bank.js` that wraps SDK/webhooks.
- Store linked accounts per user; schedule periodic sync jobs to fetch balances/transactions.
- Map bank transactions into our `Expense` categories through rules.
- Add webhook verification using HMAC headers and secrets from providers.

## Payment Gateways Integration (Paystack/Flutterwave)
- Use provider SDK/webhooks to handle topups as verified events.
- Verify webhook signatures (`x-paystack-signature` / `verifier` headers).
- On successful events, perform wallet `$inc` updates inside transactions.
- Idempotency keys required; store processed event IDs and reject duplicates.

## Atomic Wallet Updates
- Prefer Mongo transactions when available; otherwise use conditional updates and compensating writes.
- Debit uses guard: `{ balance: { $gte: amount } }` to prevent overdraft.
- Credit uses `$inc` for atomicity per document.

## Error Handling
- All controllers return JSON messages and appropriate status codes.
- Validation and not found checks return `400`/`404` respectively.
- Generic errors return `500` with minimal leakage.