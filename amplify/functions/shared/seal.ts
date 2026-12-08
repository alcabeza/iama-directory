// Chiffrement applicatif des coordonnées (enveloppe KMS + AES-256-GCM).
// Les coordonnées ne sont jamais écrites en clair dans la table : elles sont réunies dans un bloc chiffré,
// dont la clé de données est elle-même chiffrée par une clé KMS dédiée et liée à l'identifiant de la fiche.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { DecryptCommand, GenerateDataKeyCommand, GenerateMacCommand, KMSClient } from '@aws-sdk/client-kms';

import { CONTACT_FIELDS } from '../../../src/catalog';

export const SENSITIVE = CONTACT_FIELDS;
export type Sensitive = (typeof SENSITIVE)[number];

const kms = new KMSClient({});
const KEY_ID = () => {
  const k = process.env.KMS_KEY_ID;
  if (!k) throw new Error('KMS_KEY_ID manquant');
  return k;
};
const context = (id: string) => ({ app: 'iama-directory', listing: id });
// Clés de données déchiffrées, gardées en mémoire le temps de vie de la Lambda
const cache = new Map<string, Buffer>();

type Sealed = { v: 1; k: string; iv: string; tag: string; ct: string };

/** Déplace les coordonnées en clair de la fiche vers un bloc chiffré. Sans effet si la fiche n'en contient pas. */
export async function sealContacts(l: Record<string, any>): Promise<void> {
  if (!SENSITIVE.some((k) => k in l)) return;
  const values: Partial<Record<Sensitive, string>> = {};
  for (const k of SENSITIVE) {
    if (typeof l[k] === 'string' && l[k]) values[k] = l[k];
    delete l[k];
  }
  if (!Object.keys(values).length) { delete l.sealed; return; }
  const dk = await kms.send(new GenerateDataKeyCommand({ KeyId: KEY_ID(), KeySpec: 'AES_256', EncryptionContext: context(l.id) }));
  const key = Buffer.from(dk.Plaintext!);
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(l.id));
  const ct = Buffer.concat([c.update(JSON.stringify(values), 'utf8'), c.final()]);
  const sealed: Sealed = { v: 1, k: Buffer.from(dk.CiphertextBlob!).toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), ct: ct.toString('base64') };
  key.fill(0);
  l.sealed = JSON.stringify(sealed);
}

/** Coordonnées déchiffrées d'une fiche (objet vide si aucune). */
export async function openContacts(l: Record<string, any>): Promise<Partial<Record<Sensitive, string>>> {
  if (!l.sealed) return {};
  const s = JSON.parse(l.sealed) as Sealed;
  let key = cache.get(s.k);
  if (!key) {
    const r = await kms.send(new DecryptCommand({ CiphertextBlob: Buffer.from(s.k, 'base64'), KeyId: KEY_ID(), EncryptionContext: context(l.id) }));
    key = Buffer.from(r.Plaintext!);
    cache.set(s.k, key);
  }
  const d = createDecipheriv('aes-256-gcm', key, Buffer.from(s.iv, 'base64'));
  d.setAAD(Buffer.from(l.id));
  d.setAuthTag(Buffer.from(s.tag, 'base64'));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(s.ct, 'base64')), d.final()]).toString('utf8'));
}

// ---- Valeurs scellées génériques (auteur des posts Voice of AAI) et empreintes HMAC ----

/** Chiffre un objet JSON, lié à un identifiant (contexte KMS et données authentifiées). */
export async function sealValue(value: unknown, id: string, purpose: string): Promise<string> {
  const ctx = { app: 'iama-directory', purpose, id };
  const dk = await kms.send(new GenerateDataKeyCommand({ KeyId: KEY_ID(), KeySpec: 'AES_256', EncryptionContext: ctx }));
  const key = Buffer.from(dk.Plaintext!);
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(`${purpose}:${id}`));
  const ct = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()]);
  key.fill(0);
  return JSON.stringify({ v: 1, k: Buffer.from(dk.CiphertextBlob!).toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), ct: ct.toString('base64') });
}

/** Empreinte stable et non réversible d'un identifiant (clé HMAC KMS) : relie un post ou une réaction à son auteur sans révéler qui il est. */
const macCache = new Map<string, string>();
export async function mac(value: string): Promise<string> {
  const hit = macCache.get(value);
  if (hit) return hit;
  const k = process.env.KMS_MAC_KEY_ID;
  if (!k) throw new Error('KMS_MAC_KEY_ID manquant');
  const r = await kms.send(new GenerateMacCommand({ KeyId: k, MacAlgorithm: 'HMAC_SHA_256', Message: Buffer.from(`iama-voice:${value}`) }));
  const out = Buffer.from(r.Mac!).toString('base64url');
  macCache.set(value, out);
  return out;
}
