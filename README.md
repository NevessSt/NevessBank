# Money Management Backend (Nevess Bank)

A full-featured backend for a Money Management app with:
- User auth (JWT), profile
- Wallet operations (topup, transfer) with atomic updates where supported
- Spending tracker (expenses), savings goals
- Insights and summaries
- Jest + Supertest tests using in-memory MongoDB
- Docker and Compose for local deployment

## Setup (Local)

1. Clone or create this folder.
2. Copy `.env.example` to `.env` and set values.
3. Install dependencies:
   - `npm install`
4. Start dev:
   - `npm run dev`
5. Health check: `GET http://localhost:5000/health`

## Environment Variables

- `PORT` (default `5000`)
- `NODE_ENV` (e.g., `development`)
- `MONGO_URI` (e.g., `mongodb://localhost:27017/money_management_db` or `mongodb://mongo:27017/money_management_db` in docker)
- `TEST_MONGO_URI` (optional for tests; we use in-memory server by default)
- `JWT_SECRET` (set a long random string)
- `JWT_ACCESS_EXPIRY` (`15m` default)
- `JWT_REFRESH_EXPIRY` (`30d` default)
- `OPENAI_API_KEY` (optional for AI insights)
- `PAYSTACK_SECRET`, `FLUTTERWAVE_SECRET` (for webhook verification)
- `LOG_LEVEL` (`info`)

## Run with Docker

- Build and start: `docker-compose up --build`
- App: `http://localhost:5000`
- Mongo: `localhost:27017` (volume `mongodata` persists data)

## Tests

- `npm test`
- Uses `mongodb-memory-server` by default; will fallback to `TEST_MONGO_URI` if provided.

## Testing Troubleshooting

- Set `TEST_MONGO_URI` to a running local MongoDB when in-memory server cannot start quickly.
  - Example: `cross-env TEST_MONGO_URI=mongodb://127.0.0.1:27017/money_management_test npm test`
  - On Windows, prefer `127.0.0.1` over `localhost` to avoid IPv6 `::1` connection issues.
- If corporate firewall/proxy blocks the MongoDB binary download for `mongodb-memory-server`, allow the download or set `MONGOMS_DOWNLOAD_URL` to a reachable mirror.
- If you see `MongooseServerSelectionError: ECONNREFUSED ...:27017`, ensure MongoDB is running locally or via Docker.
  - Docker: start with `docker-compose up -d mongo`, then use the URI above.
- If Jest hangs, we set fast-fail timeouts:
  - In-memory startup timeout: 5s
  - `serverSelectionTimeoutMS`: 3s
  - You can also run `npm test -- --detectOpenHandles` to surface dangling handles.
- Warning about duplicate indexes: If you see `Duplicate schema index on {"user":1}` in logs, remove one of the duplicate definitions (either `index: true` on the field or the `schema.index()` call) in the corresponding model.
- Uses `mongodb-memory-server` with a replica set for transaction support.

## API Routes (Examples)

Auth
- `POST /api/auth/register` { name, email, password }
- `POST /api/auth/login` { email, password }
- `POST /api/auth/refresh` { refreshToken }
- `GET /api/auth/profile` (Bearer token)

Wallet
- `POST /api/wallet/topup` { amount } (Bearer token)
- `POST /api/wallet/transfer` { toUserId, amount } (Bearer token)
- `GET /api/wallet/summary` (Bearer token)

Expenses
- `POST /api/expenses` { category, amount, description, date }
- `GET /api/expenses`
- `PUT /api/expenses/:id`
- `DELETE /api/expenses/:id`

Goals
- `POST /api/goals` { name, targetAmount, deadline }
- `GET /api/goals`
- `PUT /api/goals/:id`
- `DELETE /api/goals/:id`

Insights
- `GET /api/insights/summary`
- `GET /api/insights/suggestions`

See `requests.http` for ready-to-use examples.

## Security Considerations

- JWT tokens: access (short-lived) + refresh (long-lived) with rotation on refresh.
- Passwords are hashed with bcrypt.
- Webhook verification: verify `x-signature` against `PAYSTACK_SECRET` / `FLUTTERWAVE_SECRET`.
- PCI: Do not store card PAN/CVV in backend; use payment gateways.
- KYC: Integrate third-party APIs (e.g., bank data providers) for identity checks.
- Rate limiting and IP allowlists recommended for sensitive endpoints.

## Deployment Hints (Render/Railway)

- Use `Procfile` (`web: node server.js`).
- Set env vars in the platform dashboard.
- Point `MONGO_URI` to a managed MongoDB (Atlas or managed service).

## Design Decisions

See `design_decisions.md` for database choice, JWT flow, and extension to bank APIs and gateways.