module.exports = {
  displayName: 'US-07',

  testEnvironment: 'node',

  transform: {},

  testMatch: [
    '<rootDir>/integration/**/*.test.mjs'
  ],

  coverageProvider: 'v8',

  collectCoverageFrom: [
    'server/**/*.js',
    '!server/**/*.test.js',
    '!server/index.js',
    'src/utils/*.js',
    'src/services/apiClient.js',
    'src/services/aiService.js',
    'src/services/serverSupport.js'
  ],

  coverageDirectory: '<rootDir>/coverage/us07',

  coverageReporters: [
    'text',
    'html',
    'json-summary'
  ],

  coverageThreshold: {
    global: {
      statements: 80,
      branches: 70,
      functions: 80,
      lines: 80
    }
  }
};