// Migration ponctuelle : chiffre les coordonnées encore en clair dans la table des fiches.
// Usage : TABLE_LISTING=… KMS_KEY_ID=… npx tsx scripts/seal-existing.ts
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { SENSITIVE, sealContacts, openContacts } from '../amplify/functions/shared/seal';

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: 'eu-west-3' }), { marshallOptions: { removeUndefinedValues: true } });
const TABLE = process.env.TABLE_LISTING!;
let start: Record<string, any> | undefined, done = 0, total = 0;
do {
  const r = await ddb.send(new ScanCommand({ TableName: TABLE, ExclusiveStartKey: start }));
  for (const l of r.Items ?? []) {
    total++;
    if (!SENSITIVE.some((k) => k in l)) continue;
    const before = SENSITIVE.filter((k) => l[k]).length;
    await sealContacts(l);
    const back = await openContacts(l);
    if (Object.keys(back).length !== before) throw new Error(`Vérification échouée pour ${l.id}`);
    await ddb.send(new PutCommand({ TableName: TABLE, Item: l }));
    done++;
  }
  start = r.LastEvaluatedKey;
} while (start);
console.log(`${done} fiche(s) chiffrée(s) sur ${total}`);
