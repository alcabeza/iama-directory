import { referenceAuth } from '@aws-amplify/backend';

// Pool Cognito partagé avec evaluation.iama.fr (mêmes comptes formateurs, même double authentification).
export const auth = referenceAuth({
  userPoolId: 'eu-west-3_vjnQew1xE',
  userPoolClientId: '7bfjav05eka86nmq5k4uq0fbe0',
  identityPoolId: 'eu-west-3:4e3ec1fa-9d4f-46c6-a1ae-2d62569e25a4',
  authRoleArn: 'arn:aws:iam::930090805957:role/amplify-d2d1pjajzqd0gq-ma-amplifyAuthauthenticatedU-Fi43ME0GpKEJ',
  unauthRoleArn: 'arn:aws:iam::930090805957:role/amplify-d2d1pjajzqd0gq-ma-amplifyAuthunauthenticate-VmD6JomQC0pb',
});
