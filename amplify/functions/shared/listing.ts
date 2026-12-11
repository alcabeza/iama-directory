import { randomInt, randomUUID } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, ScanCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import {
  AdminAddUserToGroupCommand, AdminCreateUserCommand, AdminGetUserCommand, AdminRemoveUserFromGroupCommand,
  CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { FOUNDER_LIMIT, OPEN_TO, PUBLIC_CARD_ITEMS, affiliationsOf, isAmazonEmail, type ReaderLevel, AVAILABILITIES, CERTIFICATIONS, cleanDelivery, cleanPeriods, slugify, upcoming, COUNTRIES, DEFAULT_VIS, cleanPartners, MAX_COURSES, cleanCourse, DOMAINS, LANGUAGES, VIS_FIELDS, type Vis, type VisField } from '../../../src/catalog';
import { checkBadge, type BadgeCheck } from './credly';
import { SENSITIVE, openContacts, sealContacts } from './seal';

export const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
const cognito = new CognitoIdentityProviderClient({});
const ses = new SESv2Client({});
const TABLE = process.env.TABLE_LISTING!;
const POOL = process.env.USER_POOL_ID!;
export const AAI_GROUP = 'aai';
// Comptes créés par l'annuaire : refusés à la connexion sur les autres outils iama.fr
const DIRECTORY_ONLY = 'directory-only';
const SITE = 'https://directory.iama.fr';
const FROM = 'IAMA Directory <no-reply@iama.fr>';

export type Listing = Record<string, any> & { id: string; owner?: string; status?: string; mode?: string; visibility?: any };
export type Who = { sub?: string; username?: string; groups?: string[] | null; claims?: Record<string, unknown> };

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const pick = (v: unknown, allowed: readonly string[], max = 40) =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && allowed.includes(x)))].slice(0, max) : [];
const url = (v: unknown, host?: RegExp) => {
  const s = str(v, 300);
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' || (host && !host.test(u.hostname))) return '';
    return u.toString();
  } catch { return ''; }
};
const parse = (raw: unknown) => (typeof raw === 'string' ? JSON.parse(raw) : raw ?? {}) as Record<string, unknown>;
const visOf = (l: Listing): Record<VisField, Vis> => {
  const v = typeof l.visibility === 'string' ? JSON.parse(l.visibility) : l.visibility ?? {};
  return { ...DEFAULT_VIS, ...(v.openToWork && !v.availability ? { availability: v.openToWork } : {}), ...v };
};

export async function scanAll(): Promise<Listing[]> {
  const out: Listing[] = [];
  let ExclusiveStartKey: Record<string, any> | undefined;
  do {
    const r = await ddb.send(new ScanCommand({ TableName: TABLE, ExclusiveStartKey }));
    out.push(...((r.Items as Listing[]) ?? []));
    ExclusiveStartKey = r.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return out;
}
/** Membres fondateurs : numérote les AAI vérifiés pas encore numérotés, dans l'ordre d'inscription, jusqu'à FOUNDER_LIMIT.
 *  Le numéro est écrit seul (sans toucher aux dates de la fiche) et n'est jamais retiré. */
export async function assignFounders(all: Listing[]) {
  let max = Math.max(0, ...all.map((l) => Number(l.founderNo) || 0));
  if (max >= FOUNDER_LIMIT) return;
  const todo = all.filter((l) => l.status === 'verified' && !l.founderNo && l.displayName)
    .sort((a, b) => String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')));
  for (const l of todo) {
    if (max >= FOUNDER_LIMIT) break;
    const n = max + 1;
    try {
      await ddb.send(new UpdateCommand({ TableName: TABLE, Key: { id: l.id }, UpdateExpression: 'SET founderNo = :n', ConditionExpression: 'attribute_not_exists(founderNo)', ExpressionAttributeValues: { ':n': n } }));
      l.founderNo = n; max = n;
    } catch { /* déjà numéroté entre-temps */ }
  }
}
export async function founderStats() {
  const all = await scanAll();
  await assignFounders(all);
  return { count: all.filter((l) => l.founderNo).length, limit: FOUNDER_LIMIT };
}

const byOwner = async (sub: string) => (await scanAll()).find((l) => l.owner === sub) ?? null;
const getById = async (id: string) => ((await ddb.send(new GetCommand({ TableName: TABLE, Key: { id } }))).Item as Listing) ?? null;
export const putListing = (l: Listing) => put(l);
async function put(l: Listing) {
  const now = new Date().toISOString();
  l.createdAt ??= now;
  l.updatedAt = now;
  l.__typename = 'Listing';
  // Coordonnées : jamais écrites en clair
  await sealContacts(l);
  await ddb.send(new PutCommand({ TableName: TABLE, Item: l }));
}

// ---- Groupe « aai » du pool partagé ----
export async function setAai(username: string, on: boolean) {
  const Cmd = on ? AdminAddUserToGroupCommand : AdminRemoveUserFromGroupCommand;
  await cognito.send(new Cmd({ UserPoolId: POOL, Username: username, GroupName: AAI_GROUP })).catch((e) => {
    if (!on && e?.name === 'UserNotFoundException') return;
    throw e;
  });
}

// ---- Vues filtrées ----
/** Niveau de lecture de l'utilisateur connecté : Amazon (adresse @amazon.com vérifiée, ou administrateur), pairs (groupe aai), sinon refus. */
export function readerLevel(who: Who): Exclude<ReaderLevel, 'public'> {
  const g = who.groups ?? [];
  const email = String(who.claims?.email ?? '');
  const verified = who.claims?.email_verified === true || who.claims?.email_verified === 'true';
  if (g.includes('directory-admin') || (verified && isAmazonEmail(email))) return 'amazon';
  if (g.includes(AAI_GROUP)) return 'peers';
  throw new Error('Unauthorized');
}

/** Lecteur de confiance pour les coordonnées : AAI du groupe « aai », dont la propre fiche est vérifiée sur Credly,
 *  et qui n'est pas connecté avec une adresse Amazon. Les autres lecteurs (public, Amazon, administrateur seul) ne les reçoivent jamais. */
export function trustedReader(who: Who, all: Listing[]) {
  if (!(who.groups ?? []).includes(AAI_GROUP)) return false;
  if (isAmazonEmail(String(who.claims?.email ?? ''))) return false;
  const own = all.find((x) => x.owner === who.sub);
  return !!own && own.status === 'verified';
}
// Visibilité d'une coordonnée : uniquement « pairs » ou « masqué » (« public » devient « pairs », « Amazon » devient « masqué »)
const contactVis = (v: Vis): Vis => (v === 'public' || v === 'peers' ? 'peers' : 'hidden');

function card(l: Listing, level: ReaderLevel, contacts: Record<string, string> | null = null) {
  const vis = visOf(l);
  l = { ...l, availability: l.availability ?? (l.openToWork ? 'open' : 'contact') };
  const open = (f: VisField) => (level === 'public' ? vis[f] === 'public' : level === 'peers' ? vis[f] === 'public' || vis[f] === 'peers' : vis[f] !== 'hidden');
  const out: Record<string, unknown> = { id: l.id, displayName: l.displayName, country: l.country, verifiedAt: l.verifiedAt, mode: l.mode };
  for (const f of VIS_FIELDS) if (!(SENSITIVE as readonly string[]).includes(f) && open(f) && l[f] != null && l[f] !== '' && l[f] !== false) out[f] = l[f];
  // Coordonnées : seulement pour un lecteur de confiance, et si l'AAI les montre aux pairs
  if (contacts) for (const f of SENSITIVE) if (contactVis(vis[f]) === 'peers' && contacts[f]) out[f] = contacts[f];
  if (open('affiliation')) {
    const affs = affiliationsOf({ affiliations: l.affiliations, affiliation: l.affiliation });
    if (affs.length) { out.affiliations = affs; out.affiliation = affs[0]; }
    if (affs.includes('atp') && l.atpPartners?.length) out.atpPartners = l.atpPartners;
    if (affs.includes('awsAgency') && l.awsAgency) out.awsAgency = l.awsAgency;
  }
  out.slug = l.slug;
  if (publicCardReady(l)) out.hasPublicCard = true;
  out.editedAt = l.editedAt ?? l.updatedAt;
  out.tier = /champion/i.test(l.badgeName ?? '') ? 'champion' : null;
  if (l.founderNo) out.founderNo = l.founderNo;
  // Badges vérifiés sur Credly : visibles comme les certifications ; périodes : comme la disponibilité
  if (open('certifications') && l.specialties?.length) { out.specialties = l.specialties; out.knowledgeCount = l.knowledgeCount ?? 0; }
  if (open('availability')) { const u = upcoming(l.unavailable); if (u.length) out.unavailable = u; }
  // « Ne pas contacter » : aucune coordonnée n'est envoyée
  if (l.availability === 'closed') { for (const k of ['contactEmail', 'phone', 'signal', 'whatsapp', 'telegram', 'booking']) delete out[k]; }
  return out;
}
const shown = (l: Listing) => l.status === 'verified' && !l.hidden;
const publicCardOf = (l: Listing): { on: boolean; items: string[] } => {
  const p = typeof l.publicCard === 'string' ? JSON.parse(l.publicCard) : l.publicCard ?? {};
  return { on: !!p.on, items: Array.isArray(p.items) ? p.items.filter((x: string) => (PUBLIC_CARD_ITEMS as readonly string[]).includes(x)) : [] };
};
// La carte publique n'existe que pour une fiche vérifiée, publique et « Ouvert aux missions »
const publicCardReady = (l: Listing) => shown(l) && l.mode === 'public' && l.availability === 'open' && publicCardOf(l).on;

/** Contenu de la carte de visite publique : identité, et seulement les coordonnées que l'AAI a choisi d'y mettre. */
export async function publicCardBySlug(slug: string) {
  const l = (await scanAll()).find((x) => x.slug === slug);
  if (!l || !publicCardReady(l)) return null;
  const { items } = publicCardOf(l);
  const contacts = await openContacts(l);
  const out: Record<string, unknown> = { displayName: l.displayName, title: l.title ?? null, region: l.region ?? null, country: l.country, slug: l.slug };
  for (const k of items) {
    const v = (SENSITIVE as readonly string[]).includes(k) ? (contacts as Record<string, string>)[k] : l[k];
    if (v) out[k] = v;
  }
  return out;
}

export async function publicDirectory() {
  const all = await scanAll();
  await assignFounders(all);
  return all.filter((l) => shown(l) && l.mode === 'public').map((l) => card(l, 'public'));
}
export async function peerDirectory(who: Who) {
  const level = readerLevel(who);
  const all = await scanAll();
  await assignFounders(all);
  const trusted = trustedReader(who, all);
  return Promise.all(all.filter(shown).map(async (l) => card(l, level, trusted ? await openContacts(l) : null)));
}

export async function listingBySlug(slug: string, level: ReaderLevel, who?: Who) {
  const all = await scanAll();
  const l = all.find((x) => x.slug === slug);
  if (!l || !shown(l)) return null;
  if (level === 'public' && l.mode !== 'public') return { peersOnly: true };
  const trusted = level !== 'public' && !!who && trustedReader(who, all);
  return card(l, level, trusted ? await openContacts(l) : null);
}

async function uniqueSlug(name: string, selfId: string) {
  const base = slugify(name);
  const taken = new Set((await scanAll()).filter((x) => x.id !== selfId).map((x) => x.slug));
  let s = base, i = 2;
  while (taken.has(s)) s = `${base}-${i++}`;
  return s;
}

// ---- Fiche de l'utilisateur connecté ----
async function mine(l: Listing | null) {
  if (!l) return null;
  const contacts = await openContacts(l);
  l = { ...l, availability: l.availability ?? (l.openToWork ? 'open' : 'contact') };
  const { email: _e, username: _u, __typename: _t, sealed: _s, hidden, ...rest } = l;
  return { ...rest, ...contacts, visibility: visOf(l), hiddenByAdmin: !!hidden };
}

async function trainerProfile(sub: string) {
  const T = process.env.PROFILE_TABLE;
  if (!T) return null;
  const p = (await ddb.send(new GetCommand({ TableName: T, Key: { id: sub } })).catch(() => null))?.Item;
  return p ? { displayName: p.displayName ?? null, linkedin: p.linkedin ?? null, certifications: p.certifications ?? null, photo: p.photo ?? null } : null;
}

export async function getMyListing(who: Who) {
  if (!who.sub) throw new Error('Non connecté');
  return { listing: await mine(await byOwner(who.sub)), prefill: await trainerProfile(who.sub) };
}

/** Champs modifiables, validés contre les listes fermées. En mode « pairs », aucun champ n'est public. */
function clean(input: Record<string, unknown>, prev: Listing | null) {
  const mode = input.mode === 'public' ? 'public' : 'peers';
  const rawVis = (typeof input.visibility === 'object' && input.visibility) || {};
  const visibility = {} as Record<VisField, Vis>;
  for (const f of VIS_FIELDS) {
    let v = (rawVis as Record<string, unknown>)[f] as Vis;
    if (!['public', 'peers', 'amazon', 'hidden'].includes(v)) v = (prev ? visOf(prev)[f] : DEFAULT_VIS[f]);
    if (mode === 'peers' && v === 'public') v = 'peers';
    if ((SENSITIVE as readonly string[]).includes(f)) v = contactVis(v);
    visibility[f] = v;
  }
  const photo = str(input.photo, 400_000);
  return {
    displayName: str(input.displayName, 80),
    country: COUNTRIES.includes(str(input.country, 2)) ? str(input.country, 2) : '',
    availability: availabilityOf(input.availability) ?? availabilityOf(prev?.availability) ?? 'contact',
    contactEmail: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str(input.contactEmail, 254)) ? str(input.contactEmail, 254) : null,
    unavailable: cleanPeriods(input.unavailable),
    delivery: cleanDelivery(typeof input.delivery === 'string' ? JSON.parse(input.delivery) : input.delivery),
    phone: /^[+()\d\s.-]{6,25}$/.test(str(input.phone, 25)) ? str(input.phone, 25) : null,
    signal: /^([+()\d\s.-]{6,25}|[A-Za-z][A-Za-z0-9_]{2,31}\.\d{2,9})$/.test(str(input.signal, 40)) ? str(input.signal, 40) : null,
    whatsapp: /^\+?[()\d\s.-]{6,25}$/.test(str(input.whatsapp, 25)) ? str(input.whatsapp, 25) : null,
    telegram: /^@?[A-Za-z][A-Za-z0-9_]{4,31}$/.test(str(input.telegram, 33)) ? str(input.telegram, 33).replace(/^@?/, '@') : null,
    booking: url(input.booking) || null,
    openTo: pick(input.openTo, OPEN_TO),
    publicCard: { on: !!(input.publicCard as any)?.on && mode === 'public', items: pick((input.publicCard as any)?.items, PUBLIC_CARD_ITEMS) },
    title: str(input.title, 200) || null,
    ...affiliationFields(input),
    bio: str(input.bio, 1500) || null,
    region: str(input.region, 80) || null,
    languages: pick(input.languages, LANGUAGES),
    domains: pick(input.domains, DOMAINS),
    courses: courseList(input.courses),
    approvedCourses: Array.isArray(input.approvedCourses) ? courseList(input.approvedCourses) : (prev?.approvedCourses ?? null),
    approvedAt: Array.isArray(input.approvedCourses) ? str(input.approvedAt, 40) || new Date().toISOString() : (prev?.approvedAt ?? null),
    certifications: pick(input.certifications, CERTIFICATIONS),
    linkedin: url(input.linkedin, /(^|\.)linkedin\.com$/i) || null,
    website: url(input.website) || null,
    photo: photo.startsWith('data:image/jpeg;base64,') ? photo : null,
    mode,
    noindex: !!input.noindex,
    visibility,
    uiLang: ['en', 'pt', 'es', 'it'].includes(String(input.uiLang)) ? input.uiLang : 'fr',
  };
}

function affiliationFields(input: Record<string, unknown>) {
  const affs = affiliationsOf({ affiliations: Array.isArray(input.affiliations) ? input.affiliations.map(String) : null, affiliation: str(input.affiliation) || null });
  return {
    affiliation: affs[0] ?? null,
    affiliations: affs,
    atpPartners: affs.includes('atp') ? cleanPartners(input.atpPartners) : [],
    awsAgency: affs.includes('awsAgency') ? str(input.awsAgency, 80) || null : null,
  };
}

const availabilityOf = (v: unknown) => ((AVAILABILITIES as readonly string[]).includes(String(v)) ? (String(v) as (typeof AVAILABILITIES)[number]) : null);
const courseList = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map(cleanCourse).filter((x): x is string => !!x))].slice(0, MAX_COURSES) : []);

function applyCheck(l: Listing, c: BadgeCheck) {
  const now = new Date().toISOString();
  l.status = c.status;
  l.statusNote = c.note;
  l.checkedAt = now;
  if (c.badgeId) l.badgeId = c.badgeId;
  if (c.badgeName) l.badgeName = c.badgeName;
  l.badgeExpires = c.expires ?? null;
  if (c.status === 'verified') l.verifiedAt = now;
  // Certifications lues sur le profil Credly : elles remplacent la saisie manuelle
  if (c.certifications) { l.certifications = c.certifications; l.certsSource = 'credly'; l.certsReadAt = now; }
  if (c.specialties) { l.specialties = c.specialties; l.knowledgeCount = c.knowledgeCount ?? 0; }
}

async function badgeTaken(badgeId: string | undefined, exceptId?: string) {
  if (!badgeId) return false;
  return (await scanAll()).some((l) => l.badgeId === badgeId && l.id !== exceptId);
}

export async function saveMyListing(who: Who, raw: unknown) {
  if (!who.sub || !who.username) throw new Error('Non connecté');
  const input = parse(raw);
  const prev = await byOwner(who.sub);
  const fields = clean(input, prev);
  if (!fields.displayName || !fields.country) throw new Error('missing');
  // Avec un rapport AAI importé, seuls les cours habilités peuvent être affichés
  if (fields.approvedCourses?.length) fields.courses = fields.courses.filter((c) => fields.approvedCourses!.includes(c));
  const badgeUrl = str(input.badgeUrl, 300) || prev?.badgeUrl || '';
  if (!badgeUrl) throw new Error('missing');
  const l: Listing = { ...(prev ?? { id: randomUUID(), owner: who.sub }), ...fields, badgeUrl, username: who.username };
  if (!prev || prev.badgeUrl !== badgeUrl || prev.displayName !== fields.displayName) {
    const user = await cognito.send(new AdminGetUserCommand({ UserPoolId: POOL, Username: who.username }));
    const email = user.UserAttributes?.find((x) => x.Name === 'email')?.Value ?? '';
    l.email = email;
    const c = await checkBadge(badgeUrl, fields.displayName, email);
    if (c.status === 'failed' || c.status === 'expired') return { ok: false, reason: c.note };
    if (await badgeTaken(c.badgeId, l.id)) return { ok: false, reason: 'taken' };
    applyCheck(l, c);
  } else if (prev?.certsSource === 'credly') {
    l.certifications = prev.certifications;
  }
  if (!profileOrBadgeIsProfile(badgeUrl)) l.certsSource = null;
  l.editedAt = new Date().toISOString();
  if (!l.slug || (prev && prev.displayName !== fields.displayName)) l.slug = await uniqueSlug(fields.displayName, l.id);
  await put(l);
  await setAai(who.username, l.status === 'verified');
  if (l.status === 'verified' && !l.founderNo) { const all = await scanAll(); await assignFounders(all); l.founderNo = all.find((x) => x.id === l.id)?.founderNo; }
  return { ok: true, listing: await mine(l) };
}

const profileOrBadgeIsProfile = (u: string) => /credly\.com\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?users\//i.test(u);

export async function recheckMyBadge(who: Who) {
  if (!who.sub || !who.username) throw new Error('Non connecté');
  const l = await byOwner(who.sub);
  if (!l) throw new Error('none');
  const c = await checkBadge(l.badgeUrl, l.displayName, l.email ?? '');
  // Page Credly momentanément illisible : une fiche vérifiée garde son statut
  if (!(c.note === 'unreadable' && l.status === 'verified')) applyCheck(l, c);
  await put(l);
  await setAai(who.username, l.status === 'verified');
  if (l.status === 'verified' && !l.founderNo) { const all = await scanAll(); await assignFounders(all); l.founderNo = all.find((x) => x.id === l.id)?.founderNo; }
  return { ok: true, listing: await mine(l) };
}

export async function setAvailability(who: Who, value: string) {
  if (!who.sub) throw new Error('Non connecté');
  const l = await byOwner(who.sub);
  if (!l) throw new Error('none');
  l.availability = availabilityOf(value) ?? 'contact';
  l.openToWork = null;
  l.editedAt = new Date().toISOString();
  await put(l);
  return { ok: true, listing: await mine(l) };
}

export async function deleteMyListing(who: Who) {
  if (!who.sub || !who.username) throw new Error('Non connecté');
  const l = await byOwner(who.sub);
  if (l) await ddb.send(new DeleteCommand({ TableName: TABLE, Key: { id: l.id } }));
  await setAai(who.username, false);
  return { ok: true };
}

// ---- Inscription d'un AAI sans compte iama.fr ----
export async function register(raw: unknown) {
  const input = parse(raw);
  if (str(input.company)) return { ok: true, created: false }; // champ piège rempli par les robots
  if (input.consent !== true) return { ok: false, reason: 'consent' };
  const email = str(input.email, 254).toLowerCase();
  const displayName = str(input.displayName, 80);
  const country = str(input.country, 2);
  const badgeUrl = str(input.badgeUrl, 300);
  const lang = (['en', 'pt', 'es', 'it'].includes(String(input.lang)) ? input.lang : 'fr') as WLang;
  const amazonReader = isAmazonEmail(email) && !badgeUrl;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !displayName || (!amazonReader && (!COUNTRIES.includes(country) || !badgeUrl))) return { ok: false, reason: 'missing' };

  // Adresse déjà connue du pool : rien n'est créé, l'AAI se connecte avec ses identifiants iama.fr
  const exists = await cognito.send(new AdminGetUserCommand({ UserPoolId: POOL, Username: email })).then(() => true, () => false);
  if (exists) return { ok: true, created: false, existing: true };

  // Salarié Amazon sans badge AAI : compte de lecture (annuaire des pairs + champs « Amazon »), sans fiche
  if (amazonReader) {
    const temp = tempPassword();
    const u = await cognito.send(new AdminCreateUserCommand({
      UserPoolId: POOL, Username: email, TemporaryPassword: temp, MessageAction: 'SUPPRESS',
      UserAttributes: [{ Name: 'email', Value: email }, { Name: 'email_verified', Value: 'true' }],
    }));
    await cognito.send(new AdminAddUserToGroupCommand({ UserPoolId: POOL, Username: u.User?.Username ?? email, GroupName: DIRECTORY_ONLY }));
    await sendWelcome(email, temp, lang, true);
    return { ok: true, created: true, status: 'amazon' };
  }

  const c = await checkBadge(badgeUrl, displayName, email);
  if (c.status === 'failed' || c.status === 'expired') return { ok: false, reason: c.note };
  if (await badgeTaken(c.badgeId)) return { ok: false, reason: 'taken' };

  // Compte du pool partagé avec un mot de passe temporaire envoyé par l'annuaire (l'invitation du pool est celle de la pré-évaluation)
  const temp = tempPassword();
  const u = await cognito.send(new AdminCreateUserCommand({
    UserPoolId: POOL,
    Username: email,
    TemporaryPassword: temp,
    MessageAction: 'SUPPRESS',
    UserAttributes: [{ Name: 'email', Value: email }, { Name: 'email_verified', Value: 'true' }],
  }));
  await cognito.send(new AdminAddUserToGroupCommand({ UserPoolId: POOL, Username: u.User?.Username ?? email, GroupName: DIRECTORY_ONLY }));
  await sendWelcome(email, temp, lang);
  const sub = u.User?.Attributes?.find((x) => x.Name === 'sub')?.Value ?? '';
  const l: Listing = {
    id: randomUUID(), owner: sub, username: u.User?.Username ?? email, email, displayName, country, badgeUrl, mode: 'peers', noindex: true,
    visibility: { ...DEFAULT_VIS }, uiLang: lang, languages: [], domains: [], courses: [], certifications: [],
  };
  applyCheck(l, c);
  l.editedAt = new Date().toISOString();
  l.slug = await uniqueSlug(displayName, l.id);
  await put(l);
  if (l.status === 'verified') await setAai(l.username, true);
  return { ok: true, created: true, status: l.status };
}

function tempPassword() {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%&*?'];
  const all = sets.join('');
  const chars = sets.map((c) => c[randomInt(c.length)]);
  while (chars.length < 14) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = randomInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}

type WLang = 'fr' | 'en' | 'pt' | 'es' | 'it';
async function sendWelcome(email: string, temp: string, lang: WLang, amazon = false) {
  const fr = {
    subject: 'iama Directory : votre accès',
    body: `Bonjour,\n\nVotre badge AWS Authorized Instructor a été reçu et votre compte iama Directory est créé.\n\nIdentifiant : ${email}\nMot de passe temporaire : ${temp}\n\nConnectez-vous sur ${SITE}/#/login : vous choisirez votre mot de passe définitif et activerez la double authentification, puis vous compléterez votre fiche.\n\nIAMA`,
  };
  const en = {
    subject: 'iama Directory: your access',
    body: `Hello,\n\nYour AWS Authorized Instructor badge was received and your iama Directory account is created.\n\nUsername: ${email}\nTemporary password: ${temp}\n\nSign in at ${SITE}/#/login: you will choose your own password and set up two-factor authentication, then complete your listing.\n\nIAMA`,
  };
  const pt = {
    subject: 'iama Directory: o seu acesso',
    body: `Olá,\n\nO seu badge AWS Authorized Instructor foi recebido e a sua conta iama Directory foi criada.\n\nUsuário: ${email}\nSenha temporária: ${temp}\n\nEntre em ${SITE}/#/login: você vai escolher a sua senha definitiva e ativar a autenticação em dois fatores, e depois completar o seu perfil.\n\nIAMA`,
  };
  const es = {
    subject: 'iama Directory: tu acceso',
    body: `Hola:\n\nRecibimos tu badge AWS Authorized Instructor y tu cuenta de iama Directory está creada.\n\nUsuario: ${email}\nContraseña temporal: ${temp}\n\nInicia sesión en ${SITE}/#/login: elegirás tu contraseña definitiva y activarás la autenticación de dos factores, y luego completarás tu perfil.\n\nIAMA`,
  };
  const it = {
    subject: 'iama Directory: il tuo accesso',
    body: `Ciao,\n\nabbiamo ricevuto il tuo badge AWS Authorized Instructor e il tuo account iama Directory è stato creato.\n\nNome utente: ${email}\nPassword temporanea: ${temp}\n\nAccedi su ${SITE}/#/login: sceglierai la tua password definitiva e attiverai l'autenticazione a due fattori, poi completerai il tuo profilo.\n\nIAMA`,
  };
  const am = {
    es: { subject: es.subject, body: `Hola:\n\nTu acceso de Amazon a iama Directory está listo: ves el directorio de los AAI verificados y la información que reservan para Amazon.\n\nUsuario: ${email}\nContraseña temporal: ${temp}\n\nInicia sesión en ${SITE}/#/login: elegirás tu contraseña definitiva y activarás la autenticación de dos factores.\n\nIAMA` },
    it: { subject: it.subject, body: `Ciao,\n\nil tuo accesso Amazon a iama Directory è pronto: vedi la directory degli AAI verificati e le informazioni che riservano ad Amazon.\n\nNome utente: ${email}\nPassword temporanea: ${temp}\n\nAccedi su ${SITE}/#/login: sceglierai la tua password definitiva e attiverai l'autenticazione a due fattori.\n\nIAMA` },
    fr: { subject: fr.subject, body: `Bonjour,\n\nVotre accès Amazon à iama Directory est créé : vous voyez l’annuaire des AAI vérifiés et les informations qu’ils réservent à Amazon.\n\nIdentifiant : ${email}\nMot de passe temporaire : ${temp}\n\nConnectez-vous sur ${SITE}/#/login : vous choisirez votre mot de passe définitif et activerez la double authentification.\n\nIAMA` },
    en: { subject: en.subject, body: `Hello,\n\nYour Amazon access to iama Directory is ready: you see the directory of verified AAIs and the details they reserve for Amazon.\n\nUsername: ${email}\nTemporary password: ${temp}\n\nSign in at ${SITE}/#/login: you will choose your own password and set up two-factor authentication.\n\nIAMA` },
    pt: { subject: pt.subject, body: `Olá,\n\nO seu acesso Amazon ao iama Directory está pronto: você vê o diretório dos AAI verificados e as informações que eles reservam à Amazon.\n\nUsuário: ${email}\nSenha temporária: ${temp}\n\nEntre em ${SITE}/#/login: você vai escolher a sua senha definitiva e ativar a autenticação em dois fatores.\n\nIAMA` },
  };
  const m = amazon ? am[lang] : { fr, en, pt, es, it }[lang];
  await ses.send(new SendEmailCommand({
    FromEmailAddress: FROM,
    Destination: { ToAddresses: [email] },
    Content: { Simple: { Subject: { Data: m.subject, Charset: 'UTF-8' }, Body: { Text: { Data: m.body, Charset: 'UTF-8' } } } },
  }));
}

// ---- Administration ----
export async function adminList() {
  // Les coordonnées (chiffrées) ne sont jamais renvoyées à l'administration
  return (await scanAll()).map(({ photo, __typename, sealed, contactEmail, phone, signal, whatsapp, telegram, booking, ...l }) => ({ ...l, hasPhoto: !!photo }));
}

export async function adminAction(id: string, action: string) {
  const l = await getById(id);
  if (!l) throw new Error('none');
  const username = l.username ?? l.email;
  switch (action) {
    case 'approve': l.status = 'verified'; l.statusNote = 'admin'; l.verifiedAt = new Date().toISOString(); break;
    case 'hide': l.hidden = true; break;
    case 'unhide': l.hidden = false; break;
    case 'recheck': applyCheck(l, await checkBadge(l.badgeUrl, l.displayName, l.email ?? '')); break;
    case 'delete':
      await ddb.send(new DeleteCommand({ TableName: TABLE, Key: { id } }));
      if (username) await setAai(username, false);
      return { ok: true, deleted: true };
    default: throw new Error('action');
  }
  await put(l);
  if (username && ['approve', 'recheck'].includes(action)) await setAai(username, l.status === 'verified');
  return { ok: true };
}

// ---- E-mails de la revérification mensuelle ----
const MAIL = {
  fr: {
    expiring: { subject: 'iama Directory : votre badge AAI expire bientôt', body: (d: string) => `Bonjour,\n\nVotre badge AWS Authorized Instructor expire le ${d}. Une fois renouvelé, votre fiche restera affichée sans rien faire : la vérification mensuelle lira le nouveau badge. Si son adresse change, mettez-la à jour depuis votre fiche :\n${SITE}/#/me\n\nIAMA` },
    stale: { subject: 'iama Directory : toujours ouvert aux demandes ?', body: () => `Bonjour,\n\nVotre fiche indique « Ouvert aux demandes » depuis plus de trois mois sans mise à jour. Si c’est toujours le cas, il suffit de cliquer à nouveau sur « Ouvert aux demandes » dans votre fiche ; sinon, passez-la en « Joignable » ou « Ne pas contacter » :\n${SITE}/#/me\n\nIAMA` },
    lost: { subject: 'iama Directory : votre fiche n’est plus affichée', body: () => `Bonjour,\n\nLa vérification mensuelle n’a pas pu confirmer votre badge AWS Authorized Instructor (badge expiré, retiré ou illisible). Votre fiche est masquée et l’espace des pairs fermé pour votre compte. Pour la réactiver, collez l’adresse de votre badge actuel dans votre fiche :\n${SITE}/#/me\n\nIAMA` },
  },
  en: {
    expiring: { subject: 'iama Directory: your AAI badge expires soon', body: (d: string) => `Hello,\n\nYour AWS Authorized Instructor badge expires on ${d}. Once it is renewed, your listing stays online with nothing to do: the monthly check will read the new badge. If its address changes, update it from your listing:\n${SITE}/#/me\n\nIAMA` },
    stale: { subject: 'iama Directory: still open to requests?', body: () => `Hello,\n\nYour listing has shown “Open to requests” for more than three months without an update. If that is still true, just click “Open to requests” again in your listing; otherwise switch it to “Reachable” or “Do not contact”:\n${SITE}/#/me\n\nIAMA` },
    lost: { subject: 'iama Directory: your listing is no longer shown', body: () => `Hello,\n\nThe monthly check could not confirm your AWS Authorized Instructor badge (expired, revoked or unreadable). Your listing is hidden and the peer area is closed for your account. To restore it, paste the address of your current badge in your listing:\n${SITE}/#/me\n\nIAMA` },
  },
  pt: {
    expiring: { subject: 'iama Directory: o seu badge AAI expira em breve', body: (d: string) => `Olá,\n\nO seu badge AWS Authorized Instructor expira em ${d}. Depois de renovado, o seu perfil continua visível sem nada a fazer: a verificação mensal lerá o novo badge. Se o endereço dele mudar, atualize-o no seu perfil:\n${SITE}/#/me\n\nIAMA` },
    stale: { subject: 'iama Directory: ainda aberto a pedidos?', body: () => `Olá,\n\nO seu perfil mostra “Aberto a propostas” há mais de três meses sem atualização. Se ainda for o caso, basta clicar de novo em “Aberto a propostas” no seu perfil; caso contrário, mude para “Contatável” ou “Não contatar”:\n${SITE}/#/me\n\nIAMA` },
    lost: { subject: 'iama Directory: o seu perfil não é mais exibido', body: () => `Olá,\n\nA verificação mensal não conseguiu confirmar o seu badge AWS Authorized Instructor (expirado, revogado ou ilegível). O seu perfil foi ocultado e o espaço dos pares fechado para a sua conta. Para reativá-lo, cole o endereço do seu badge atual no seu perfil:\n${SITE}/#/me\n\nIAMA` },
  },
  es: {
    expiring: { subject: 'iama Directory: tu badge AAI vence pronto', body: (d: string) => `Hola:\n\nTu badge AWS Authorized Instructor vence el ${d}. Una vez renovado, tu perfil sigue visible sin hacer nada: la verificación mensual leerá el nuevo badge. Si su dirección cambia, actualízala desde tu perfil:\n${SITE}/#/me\n\nIAMA` },
    stale: { subject: 'iama Directory: ¿sigues abierto a propuestas?', body: () => `Hola:\n\nTu perfil muestra “Abierto a propuestas” desde hace más de tres meses sin actualizarse. Si sigue siendo así, basta con volver a hacer clic en “Abierto a propuestas” en tu perfil; si no, cámbialo a “Contactable” o “No contactar”:\n${SITE}/#/me\n\nIAMA` },
    lost: { subject: 'iama Directory: tu perfil ya no se muestra', body: () => `Hola:\n\nLa verificación mensual no pudo confirmar tu badge AWS Authorized Instructor (vencido, revocado o ilegible). Tu perfil quedó oculto y el espacio de pares cerrado para tu cuenta. Para reactivarlo, pega la dirección de tu badge actual en tu perfil:\n${SITE}/#/me\n\nIAMA` },
  },
  it: {
    expiring: { subject: 'iama Directory: il tuo badge AAI scade presto', body: (d: string) => `Ciao,\n\nil tuo badge AWS Authorized Instructor scade il ${d}. Una volta rinnovato, il tuo profilo resta visibile senza fare nulla: la verifica mensile leggerà il nuovo badge. Se il suo indirizzo cambia, aggiornalo dal tuo profilo:\n${SITE}/#/me\n\nIAMA` },
    stale: { subject: 'iama Directory: ancora disponibile a proposte?', body: () => `Ciao,\n\nil tuo profilo indica “Disponibile a proposte” da più di tre mesi senza aggiornamenti. Se è ancora così, basta fare di nuovo clic su “Disponibile a proposte” nel tuo profilo; altrimenti passa a “Contattabile” o “Non contattare”:\n${SITE}/#/me\n\nIAMA` },
    lost: { subject: 'iama Directory: il tuo profilo non è più visibile', body: () => `Ciao,\n\nla verifica mensile non ha potuto confermare il tuo badge AWS Authorized Instructor (scaduto, revocato o illeggibile). Il tuo profilo è stato nascosto e l'area dei pari chiusa per il tuo account. Per riattivarlo, incolla l'indirizzo del tuo badge attuale nel tuo profilo:\n${SITE}/#/me\n\nIAMA` },
  },
};

async function mail(l: Listing, kind: 'expiring' | 'lost' | 'stale') {
  if (!l.email) return;
  const m = MAIL[(['en', 'pt', 'es', 'it'].includes(String(l.uiLang)) ? l.uiLang : 'fr') as WLang][kind];
  await ses.send(new SendEmailCommand({
    FromEmailAddress: FROM,
    Destination: { ToAddresses: [l.email] },
    Content: { Simple: { Subject: { Data: m.subject, Charset: 'UTF-8' }, Body: { Text: { Data: m.body(String(l.badgeExpires ?? '').slice(0, 10)), Charset: 'UTF-8' } } } },
  })).catch((e) => console.error('mail', l.id, e));
}

/** Revérification mensuelle de toutes les fiches. */
export async function recheckAll() {
  const out = { checked: 0, lost: 0, reminded: 0, stale: 0 };
  for (const l of await scanAll()) {
    if (!l.badgeUrl) continue;
    const was = l.status;
    const c = await checkBadge(l.badgeUrl, l.displayName, l.email ?? '');
    // Page Credly momentanément illisible : une fiche vérifiée le reste jusqu'au mois suivant
    if (c.note === 'unreadable' && was === 'verified') { l.checkedAt = new Date().toISOString(); l.statusNote = 'unreadable'; await put(l); continue; }
    // Une fiche validée par l'administrateur garde ce statut tant que le badge n'est ni expiré ni retiré
    if (c.status === 'review' && was === 'verified') c.status = 'verified';
    applyCheck(l, c);
    out.checked++;
    if (was === 'verified' && l.status !== 'verified') {
      out.lost++;
      if (l.username ?? l.email) await setAai(l.username ?? l.email, false);
      await mail(l, 'lost');
    }
    const exp = l.badgeExpires ? Date.parse(l.badgeExpires) : NaN;
    if (l.status === 'verified' && exp - Date.now() < 31 * 864e5 && l.reminderFor !== l.badgeExpires) {
      l.reminderFor = l.badgeExpires;
      out.reminded++;
      await mail(l, 'expiring');
    }
    // Fraîcheur : « Ouvert aux demandes » sans mise à jour depuis 90 jours → relance (au plus une fois par mois)
    const edited = Date.parse(l.editedAt ?? l.updatedAt ?? '');
    const reminded = Date.parse(l.availabilityRemindedAt ?? '');
    if (l.status === 'verified' && l.availability === 'open' && Date.now() - edited > 90 * 864e5 && !(Date.now() - reminded < 30 * 864e5)) {
      l.availabilityRemindedAt = new Date().toISOString();
      out.stale++;
      await mail(l, 'stale');
    }
    if (!l.slug) l.slug = await uniqueSlug(l.displayName, l.id);
    await put(l);
  }
  return out;
}
