module.exports = {
  preset: '@vue/cli-plugin-unit-jest',
  transform: {
    '^.+\\.vue$': '@vue/vue3-jest',
    '^.+\\.js$': 'babel-jest',
  },
  testMatch: ['**/*.spec.js'],
  testPathIgnorePatterns: ['/e2e/', '/functions/', '/tests/rules/'],
  transformIgnorePatterns: ['/node_modules/(?!axios|date-fns)'],
  moduleNameMapper: {
    '^axios$': '<rootDir>/node_modules/axios/dist/node/axios.cjs',
    '\\.(mp4|webm|jpg|jpeg)$': '<rootDir>/tests/mocks/fileMock.js',
  },
  setupFilesAfterEnv: ['./tests/mocks/firebase.js', './tests/setup/vuetify.js'],
  resetMocks: true,
  clearMocks: true,
}
