module.exports = {
  testEnvironment: 'node',
  transform: {
    '^.+\\.jsx?$': 'babel-jest',
  },
  roots: ['<rootDir>/tests'],
  collectCoverageFrom: [
    'src/services/serverSupport.js',
    'src/services/aiEndpointService.js',
  ],
};
