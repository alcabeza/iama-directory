import { defineFunction } from '@aws-amplify/backend';

// Fabrication des exemplaires nominatifs (PDF de 500 pages) : appelée en asynchrone par l'API
export const stamp = defineFunction({
  name: 'directory-stamp',
  entry: './handler.ts',
  timeoutSeconds: 300,
  memoryMB: 2048,
  runtime: 22,
  resourceGroupName: 'data',
});
