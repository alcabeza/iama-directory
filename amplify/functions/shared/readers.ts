import { randomInt, randomUUID } from 'node:crypto';
import { DeleteCommand, PutCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';
import {
  AdminAddUserToGroupCommand, AdminCreateUserCommand, AdminDeleteUserCommand, AdminGetUserCommand, AdminListGroupsForUserCommand,
  AdminRemoveUserFromGroupCommand, CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { checkCertified, type CertCheck } from './credly';
import { ddb, type Who } from './listing';

// Référentiel des lecteurs certifiés AWS (livres d'IAMA).
// Séparé de l'annuaire : table « Reader » à part, groupe Cognito « readers », aucune fiche publique.
// Un lecteur est inscrit si son profil (ou badge) Credly montre au moins une certification AWS active.
// Le consentement aux nouvelles d'IAMA est facultatif, non coché par défaut, horodaté, modifiable à tout moment.

const cognito = new CognitoIdentityProviderClient({});
const ses = new SESv2Client({});
const TABLE = process.env.TABLE_READER!;
const POOL = process.env.USER_POOL_ID!;
export const READERS_GROUP = 'readers';
const DIRECTORY_ONLY = 'directory-only';
const SITE = 'https://directory.iama.fr';
const FROM = 'IAMA <no-reply@iama.fr>';

type RLang = 'fr' | 'en' | 'pt' | 'es' | 'it';
export type Reader = Record<string, any> & { id: string; owner: string; username: string; email: string; status: string };

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const parse = (raw: unknown) => (typeof raw === 'string' ? JSON.parse(raw) : raw ?? {}) as Record<string, unknown>;
const langOf = (v: unknown): RLang => (['en', 'pt', 'es', 'it'].includes(String(v)) ? v : 'fr') as RLang;
const now = () => new Date().toISOString();

async function scanReaders(): Promise<Reader[]> {
  const out: Reader[] = [];
  let ExclusiveStartKey: Record<string, any> | undefined;
  do {
    const r = await ddb.send(new ScanCommand({ TableName: TABLE, ExclusiveStartKey }));
    out.push(...((r.Items as Reader[]) ?? []));
    ExclusiveStartKey = r.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return out;
}
async function put(r: Reader) {
  r.createdAt ??= now();
  r.updatedAt = now();
  r.__typename = 'Reader';
  await ddb.send(new PutCommand({ TableName: TABLE, Item: r }));
}
const byOwner = async (sub: string) => (await scanReaders()).find((r) => r.owner === sub) ?? null;
export const readerByOwner = byOwner;
export const saveReader = (r: Reader) => put(r);
const keyTaken = async (key: string | undefined, except?: string) =>
  !!key && (await scanReaders()).some((r) => r.credlyKey === key && r.id !== except);

async function setReader(username: string, on: boolean) {
  const Cmd = on ? AdminAddUserToGroupCommand : AdminRemoveUserFromGroupCommand;
  await cognito.send(new Cmd({ UserPoolId: POOL, Username: username, GroupName: READERS_GROUP })).catch((e) => {
    if (!on && e?.name === 'UserNotFoundException') return;
    throw e;
  });
}

function applyCheck(r: Reader, c: CertCheck) {
  r.status = c.status;
  r.statusNote = c.note;
  r.checkedAt = now();
  if (c.key) r.credlyKey = c.key;
  if (c.holder) r.holder = c.holder;
  if (c.certifications) r.certifications = c.certifications;
  r.certExpires = c.expires ?? null;
  if (c.status === 'verified' && !r.verifiedAt) r.verifiedAt = now();
}

/** Vue renvoyée au lecteur (et à l'administration, avec l'e-mail). */
const view = (r: Reader) => ({
  id: r.id, displayName: r.displayName, credlyUrl: r.credlyUrl, status: r.status, statusNote: r.statusNote, certifications: r.certifications ?? [],
  certExpires: r.certExpires ?? null, verifiedAt: r.verifiedAt ?? null, checkedAt: r.checkedAt ?? null, newsConsent: !!r.newsConsent,
  newsConsentAt: r.newsConsentAt ?? null, source: r.source ?? 'self', uiLang: r.uiLang ?? 'fr', createdAt: r.createdAt,
  invitedBy: r.invitedBy ?? null, allowedItems: r.allowedItems ?? null,
});

export function tempPassword() {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%&*?'];
  const all = sets.join('');
  const chars = sets.map((c) => c[randomInt(c.length)]);
  while (chars.length < 14) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = randomInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}

const WELCOME: Record<RLang, (email: string, temp: string, review: boolean) => { subject: string; body: string }> = {
  fr: (e, t, review) => ({
    subject: 'IAMA : votre accès lecteur',
    body: `Bonjour,\n\n${review ? 'Votre inscription est reçue. Le nom de votre profil Credly sera vérifié à la main, sous quelques jours.' : 'Votre certification AWS a été vérifiée et votre accès lecteur est créé.'}\n\nIdentifiant : ${e}\nMot de passe temporaire : ${t}\n\nConnectez-vous sur ${SITE}/#/readers : vous choisirez votre mot de passe définitif et activerez la double authentification.\n\nLes livres d'IAMA seront téléchargeables à partir de janvier 2027, dans votre espace lecteur.\n\nIAMA`,
  }),
  en: (e, t, review) => ({
    subject: 'IAMA: your reader access',
    body: `Hello,\n\n${review ? 'Your registration is received. The name on your Credly profile will be checked by hand within a few days.' : 'Your AWS certification was verified and your reader access is created.'}\n\nUsername: ${e}\nTemporary password: ${t}\n\nSign in at ${SITE}/#/readers: you will choose your own password and set up two-factor authentication.\n\nIAMA books will be available for download from January 2027, in your reader area.\n\nIAMA`,
  }),
  pt: (e, t, review) => ({
    subject: 'IAMA: o seu acesso de leitor',
    body: `Olá,\n\n${review ? 'Recebemos a sua inscrição. O nome do seu perfil Credly será verificado manualmente em alguns dias.' : 'A sua certificação AWS foi verificada e o seu acesso de leitor foi criado.'}\n\nUsuário: ${e}\nSenha temporária: ${t}\n\nEntre em ${SITE}/#/readers: você vai escolher a sua senha definitiva e ativar a autenticação em dois fatores.\n\nOs livros da IAMA poderão ser baixados a partir de janeiro de 2027, no seu espaço de leitor.\n\nIAMA`,
  }),
  es: (e, t, review) => ({
    subject: 'IAMA: tu acceso de lector',
    body: `Hola:\n\n${review ? 'Recibimos tu inscripción. El nombre de tu perfil de Credly se verificará a mano en unos días.' : 'Tu certificación AWS fue verificada y tu acceso de lector está creado.'}\n\nUsuario: ${e}\nContraseña temporal: ${t}\n\nInicia sesión en ${SITE}/#/readers: elegirás tu contraseña definitiva y activarás la autenticación de dos factores.\n\nLos libros de IAMA podrán descargarse a partir de enero de 2027, en tu espacio de lector.\n\nIAMA`,
  }),
  it: (e, t, review) => ({
    subject: 'IAMA: il tuo accesso lettore',
    body: `Ciao,\n\n${review ? 'Abbiamo ricevuto la tua iscrizione. Il nome del tuo profilo Credly sarà verificato a mano entro pochi giorni.' : 'La tua certificazione AWS è stata verificata e il tuo accesso lettore è stato creato.'}\n\nNome utente: ${e}\nPassword temporanea: ${t}\n\nAccedi su ${SITE}/#/readers: sceglierai la tua password definitiva e attiverai l'autenticazione a due fattori.\n\nI libri di IAMA saranno scaricabili da gennaio 2027, nel tuo spazio lettore.\n\nIAMA`,
  }),
};

const LOST: Record<RLang, { subject: string; body: string }> = {
  fr: { subject: 'IAMA : votre accès lecteur est suspendu', body: `Bonjour,\n\nLa vérification mensuelle ne trouve plus de certification AWS active sur votre profil Credly. Votre accès aux livres est suspendu. Dès qu'une certification est de nouveau active, cliquez sur « Revérifier » dans votre espace lecteur :\n${SITE}/#/readers\n\nIAMA` },
  en: { subject: 'IAMA: your reader access is suspended', body: `Hello,\n\nThe monthly check no longer finds an active AWS certification on your Credly profile. Your access to the books is suspended. As soon as a certification is active again, click “Check again” in your reader area:\n${SITE}/#/readers\n\nIAMA` },
  pt: { subject: 'IAMA: o seu acesso de leitor está suspenso', body: `Olá,\n\nA verificação mensal não encontra mais nenhuma certificação AWS ativa no seu perfil Credly. O seu acesso aos livros está suspenso. Assim que uma certificação estiver ativa de novo, clique em “Verificar de novo” no seu espaço de leitor:\n${SITE}/#/readers\n\nIAMA` },
  es: { subject: 'IAMA: tu acceso de lector está suspendido', body: `Hola:\n\nLa verificación mensual ya no encuentra ninguna certificación AWS activa en tu perfil de Credly. Tu acceso a los libros está suspendido. En cuanto una certificación vuelva a estar activa, haz clic en «Verificar de nuevo» en tu espacio de lector:\n${SITE}/#/readers\n\nIAMA` },
  it: { subject: 'IAMA: il tuo accesso lettore è sospeso', body: `Ciao,\n\nla verifica mensile non trova più nessuna certificazione AWS attiva sul tuo profilo Credly. Il tuo accesso ai libri è sospeso. Appena una certificazione sarà di nuovo attiva, clicca su «Verifica di nuovo» nel tuo spazio lettore:\n${SITE}/#/readers\n\nIAMA` },
};

async function send(to: string, m: { subject: string; body: string }) {
  await ses.send(new SendEmailCommand({
    FromEmailAddress: FROM,
    Destination: { ToAddresses: [to] },
    Content: { Simple: { Subject: { Data: m.subject, Charset: 'UTF-8' }, Body: { Text: { Data: m.body, Charset: 'UTF-8' } } } },
  })).catch((e) => console.error('reader mail', e?.name));
}

// ---- Inscription sans compte iama.fr ----
export async function readerRegister(raw: unknown) {
  const input = parse(raw);
  if (str(input.company)) return { ok: true, created: false }; // champ piège rempli par les robots
  if (input.terms !== true) return { ok: false, reason: 'consent' };
  const email = str(input.email, 254).toLowerCase();
  const displayName = str(input.displayName, 80);
  const credlyUrl = str(input.credlyUrl, 300);
  const lang = langOf(input.lang);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !displayName || !credlyUrl) return { ok: false, reason: 'missing' };

  // Adresse déjà connue du pool (AAI, formateur, lecteur) : on se connecte, puis on rejoint le référentiel
  const exists = await cognito.send(new AdminGetUserCommand({ UserPoolId: POOL, Username: email })).then(() => true, () => false);
  if (exists) return { ok: true, created: false, existing: true };

  const c = await checkCertified(credlyUrl, displayName, email);
  if (c.status === 'failed' || c.status === 'expired') return { ok: false, reason: c.note };
  if (await keyTaken(c.key)) return { ok: false, reason: 'taken' };

  const temp = tempPassword();
  const u = await cognito.send(new AdminCreateUserCommand({
    UserPoolId: POOL, Username: email, TemporaryPassword: temp, MessageAction: 'SUPPRESS',
    UserAttributes: [{ Name: 'email', Value: email }, { Name: 'email_verified', Value: 'true' }],
  }));
  const username = u.User?.Username ?? email;
  await cognito.send(new AdminAddUserToGroupCommand({ UserPoolId: POOL, Username: username, GroupName: DIRECTORY_ONLY }));
  const r: Reader = {
    id: randomUUID(), owner: u.User?.Attributes?.find((x) => x.Name === 'sub')?.Value ?? '', username, email, displayName, credlyUrl,
    status: 'review', source: 'self', createdAccount: true, uiLang: lang, termsAt: now(),
    newsConsent: input.news === true, newsConsentAt: input.news === true ? now() : null,
  };
  applyCheck(r, c);
  await put(r);
  if (r.status === 'verified') await setReader(username, true);
  await send(email, WELCOME[lang](email, temp, r.status !== 'verified'));
  return { ok: true, created: true, status: r.status };
}

// ---- Compte iama.fr existant (AAI, formateur…) qui rejoint le référentiel ----
export async function readerJoin(who: Who, raw: unknown) {
  if (!who.sub || !who.username) throw new Error('Unauthorized');
  const input = parse(raw);
  if (input.terms !== true) return { ok: false, reason: 'consent' };
  const existing = await byOwner(who.sub);
  if (existing) return { ok: true, reader: view(existing) };
  const displayName = str(input.displayName, 80);
  const credlyUrl = str(input.credlyUrl, 300);
  if (!displayName || !credlyUrl) return { ok: false, reason: 'missing' };
  const email = String(who.claims?.email ?? '').toLowerCase();
  const c = await checkCertified(credlyUrl, displayName, email);
  if (c.status === 'failed' || c.status === 'expired') return { ok: false, reason: c.note };
  if (await keyTaken(c.key)) return { ok: false, reason: 'taken' };
  const r: Reader = {
    id: randomUUID(), owner: who.sub, username: who.username, email, displayName, credlyUrl, status: 'review', source: 'self',
    createdAccount: false, uiLang: langOf(input.lang), termsAt: now(),
    newsConsent: input.news === true, newsConsentAt: input.news === true ? now() : null,
  };
  applyCheck(r, c);
  await put(r);
  if (r.status === 'verified') await setReader(who.username, true);
  return { ok: true, reader: view(r) };
}

export async function getMyReader(who: Who) {
  if (!who.sub) throw new Error('Unauthorized');
  const r = await byOwner(who.sub);
  return r ? view(r) : null;
}

/** Préférences du lecteur : consentement aux nouvelles, langue des e-mails ; nouvelle adresse Credly → nouvelle vérification. */
export async function saveMyReader(who: Who, raw: unknown) {
  if (!who.sub || !who.username) throw new Error('Unauthorized');
  const r = await byOwner(who.sub);
  if (!r) throw new Error('none');
  const input = parse(raw);
  if (typeof input.news === 'boolean' && input.news !== !!r.newsConsent) { r.newsConsent = input.news; r.newsConsentAt = now(); }
  if (input.lang) r.uiLang = langOf(input.lang);
  const credlyUrl = str(input.credlyUrl, 300);
  if (r.source === 'instructor' && !credlyUrl) { await put(r); return { ok: true, reader: view(r) }; }
  if (input.recheck === true || (credlyUrl && credlyUrl !== r.credlyUrl)) {
    const c = await checkCertified(credlyUrl || r.credlyUrl, r.displayName, r.email);
    if (await keyTaken(c.key, r.id)) return { ok: false, reason: 'taken', reader: view(r) };
    // Un lecteur validé à la main le reste tant qu'une certification est active
    if (c.status === 'review' && r.status === 'verified' && c.note === 'nameMismatch') c.status = 'verified';
    if (credlyUrl) r.credlyUrl = credlyUrl;
    applyCheck(r, c);
    await setReader(r.username, r.status === 'verified');
  }
  await put(r);
  return { ok: true, reader: view(r) };
}

/** Désinscription : la fiche lecteur est effacée ; le compte aussi s'il a été créé pour le référentiel et ne sert à rien d'autre. */
export async function deleteMyReader(who: Who) {
  if (!who.sub || !who.username) throw new Error('Unauthorized');
  const r = await byOwner(who.sub);
  if (!r) return { ok: true };
  await removeReader(r);
  return { ok: true };
}

async function removeReader(r: Reader) {
  await ddb.send(new DeleteCommand({ TableName: TABLE, Key: { id: r.id } }));
  await setReader(r.username, false);
  await cognito.send(new AdminRemoveUserFromGroupCommand({ UserPoolId: POOL, Username: r.username, GroupName: 'trainees' })).catch(() => undefined);
  if (!r.createdAccount) return;
  const g = await cognito.send(new AdminListGroupsForUserCommand({ UserPoolId: POOL, Username: r.username })).catch(() => null);
  const others = (g?.Groups ?? []).map((x) => x.GroupName).filter((n) => n && n !== DIRECTORY_ONLY && n !== READERS_GROUP && n !== 'trainees');
  if (!others.length) await cognito.send(new AdminDeleteUserCommand({ UserPoolId: POOL, Username: r.username })).catch(() => undefined);
}

// ---- Administration ----
export async function adminReaders() {
  return (await scanReaders()).map((r) => ({ ...view(r), email: r.email, holder: r.holder, statusNote: r.statusNote }));
}

export async function adminReaderAction(id: string, action: string) {
  const r = (await scanReaders()).find((x) => x.id === id);
  if (!r) throw new Error('none');
  switch (action) {
    case 'approve': r.status = 'verified'; r.statusNote = 'admin'; r.verifiedAt ??= now(); break;
    case 'recheck': if (r.credlyUrl) applyCheck(r, await checkCertified(r.credlyUrl, r.displayName, r.email)); break;
    case 'delete': await removeReader(r); return { ok: true, deleted: true };
    default: throw new Error('action');
  }
  await put(r);
  if (r.source !== 'instructor') await setReader(r.username, r.status === 'verified');
  return { ok: true };
}

// ---- Revérification mensuelle ----
export async function recheckReaders() {
  const out = { checked: 0, lost: 0 };
  for (const r of await scanReaders()) {
    if (!r.credlyUrl) continue; // stagiaire invité par un instructeur : pas de certification à revérifier
    const was = r.status;
    const c = await checkCertified(r.credlyUrl, r.displayName, r.email);
    if (c.note === 'unreadable' && was === 'verified') { r.checkedAt = now(); await put(r); continue; }
    if (c.status === 'review' && was === 'verified') c.status = 'verified'; // validé à la main : le reste tant qu'une certification est active
    applyCheck(r, c);
    out.checked++;
    await put(r);
    if (was === 'verified' && r.status !== 'verified') {
      out.lost++;
      await setReader(r.username, false);
      await send(r.email, LOST[langOf(r.uiLang)]);
    }
  }
  return out;
}
