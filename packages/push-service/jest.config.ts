/** @type {import('@jest/types').Config.InitialOptions} */
export default async () => ({
  displayName: '@invm/push-service',
  preset: '../../jest.preset.ts',
  transform: {
    '^.+\\.[tj]s$': ['@swc/jest', { swcrc: false }]
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  testEnvironment: 'node',
  moduleNameMapper: {
    '^@invm/api-contracts/schemas$': '<rootDir>/../../packages/api-contracts/src/schemas/index.ts'
  },
  coverageDirectory: '../../coverage/packages/push-service'
});
