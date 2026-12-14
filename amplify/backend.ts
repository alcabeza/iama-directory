import { defineBackend } from '@aws-amplify/backend';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Duration, RemovalPolicy, Stack, Tags } from 'aws-cdk-lib';
import { Key, KeySpec, KeyUsage } from 'aws-cdk-lib/aws-kms';
import { CfnUserPoolGroup } from 'aws-cdk-lib/aws-cognito';
import { BlockPublicAccess, Bucket, BucketEncryption } from 'aws-cdk-lib/aws-s3';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { api } from './functions/api/resource';
import { recheck } from './functions/recheck/resource';
import { stamp } from './functions/stamp/resource';

const backend = defineBackend({ auth, data, api, recheck, stamp });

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
// Clé KMS dédiée au chiffrement applicatif des coordonnées (rotation annuelle, conservée si la pile est supprimée)
const contactKey = new Key(Stack.of(backend.api.resources.lambda), 'DirectoryContactKey', {
  description: 'iama Directory : chiffrement applicatif des coordonnees des fiches',
  enableKeyRotation: true,
  removalPolicy: RemovalPolicy.RETAIN,
  pendingWindow: Duration.days(30),
});
for (const fn of [backend.api, backend.recheck]) {
  contactKey.grant(fn.resources.lambda, 'kms:GenerateDataKey', 'kms:Decrypt');
  fn.addEnvironment('KMS_KEY_ID', contactKey.keyArn);
}
// Voice of AAI : table des posts, clé HMAC pour relier un post à son auteur sans l'identifier
const posts = backend.data.resources.tables.Post;
posts.grantReadWriteData(backend.api.resources.lambda);
backend.api.addEnvironment('TABLE_POST', posts.tableName);
const voiceMacKey = new Key(Stack.of(backend.api.resources.lambda), 'VoiceAuthorMacKey', {
  description: 'Voice of AAI : empreintes HMAC des auteurs et des reactions',
  keySpec: KeySpec.HMAC_256,
  keyUsage: KeyUsage.GENERATE_VERIFY_MAC,
  removalPolicy: RemovalPolicy.RETAIN,
  pendingWindow: Duration.days(30),
});
voiceMacKey.grant(backend.api.resources.lambda, 'kms:GenerateMac');
backend.api.addEnvironment('KMS_MAC_KEY_ID', voiceMacKey.keyArn);
backend.api.resources.lambda.addToRolePolicy(new PolicyStatement({ actions: ['cognito-idp:ListUsersInGroup'], resources: [poolArn] }));
// Version anglaise automatique des posts (Amazon Translate, région de Paris)
backend.api.resources.lambda.addToRolePolicy(new PolicyStatement({ actions: ['translate:TranslateText'], resources: ['*'] }));
backend.api.addEnvironment('PROFILE_TABLE', PROFILE_TABLE);
backend.api.resources.lambda.addToRolePolicy(new PolicyStatement({
  actions: ['dynamodb:GetItem'],
  resources: [`arn:aws:dynamodb:${backend.stack.region}:${backend.stack.account}:table/${PROFILE_TABLE}`],
}));

// Référentiel des lecteurs certifiés AWS : table à part, groupe « readers » du pool partagé
const readers = backend.data.resources.tables.Reader;
for (const fn of [backend.api, backend.recheck]) {
  readers.grantReadWriteData(fn.resources.lambda);
  fn.addEnvironment('TABLE_READER', readers.tableName);
  // Désinscription : suppression du compte créé pour le référentiel, s'il ne sert à rien d'autre
  fn.resources.lambda.addToRolePolicy(new PolicyStatement({ actions: ['cognito-idp:AdminDeleteUser'], resources: [poolArn] }));
}
// Espace instructeur : sessions et liens d'invitation ; groupe « trainees » pour les stagiaires invités
for (const [t, env] of [[backend.data.resources.tables.InviteSession, 'TABLE_INVITE_SESSION'], [backend.data.resources.tables.Invite, 'TABLE_INVITE']] as const) {
  t.grantReadWriteData(backend.api.resources.lambda);
  backend.api.addEnvironment(env, t.tableName);
}
new CfnUserPoolGroup(Stack.of(backend.api.resources.lambda), 'TraineesGroup', {
  userPoolId: USER_POOL_ID,
  groupName: 'trainees',
  description: 'Stagiaires invites par un instructeur : livres IAMA de leur session seulement',
});
new CfnUserPoolGroup(Stack.of(backend.api.resources.lambda), 'ReadersGroup', {
  userPoolId: USER_POOL_ID,
  groupName: 'readers',
  description: 'Lecteurs certifies AWS inscrits au referentiel des livres IAMA (directory.iama.fr/#/readers)',
});

// Bibliothèque des instructeurs : compartiment privé des PDF, lu seulement par la Lambda (liens signés de cinq minutes)
const libraryBucket = new Bucket(Stack.of(backend.api.resources.lambda), 'LibraryBucket', {
  blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
  encryption: BucketEncryption.S3_MANAGED,
  enforceSSL: true,
  versioned: true,
  removalPolicy: RemovalPolicy.RETAIN,
});
libraryBucket.grantRead(backend.api.resources.lambda);
backend.api.addEnvironment('LIBRARY_BUCKET', libraryBucket.bucketName);
// Exemplaires nominatifs : registre des codes, fabrication en arrière-plan par la Lambda « stamp »
const copies = backend.data.resources.tables.Copy;
const stampFn = backend.stamp.resources.lambda;
libraryBucket.grantReadWrite(stampFn);
backend.stamp.addEnvironment('LIBRARY_BUCKET', libraryBucket.bucketName);
for (const fn of [backend.api, backend.stamp]) {
  copies.grantReadWriteData(fn.resources.lambda);
  fn.addEnvironment('TABLE_COPY', copies.tableName);
}
stampFn.grantInvoke(backend.api.resources.lambda);
backend.api.addEnvironment('STAMP_FUNCTION', stampFn.functionName);
backend.addOutput({ custom: { libraryBucket: libraryBucket.bucketName } });

Tags.of(backend.stack).add('project', 'iama-directory');
Tags.of(backend.stack).add('app', 'directory.iama.fr');
