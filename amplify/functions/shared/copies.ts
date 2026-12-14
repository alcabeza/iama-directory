import { randomInt } from 'node:crypto';
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { GetCommand, PutCommand, ScanCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { ddb } from './listing';
import { stampPdf } from './stamp';

// Exemplaires nominatifs : un par lecteur, par livre et par langue, avec un code de traçabilité unique (IAMA-XXXX-XXXX).
// Le PDF est fabriqué une fois, en arrière-plan (Lambda « stamp »), puis gardé dans copies/ du compartiment de la bibliothèque.
// Si le fichier maître change (corrections), l'exemplaire est refait avec le même code.

const s3 = new S3Client({});
const lambda = new LambdaClient({});
const BUCKET = process.env.LIBRARY_BUCKET ?? '';
const TABLE = process.env.TABLE_COPY ?? '';
const STAMP = process.env.STAMP_FUNCTION ?? '';
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export type Copy = {
  id: string; // le code, IAMA-XXXX-XXXX
  owner: string; name: string; email: string; item: string; lang: string;
  status: 'pending' | 'ready' | 'failed'; masterKey: string; masterEtag?: string; fileKey: string; fileName: string;
  requestedAt: string; readyAt?: string; downloads?: number; lastDownloadAt?: string; error?: string;
};

const newCode = () => {
  const pick = () => Array.from({ length: 4 }, () => ALPHA[randomInt(ALPHA.length)]).join('');
  return `IAMA-${pick()}-${pick()}`;
};

async function scanCopies(): Promise<Copy[]> {
  const out: Copy[] = [];
  let ExclusiveStartKey: Record<string, any> | undefined;
  do {
    const r = await ddb.send(new ScanCommand({ TableName: TABLE, ExclusiveStartKey }));
    out.push(...((r.Items as Copy[]) ?? []));
    ExclusiveStartKey = r.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return out;
}

const signed = (c: Copy) => getSignedUrl(s3, new GetObjectCommand({
  Bucket: BUCKET, Key: c.fileKey, ResponseContentDisposition: `attachment; filename="${c.fileName}"`, ResponseContentType: 'application/pdf',
}), { expiresIn: 300 });

/** Exemplaire nominatif : lien s'il est prêt, sinon fabrication lancée (le navigateur redemande quelques secondes plus tard). */
export async function nominativeLink(p: { owner: string; name: string; email: string; item: string; lang: string; masterKey: string; baseName: string }) {
  const head = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: p.masterKey }));
  const etag = head.ETag ?? '';
  let c = (await scanCopies()).find((x) => x.owner === p.owner && x.item === p.item && x.lang === p.lang) ?? null;

  if (c && c.status === 'ready' && c.masterEtag === etag) {
    await ddb.send(new UpdateCommand({ TableName: TABLE, Key: { id: c.id }, UpdateExpression: 'ADD downloads :one SET lastDownloadAt = :t', ExpressionAttributeValues: { ':one': 1, ':t': new Date().toISOString() } }));
    console.log(JSON.stringify({ event: 'copy-download', code: c.id, item: c.item, lang: c.lang }));
    return { ready: true, url: await signed(c), code: c.id };
  }
  // Déjà en cours depuis moins de cinq minutes : on attend
  if (c && c.status === 'pending' && Date.now() - Date.parse(c.requestedAt) < 300_000 && c.masterEtag === etag) return { ready: false, code: c.id };

  if (!c) {
    let id = newCode();
    while ((await ddb.send(new GetCommand({ TableName: TABLE, Key: { id } }))).Item) id = newCode();
    c = {
      id, owner: p.owner, name: p.name, email: p.email, item: p.item, lang: p.lang, status: 'pending', masterKey: p.masterKey,
      fileKey: `copies/${id}.pdf`, fileName: `${p.baseName}_${id}.pdf`, requestedAt: new Date().toISOString(), downloads: 0,
    };
  }
  c.status = 'pending'; c.masterEtag = etag; c.masterKey = p.masterKey; c.requestedAt = new Date().toISOString(); c.name = p.name; delete c.error;
  await ddb.send(new PutCommand({ TableName: TABLE, Item: { ...c, __typename: 'Copy' } }));
  await lambda.send(new InvokeCommand({ FunctionName: STAMP, InvocationType: 'Event', Payload: Buffer.from(JSON.stringify({ code: c.id })) }));
  return { ready: false, code: c.id };
}

/** Lambda « stamp » : fabrique le PDF nominatif d'un exemplaire. */
export async function makeCopy(code: string) {
  const c = (await ddb.send(new GetCommand({ TableName: TABLE, Key: { id: code } }))).Item as Copy | undefined;
  if (!c) return { ok: false };
  try {
    const o = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: c.masterKey }));
    const master = await o.Body!.transformToByteArray();
    const pdf = await stampPdf(master, { code: c.id, name: c.name, email: c.email, lang: c.lang, date: c.requestedAt, title: c.item });
    await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: c.fileKey, Body: pdf, ContentType: 'application/pdf' }));
    await ddb.send(new UpdateCommand({ TableName: TABLE, Key: { id: c.id }, UpdateExpression: 'SET #s = :r, readyAt = :t REMOVE #e', ExpressionAttributeNames: { '#s': 'status', '#e': 'error' }, ExpressionAttributeValues: { ':r': 'ready', ':t': new Date().toISOString() } }));
    console.log(JSON.stringify({ event: 'copy-ready', code: c.id, bytes: pdf.length }));
    return { ok: true };
  } catch (e: any) {
    console.error('copy failed', c.id, e?.message);
    await ddb.send(new UpdateCommand({ TableName: TABLE, Key: { id: c.id }, UpdateExpression: 'SET #s = :f, #e = :m', ExpressionAttributeNames: { '#s': 'status', '#e': 'error' }, ExpressionAttributeValues: { ':f': 'failed', ':m': String(e?.message ?? e).slice(0, 300) } }));
    return { ok: false };
  }
}

/** Administration : registre des exemplaires (retrouver le destinataire d'un code). */
export async function adminCopies() {
  return (await scanCopies())
    .map(({ masterEtag, fileKey, masterKey, ...c }) => c)
    .sort((a, b) => String(b.requestedAt).localeCompare(String(a.requestedAt)));
}
