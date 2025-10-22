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

// --- Tests ---

describe('Auth flow', () => {
  test('Register -> login -> get profile', async () => {
    // Clear users
    await mongoose.connection.collection('users').deleteMany({});

    // Register
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Test User', email: 'test@example.com', password: 'Passw0rd!' })
      .expect(201);

    const registeredEmail = registerRes.body.user ? registerRes.body.user.email : registerRes.body.email;
    expect(registeredEmail).toBe('test@example.com');

    // Login
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'test@example.com', password: 'Passw0rd!' })
      .expect(200);

    const token = loginRes.body.tokens ? loginRes.body.tokens.accessToken : loginRes.body.accessToken;
    expect(token).toBeTruthy();

    // Profile
    const profileRes = await request(app)
      .get('/api/auth/profile')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const profileEmail = profileRes.body.user ? profileRes.body.user.email : profileRes.body.email;
    expect(profileEmail).toBe('test@example.com');
  });
});