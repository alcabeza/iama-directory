import { referenceAuth } from '@aws-amplify/backend';

// Pool Cognito partagé avec evaluation.iama.fr et veille.iama.fr ; client « iama-directory » propre à l'annuaire (créé par l'app de pré-évaluation, propriétaire du pool).
export const auth = referenceAuth({
  userPoolId: 'eu-west-3_vjnQew1xE',
  userPoolClientId: '4pl98mnp74dn4b7rk4pgo0d3k2',
  identityPoolId: 'eu-west-3:4e3ec1fa-9d4f-46c6-a1ae-2d62569e25a4',
  authRoleArn: 'arn:aws:iam::930090805957:role/amplify-d2d1pjajzqd0gq-ma-amplifyAuthauthenticatedU-Fi43ME0GpKEJ',
  unauthRoleArn: 'arn:aws:iam::930090805957:role/amplify-d2d1pjajzqd0gq-ma-amplifyAuthunauthenticate-VmD6JomQC0pb',
});
