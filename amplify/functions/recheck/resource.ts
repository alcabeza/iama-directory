import { defineFunction } from '@aws-amplify/backend';

// Le 1er de chaque mois à 4 h UTC : nouvelle lecture de tous les badges
export const recheck = defineFunction({
  name: 'directory-recheck',
  entry: './handler.ts',
  timeoutSeconds: 900,
  memoryMB: 512,
  runtime: 22,
  schedule: '0 4 1 * ? *',
  resourceGroupName: 'data',
});
