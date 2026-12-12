module.exports = {
  displayName: 'WorkPulse BE-05',
  testEnvironment: 'node',
  roots: ['<rootDir>/integration/be05'],
  testRegex: '\\.test\\.mjs$',
  transform: {},
  collectCoverageFrom: [
    'src/services/apiClient.js',
    'src/services/aiService.js',
    'server/controllers/*.js',
    'server/routes/*.js'
  ],
  coverageProvider: 'v8',
  coverageDirectory: '<rootDir>/coverage/be05'
};
