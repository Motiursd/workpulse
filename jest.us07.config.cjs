module.exports = {
  displayName: 'WorkPulse US-07',
  testEnvironment: 'node',
  testMatch: [
    '<rootDir>/integration/us07/**/*.test.mjs',
  ],
  testPathIgnorePatterns: [
    '/node_modules/',
    '<rootDir>/integration/be05/',
  ],
  transform: {},
  coverageProvider: 'v8',
  collectCoverageFrom: [
    'integration/us07/**/*.mjs',
  ],
  coverageDirectory: '<rootDir>/coverage/us07',
  coverageReporters: [
    'text',
    'html',
    'json-summary',
  ],
};
