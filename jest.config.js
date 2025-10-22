module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js'],
  verbose: false,
  forceExit: true,
  testTimeout: 45000,
  setupFiles: ['dotenv/config', '<rootDir>/tests/jest.env.js'],
  setupFilesAfterEnv: ['<rootDir>/tests/jest.setup.js'],
  detectOpenHandles: true,
};