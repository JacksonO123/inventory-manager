const nextJest = require('next/jest.js');

const createJestConfig = nextJest({
  dir: './'
});

const config = {
  displayName: '@invm/web',
  preset: '../../jest.preset.ts',
  transform: {
    '^(?!.*\\.(js|jsx|ts|tsx|css|json)$)': '@nx/react/plugins/jest'
  },
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx'],
  // Mirrors the "paths" in tsconfig.base.json, which Jest does not read on its own
  moduleNameMapper: {
    '^@invm/inventory-db-utils$': '<rootDir>/../../packages/inventory-db-utils/src/index.ts',
    '^@invm/api-contracts/web$': '<rootDir>/../../packages/api-contracts/src/web/index.ts',
    '^@invm/api-contracts/schemas$': '<rootDir>/../../packages/api-contracts/src/schemas/index.ts',
    '^@invm/push-service$': '<rootDir>/../../packages/push-service/src/index.ts'
  },
  coverageDirectory: '../../coverage/apps/web',
  testEnvironment: 'jsdom',
  // Polyfill Node globals (e.g. `structuredClone`) that the gt-i18n runtime
  // needs but jsdom does not provide.
  setupFiles: ['<rootDir>/jest.setup.js']
};

const jestConfig = createJestConfig(config);

module.exports = async () => {
  const resolved = await jestConfig();
  for (const value of Object.values(resolved.transform)) {
    if (Array.isArray(value) && value[1]?.resolvedBaseUrl) {
      value[1] = { ...value[1], resolvedBaseUrl: undefined };
    }
  }
  return resolved;
};
