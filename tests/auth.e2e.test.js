const request = require('supertest');

// Use agent against running server to avoid importing app
const baseURL = process.env.TEST_BASE_URL || 'http://localhost:5000';
const agent = request.agent(baseURL);

// Helper to expect success 200 or 201
function expectSuccess(res) {
  expect([200, 201]).toContain(res.statusCode);
}

// Generate unique email per run
function uniqueEmail(prefix = 'test') {
  const ts = Date.now();
  return `${prefix}.${ts}@example.com`;
}

describe('Auth E2E', () => {
  const password = 'StrongP@ssw0rd123';
  const name = 'Test User';
  const email = uniqueEmail('user');
  let refreshToken;
  let devVerificationToken;

  it('registers a new user', async () => {
    const res = await agent
      .post('/api/auth/register')
      .send({ name, email, password })
      .set('Content-Type', 'application/json');
    expectSuccess(res);
    expect(res.body).toBeDefined();
    // Expect either user or message present
    expect(res.body.user || res.body.data || res.body.message).toBeDefined();
  });

  it('resends verification and captures dev token', async () => {
    const res = await agent
      .post('/api/auth/verify/resend')
      .send({ email })
      .set('Content-Type', 'application/json');
    expectSuccess(res);
    // In dev/test, backend returns devVerificationToken
    devVerificationToken = res.body.devVerificationToken || res.body.token || res.body.data?.devVerificationToken;
    expect(typeof devVerificationToken).toBe('string');
    expect(devVerificationToken.length).toBeGreaterThanOrEqual(6);
  });

  it('verifies email using token', async () => {
    const res = await agent
      .post('/api/auth/verify')
      .send({ token: devVerificationToken })
      .set('Content-Type', 'application/json');
    expectSuccess(res);
    expect((res.body.message || '').toLowerCase()).toContain('verified');
  });

  it('logs in with verified account', async () => {
    const res = await agent
      .post('/api/auth/login')
      .send({ email, password })
      .set('Content-Type', 'application/json');
    expectSuccess(res);
    const accessToken = res.body.tokens?.accessToken || res.body.accessToken || res.body.data?.accessToken;
    refreshToken = res.body.tokens?.refreshToken || res.body.refreshToken || res.body.data?.refreshToken;
    expect(typeof accessToken).toBe('string');
    expect(typeof refreshToken).toBe('string');
  });

  it('refreshes tokens using refreshToken', async () => {
    const res = await agent
      .post('/api/auth/refresh')
      .send({ refreshToken })
      .set('Content-Type', 'application/json');
    expectSuccess(res);
    const newAccessToken = res.body.tokens?.accessToken || res.body.accessToken || res.body.data?.accessToken;
    const newRefreshToken = res.body.tokens?.refreshToken || res.body.refreshToken || res.body.data?.refreshToken;
    expect(typeof newAccessToken).toBe('string');
    expect(typeof newRefreshToken).toBe('string');
    refreshToken = newRefreshToken; // rotate reference
  });

  it('logs out and revokes refresh token', async () => {
    const res = await agent
      .post('/api/auth/logout')
      .send({ refreshToken })
      .set('Content-Type', 'application/json');
    expectSuccess(res);
    expect((res.body.message || '').toLowerCase()).toContain('logged');
  });
});