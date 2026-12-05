import { defineBackend } from '@aws-amplify/backend';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Tags } from 'aws-cdk-lib';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { api } from './functions/api/resource';
import { recheck } from './functions/recheck/resource';

const backend = defineBackend({ auth, data, api, recheck });

// Pool Cognito partagé avec evaluation.iama.fr et veille.iama.fr
const USER_POOL_ID = 'eu-west-3_vjnQew1xE';
const poolArn = `arn:aws:cognito-idp:${backend.stack.region}:${backend.stack.account}:userpool/${USER_POOL_ID}`;

// Table du profil formateur commun (nom, photo, LinkedIn, certifications) : sert à préremplir la fiche
const PROFILE_TABLE = 'TrainerProfile-sblzmm3zknggxcuf3ldmnltnl4-NONE';

const table = backend.data.resources.tables.Listing;
for (const fn of [backend.api, backend.recheck]) {
  const lambda = fn.resources.lambda;
  table.grantReadWriteData(lambda);
  fn.addEnvironment('TABLE_LISTING', table.tableName);
  fn.addEnvironment('USER_POOL_ID', USER_POOL_ID);
  // Création du compte AAI et rattachement au groupe « aai » ; retrait du groupe si le badge expire
  lambda.addToRolePolicy(new PolicyStatement({
    actions: ['cognito-idp:AdminCreateUser', 'cognito-idp:AdminGetUser', 'cognito-idp:AdminAddUserToGroup', 'cognito-idp:AdminRemoveUserFromGroup', 'cognito-idp:AdminListGroupsForUser'],
    resources: [poolArn],
  }));
  // E-mails (badge à revérifier, badge expiré) depuis le domaine vérifié iama.fr
  lambda.addToRolePolicy(new PolicyStatement({ actions: ['ses:SendEmail'], resources: [`arn:aws:ses:${backend.stack.region}:${backend.stack.account}:identity/iama.fr`] }));
}
backend.api.addEnvironment('PROFILE_TABLE', PROFILE_TABLE);
backend.api.resources.lambda.addToRolePolicy(new PolicyStatement({
  actions: ['dynamodb:GetItem'],
  resources: [`arn:aws:dynamodb:${backend.stack.region}:${backend.stack.account}:table/${PROFILE_TABLE}`],
}));

Tags.of(backend.stack).add('project', 'iama-directory');
Tags.of(backend.stack).add('app', 'directory.iama.fr');
