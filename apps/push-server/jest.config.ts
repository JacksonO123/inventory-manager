/** @type {import('@jest/types').Config.InitialOptions} */
export default async () => ({
  displayName: '@invm/push-server',
  preset: '../../jest.preset.ts',
  testEnvironment: 'node',
  coverageDirectory: '../../coverage/apps/push-server'
});
