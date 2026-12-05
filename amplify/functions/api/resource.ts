import { defineFunction } from '@aws-amplify/backend';

export const api = defineFunction({
  name: 'directory-api',
  entry: './handler.ts',
  timeoutSeconds: 30,
  memoryMB: 512,
  runtime: 22,
  resourceGroupName: 'data',
});
