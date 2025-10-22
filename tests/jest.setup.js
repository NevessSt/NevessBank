process.env.NODE_ENV = 'test';
// Allow login without email verification in tests to match legacy expectations
if (!process.env.ALLOW_UNVERIFIED_LOGIN) process.env.ALLOW_UNVERIFIED_LOGIN = 'true';
// Disable emails during tests to avoid SMTP noise and external calls
if (!process.env.SEND_VERIFICATION_EMAIL) process.env.SEND_VERIFICATION_EMAIL = 'false';
if (!process.env.SEND_WELCOME_EMAIL) process.env.SEND_WELCOME_EMAIL = 'false';