const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');

let memServer;
const STARTUP_TIMEOUT_MS = 5000; // Fail fast to avoid long hangs when binaries can't download

async function createMemoryServerWithTimeout(ms = STARTUP_TIMEOUT_MS) {
  return Promise.race([
    MongoMemoryServer.create(),
    new Promise((_, reject) =>
      setTimeout(
        () =>
          reject(
            new Error(
              'mongodb-memory-server startup timed out — likely blocked by firewall or no internet. Set TEST_MONGO_URI to a running MongoDB (e.g., local install or docker-compose) to run tests.'
            )
          ),
        ms
      )
    ),
  ]);
}

beforeAll(async () => {
  const TEST_URI = process.env.TEST_MONGO_URI;
  if (TEST_URI) {
    try {
      await mongoose.connect(TEST_URI, { serverSelectionTimeoutMS: 3000 });
      return;
    } catch (connectErr) {
      console.warn('TEST_MONGO_URI connection failed, falling back to in-memory:', connectErr.message);
    }
  }

  try {
    memServer = await createMemoryServerWithTimeout();
    const uri = memServer.getUri();
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
  } catch (err) {
    throw new Error(
      'Failed to start in-memory MongoDB quickly. Set TEST_MONGO_URI to a running MongoDB (e.g., docker-compose).\n' +
        (err && err.message ? err.message : '')
    );
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  if (memServer) await memServer.stop();
});

afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
});

// --- Tests ---

describe('Wallet operations', () => {
  async function registerAndLogin(name, email) {
    await request(app)
      .post('/api/auth/register')
      .send({ name, email, password: 'Passw0rd!' })
      .expect(201);
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'Passw0rd!' })
      .expect(200);
    // Using tokens.accessToken to match current API shape
    return loginRes.body.tokens ? loginRes.body.tokens.accessToken : loginRes.body.accessToken;
  }

  test('Topup -> balance increases', async () => {
    const token = await registerAndLogin('Bob', 'bob@example.com');

    const topupRes = await request(app)
      .post('/api/wallet/topup')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 1000 })
      .expect(200);

    expect(topupRes.body).toHaveProperty('balance');
    expect(topupRes.body.balance).toBeGreaterThanOrEqual(1000);
  });

  test('Transfer -> balances updated correctly', async () => {
    const tokenA = await registerAndLogin('Carol', 'carol@example.com');
    const tokenB = await registerAndLogin('Dave', 'dave@example.com');

    // Get Dave's profile
    const profileB = await request(app)
      .get('/api/auth/profile')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);

    const daveId = profileB.body.user ? profileB.body.user._id : profileB.body._id;

    // Topup Carol
    await request(app)
      .post('/api/wallet/topup')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ amount: 2000 })
      .expect(200);

    // Transfer 500 from Carol to Dave
    const transferRes = await request(app)
      .post('/api/wallet/transfer')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ toUserId: daveId, amount: 500 })
      .expect(200);

    expect(transferRes.body).toHaveProperty('fromBalance');
    expect(transferRes.body).toHaveProperty('toBalance');
    expect(transferRes.body.fromBalance).toBeGreaterThanOrEqual(1500);
    expect(transferRes.body.toBalance).toBeGreaterThanOrEqual(500);
  });
});