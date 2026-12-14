import { randomBytes, randomUUID } from 'node:crypto';
import { GetCommand, PutCommand, ScanCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import {
  AdminAddUserToGroupCommand, AdminCreateUserCommand, AdminGetUserCommand, CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { ddb, type Who } from './listing';
import { readerByOwner, saveReader, tempPassword, type Reader } from './readers';

// Espace instructeur : un AAI vérifié offre les livres d'IAMA aux stagiaires d'une session.
// Il choisit les livres, puis reçoit des liens personnels à usage unique (30 par session, 150 par mois, valables 30 jours).
// Le stagiaire qui utilise un lien entre dans le référentiel des lecteurs avec la mention « invité par un instructeur »,
// dans le groupe « trainees », avec accès aux seuls livres de sa session.

const cognito = new CognitoIdentityProviderClient({});
const ses = new SESv2Client({});
const SESSIONS = process.env.TABLE_INVITE_SESSION ?? '';
const INVITES = process.env.TABLE_INVITE ?? '';
const LISTING = process.env.TABLE_LISTING ?? '';
const POOL = process.env.USER_POOL_ID!;
export const TRAINEES_GROUP = 'trainees';
const DIRECTORY_ONLY = 'directory-only';
const SITE = 'https://directory.iama.fr';
const FROM = 'IAMA <no-reply@iama.fr>';
export const BOOKS = ['vol1', 'vol2', 'annex'] as const;
export const PER_SESSION = 30;
export const PER_MONTH = 150;
const VALID_DAYS = 30;

type RLang = 'fr' | 'en' | 'pt' | 'es' | 'it';
const langOf = (v: unknown): RLang => (['en', 'pt', 'es', 'it'].includes(String(v)) ? v : 'fr') as RLang;
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const parse = (raw: unknown) => (typeof raw === 'string' ? JSON.parse(raw) : raw ?? {}) as Record<string, unknown>;
const now = () => new Date().toISOString();
const token = () => randomBytes(15).toString('base64url'); // 20 caractères, impossible à deviner

async function scan(table: string, filter?: { expr: string; names: Record<string, string>; values: Record<string, unknown> }) {
  const out: Record<string, any>[] = [];
  let ExclusiveStartKey: Record<string, any> | undefined;
  do {
    const r = await ddb.send(new ScanCommand({
      TableName: table, ExclusiveStartKey,
      ...(filter ? { FilterExpression: filter.expr, ExpressionAttributeNames: filter.names, ExpressionAttributeValues: filter.values } : {}),
    }));
    out.push(...(r.Items ?? []));
    ExclusiveStartKey = r.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return out;
}
const byOwner = (table: string, sub: string) => scan(table, { expr: '#o = :o', names: { '#o': 'owner' }, values: { ':o': sub } });

/** Instructeur : AAI vérifié (groupe « aai ») avec une fiche vérifiée, ou administrateur. */
async function instructor(who: Who) {
  const g = who.groups ?? [];
  if (!who.sub || !(g.includes('aai') || g.includes('directory-admin'))) throw new Error('Unauthorized');
  const listing = (await byOwner(LISTING, who.sub))[0];
  if (!g.includes('directory-admin') && listing?.status !== 'verified') throw new Error('Unauthorized');
  return { sub: who.sub, name: String(listing?.displayName ?? who.claims?.email ?? 'IAMA') };
}

const monthStart = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString(); };

/** Sessions de l'instructeur, avec leurs liens et le quota du mois. */
export async function mySessions(who: Who) {
  const me = await instructor(who);
  const sessions = (await byOwner(SESSIONS, me.sub)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const invites = await byOwner(INVITES, me.sub);
  const used = invites.filter((i) => String(i.createdAt) >= monthStart()).length;
  return {
    month: { used, limit: PER_MONTH }, perSession: PER_SESSION,
    sessions: sessions.map((s) => ({
      id: s.id, label: s.label, items: s.items, lang: s.lang, createdAt: s.createdAt, expiresAt: s.expiresAt, revoked: !!s.revoked,
      links: invites.filter((i) => i.sessionId === s.id).sort((a, b) => a.n - b.n)
        .map((i) => ({ n: i.n, url: `${SITE}/#/invite/${i.id}`, used: !!i.usedAt, usedAt: i.usedAt ?? null })),
    })),
  };
}

/** Nouvelle session : livres choisis et nombre de liens (1 à 30), dans la limite de 150 liens par mois. */
export async function createSession(who: Who, raw: unknown) {
  const me = await instructor(who);
  const input = parse(raw);
  const label = str(input.label, 120);
  const items = Array.isArray(input.items) ? [...new Set(input.items.filter((x): x is string => (BOOKS as readonly string[]).includes(String(x))))] : [];
  const count = Math.floor(Number(input.count));
  if (!label || !items.length || !(count >= 1 && count <= PER_SESSION)) return { ok: false, reason: 'missing' };
  const used = (await byOwner(INVITES, me.sub)).filter((i) => String(i.createdAt) >= monthStart()).length;
  if (used + count > PER_MONTH) return { ok: false, reason: 'quota', left: Math.max(0, PER_MONTH - used) };
  const id = randomUUID();
  const created = now();
  const expiresAt = new Date(Date.now() + VALID_DAYS * 864e5).toISOString();
  await ddb.send(new PutCommand({ TableName: SESSIONS, Item: { id, owner: me.sub, instructorName: me.name, label, items, lang: langOf(input.lang), createdAt: created, expiresAt, __typename: 'InviteSession' } }));
  for (let n = 1; n <= count; n++) {
    await ddb.send(new PutCommand({ TableName: INVITES, Item: { id: token(), sessionId: id, owner: me.sub, n, createdAt: created, expiresAt, __typename: 'Invite' }, ConditionExpression: 'attribute_not_exists(id)' }));
  }
  return { ok: true, id };
}

/** Révocation d'une session : les liens non utilisés cessent de fonctionner (les stagiaires inscrits gardent leurs livres). */
export async function revokeSession(who: Who, id: string) {
  const me = await instructor(who);
  const s = (await ddb.send(new GetCommand({ TableName: SESSIONS, Key: { id } }))).Item;
  if (!s || (s.owner !== me.sub && !(who.groups ?? []).includes('directory-admin'))) throw new Error('none');
  await ddb.send(new UpdateCommand({ TableName: SESSIONS, Key: { id }, UpdateExpression: 'SET revoked = :t', ExpressionAttributeValues: { ':t': now() } }));
  return { ok: true };
}

/** Lien valide : jeton connu, non utilisé, non expiré, session non révoquée. */
async function openInvite(tok: string) {
  const inv = (await ddb.send(new GetCommand({ TableName: INVITES, Key: { id: str(tok, 40) } }))).Item;
  if (!inv) return { error: 'invalid' as const };
  const s = (await ddb.send(new GetCommand({ TableName: SESSIONS, Key: { id: inv.sessionId } }))).Item;
  if (!s || s.revoked) return { error: 'revoked' as const };
  if (inv.usedAt) return { error: 'used' as const };
  if (Date.parse(inv.expiresAt) < Date.now()) return { error: 'expired' as const };
  return { inv, s };
}

/** Page d'invitation (publique) : ce que l'instructeur offre, sans rien révéler d'autre. */
export async function inviteInfo(tok: string) {
  const r = await openInvite(tok);
  if ('error' in r) return { ok: false, reason: r.error };
  return { ok: true, instructor: r.s.instructorName, label: r.s.label, items: r.s.items, lang: r.s.lang, expiresAt: r.inv.expiresAt };
}

async function consume(inv: Record<string, any>, readerId: string) {
  // Usage unique, même si deux personnes ouvrent le lien en même temps
  await ddb.send(new UpdateCommand({
    TableName: INVITES, Key: { id: inv.id }, ConditionExpression: 'attribute_not_exists(usedAt)',
    UpdateExpression: 'SET usedAt = :t, usedBy = :r', ExpressionAttributeValues: { ':t': now(), ':r': readerId },
  }));
}

const WELCOME: Record<RLang, (instr: string, email: string, temp: string) => { subject: string; body: string }> = {
  fr: (i, e, t) => ({ subject: 'IAMA : les livres offerts par votre instructeur', body: `Bonjour,\n\n${i} vous offre des livres d'IAMA. Votre accès lecteur est créé.\n\nIdentifiant : ${e}\nMot de passe temporaire : ${t}\n\nConnectez-vous sur ${SITE}/#/readers : vous choisirez votre mot de passe définitif et activerez la double authentification. Vos livres seront dans la bibliothèque, à votre nom, dès leur parution.\n\nIAMA` }),
  en: (i, e, t) => ({ subject: 'IAMA: books offered by your instructor', body: `Hello,\n\n${i} is offering you IAMA books. Your reader access is created.\n\nUsername: ${e}\nTemporary password: ${t}\n\nSign in at ${SITE}/#/readers: you will choose your own password and set up two-factor authentication. Your books will be in the library, in your name, as soon as they are released.\n\nIAMA` }),
  pt: (i, e, t) => ({ subject: 'IAMA: livros oferecidos pelo seu instrutor', body: `Olá,\n\n${i} está oferecendo a você livros da IAMA. O seu acesso de leitor foi criado.\n\nUsuário: ${e}\nSenha temporária: ${t}\n\nEntre em ${SITE}/#/readers: você vai escolher a sua senha definitiva e ativar a autenticação em dois fatores. Os seus livros estarão na biblioteca, em seu nome, assim que forem lançados.\n\nIAMA` }),
  es: (i, e, t) => ({ subject: 'IAMA: libros ofrecidos por tu instructor', body: `Hola:\n\n${i} te ofrece libros de IAMA. Tu acceso de lector está creado.\n\nUsuario: ${e}\nContraseña temporal: ${t}\n\nInicia sesión en ${SITE}/#/readers: elegirás tu contraseña definitiva y activarás la autenticación de dos factores. Tus libros estarán en la biblioteca, a tu nombre, en cuanto se publiquen.\n\nIAMA` }),
  it: (i, e, t) => ({ subject: 'IAMA: libri offerti dal tuo istruttore', body: `Ciao,\n\n${i} ti offre dei libri di IAMA. Il tuo accesso lettore è stato creato.\n\nNome utente: ${e}\nPassword temporanea: ${t}\n\nAccedi su ${SITE}/#/readers: sceglierai la tua password definitiva e attiverai l'autenticazione a due fattori. I tuoi libri saranno nella biblioteca, a tuo nome, appena pubblicati.\n\nIAMA` }),
};

/** Stagiaire sans compte : création du compte et de la fiche lecteur « invité par un instructeur ». */
export async function redeemInvite(raw: unknown) {
  const input = parse(raw);
  if (str(input.company)) return { ok: true }; // champ piège
  if (input.terms !== true) return { ok: false, reason: 'consent' };
  const email = str(input.email, 254).toLowerCase();
  const displayName = str(input.displayName, 80);
  const lang = langOf(input.lang);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !displayName) return { ok: false, reason: 'missing' };
  const r = await openInvite(str(input.token, 40));
  if ('error' in r) return { ok: false, reason: r.error };
  const exists = await cognito.send(new AdminGetUserCommand({ UserPoolId: POOL, Username: email })).then(() => true, () => false);
  if (exists) return { ok: true, existing: true };

  const temp = tempPassword();
  const u = await cognito.send(new AdminCreateUserCommand({
    UserPoolId: POOL, Username: email, TemporaryPassword: temp, MessageAction: 'SUPPRESS',
    UserAttributes: [{ Name: 'email', Value: email }, { Name: 'email_verified', Value: 'true' }],
  }));
  const username = u.User?.Username ?? email;
  const reader: Reader = {
    id: randomUUID(), owner: u.User?.Attributes?.find((x) => x.Name === 'sub')?.Value ?? '', username, email, displayName, credlyUrl: '',
    status: 'verified', statusNote: 'invited', verifiedAt: now(), checkedAt: now(), source: 'instructor', invitedBy: r.s.instructorName,
    invitedById: r.s.owner, sessionId: r.s.id, allowedItems: r.s.items, createdAccount: true, uiLang: lang, termsAt: now(),
    newsConsent: input.news === true, newsConsentAt: input.news === true ? now() : null,
  };
  await consume(r.inv, reader.id);
  await saveReader(reader);
  for (const g of [DIRECTORY_ONLY, TRAINEES_GROUP]) await cognito.send(new AdminAddUserToGroupCommand({ UserPoolId: POOL, Username: username, GroupName: g }));
  await ses.send(new SendEmailCommand({
    FromEmailAddress: FROM, Destination: { ToAddresses: [email] },
    Content: { Simple: { Subject: { Data: WELCOME[lang](r.s.instructorName, email, temp).subject, Charset: 'UTF-8' }, Body: { Text: { Data: WELCOME[lang](r.s.instructorName, email, temp).body, Charset: 'UTF-8' } } } },
  })).catch((e) => console.error('invite mail', e?.name));
  return { ok: true, created: true };
}

/** Stagiaire déjà connecté (compte iama.fr existant) : les livres de la session s'ajoutent à son accès. */
export async function redeemInviteJoin(who: Who, raw: unknown) {
  if (!who.sub || !who.username) throw new Error('Unauthorized');
  const input = parse(raw);
  if (input.terms !== true) return { ok: false, reason: 'consent' };
  const r = await openInvite(str(input.token, 40));
  if ('error' in r) return { ok: false, reason: r.error };
  let reader = await readerByOwner(who.sub);
  if (reader) {
    reader.allowedItems = [...new Set([...(reader.allowedItems ?? []), ...r.s.items])];
    reader.invitedBy ??= r.s.instructorName;
  } else {
    reader = {
      id: randomUUID(), owner: who.sub, username: who.username, email: String(who.claims?.email ?? '').toLowerCase(),
      displayName: str(input.displayName, 80) || String(who.claims?.email ?? ''), credlyUrl: '', status: 'verified', statusNote: 'invited',
      verifiedAt: now(), checkedAt: now(), source: 'instructor', invitedBy: r.s.instructorName, invitedById: r.s.owner, sessionId: r.s.id,
      allowedItems: r.s.items, createdAccount: false, uiLang: langOf(input.lang), termsAt: now(),
      newsConsent: input.news === true, newsConsentAt: input.news === true ? now() : null,
    };
  }
  await consume(r.inv, reader.id);
  await saveReader(reader);
  if (reader.source === 'instructor') await cognito.send(new AdminAddUserToGroupCommand({ UserPoolId: POOL, Username: who.username, GroupName: TRAINEES_GROUP }));
  return { ok: true };
}
