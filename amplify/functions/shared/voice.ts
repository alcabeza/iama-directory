// Voice of AAI : posts d'instructeurs vérifiés, signés ou anonymes, publics ou réservés aux AAI.
// L'identité de l'auteur est toujours conservée (chiffrée), mais n'est jamais renvoyée pour un post anonyme.
import { randomUUID } from 'node:crypto';
import { DeleteCommand, GetCommand, PutCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { CognitoIdentityProviderClient, ListUsersInGroupCommand } from '@aws-sdk/client-cognito-identity-provider';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { TranslateClient, TranslateTextCommand } from '@aws-sdk/client-translate';
import { VOICE_LANGS, VOICE_LIMITS, VOICE_REACTIONS, VOICE_TAGS } from '../../../src/catalog';
import { ddb, scanAll, trustedReader, putListing, type Listing, type Who } from './listing';
import { mac, sealValue } from './seal';

const TABLE = process.env.TABLE_POST!;
const POOL = process.env.USER_POOL_ID!;
const ses = new SESv2Client({});
const cognito = new CognitoIdentityProviderClient({});
// Traduction dans la région de Paris : les textes ne quittent pas la région
const translator = new TranslateClient({});
async function translate(text: string, lang: string, target: 'en' | 'fr' | 'pt' | 'es-MX' | 'it') {
  const r = await translator.send(new TranslateTextCommand({ Text: text, SourceLanguageCode: lang, TargetLanguageCode: target }));
  return r.TranslatedText ?? '';
}
const SITE = 'https://voice.iama.fr';
const FROM = 'Voice of AAI <no-reply@iama.fr>';
// Masquage automatique en attente de revue : 3 signalements d'AAI distincts, ou 5 signalements au total
const HIDE_AT_MEMBERS = 3, HIDE_AT_TOTAL = 5;

type Post = Record<string, any> & { id: string };
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim().slice(0, max) : '');

async function scanPosts(): Promise<Post[]> {
  const out: Post[] = [];
  let ExclusiveStartKey: Record<string, any> | undefined;
  do {
    const r = await ddb.send(new ScanCommand({ TableName: TABLE, ExclusiveStartKey }));
    out.push(...((r.Items as Post[]) ?? []));
    ExclusiveStartKey = r.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return out;
}
const getPost = async (id: string) => ((await ddb.send(new GetCommand({ TableName: TABLE, Key: { id } }))).Item as Post) ?? null;
async function savePost(p: Post) {
  p.updatedAt = new Date().toISOString();
  p.createdAt ??= p.updatedAt;
  p.__typename = 'Post';
  await ddb.send(new PutCommand({ TableName: TABLE, Item: p }));
}

/** Contexte du lecteur : public, AAI vérifié (peut lire les posts AAI, publier, réagir) ou autre compte connecté. */
async function readerOf(who: Who | null) {
  if (!who?.sub) return { trusted: false, me: null as string | null, listings: null as Listing[] | null };
  const listings = await scanAll();
  const trusted = trustedReader(who, listings);
  return { trusted, me: trusted ? await mac(who.sub) : null, listings };
}

function view(p: Post, me: string | null, listings: Listing[] | null) {
  const counts: Record<string, number> = {};
  for (const r of VOICE_REACTIONS) counts[r] = 0;
  for (const k of Object.values(p.reactors ?? {}) as string[]) if (k in counts) counts[k]++;
  let author: Record<string, unknown> = { anonymous: true };
  if (!p.anonymous) {
    const l = listings?.find((x) => x.id === p.authorListingId);
    author = { anonymous: false, name: l?.displayName ?? p.authorName, slug: l && l.status === 'verified' && !l.hidden ? l.slug : null };
  }
  return {
    id: p.id, title: p.title, body: p.body, lang: p.lang ?? 'en', titleEn: p.titleEn ?? null, bodyEn: p.bodyEn ?? null, titlePt: p.titlePt ?? null, bodyPt: p.bodyPt ?? null, titleEs: p.titleEs ?? null, bodyEs: p.bodyEs ?? null, titleIt: p.titleIt ?? null, bodyIt: p.bodyIt ?? null, titleFr: p.titleFr ?? null, bodyFr: p.bodyFr ?? null, tags: p.tags ?? [], audience: p.audience, createdAt: p.createdAt, editedAt: p.editedAt ?? null,
    author, reactions: counts, myReaction: me ? p.reactors?.[me] ?? null : null, mine: !!me && p.authorTag === me,
  };
}
const visibleTo = (p: Post, trusted: boolean) => p.status === 'published' && (p.audience === 'public' || trusted);

/** Posts publiés avant l'ajout du français : version française créée à la première lecture, puis enregistrée. */
async function backfillFr(posts: Post[]) {
  const todo = posts.filter((p) => p.status === 'published' && (p.lang ?? 'en') !== 'fr' && !p.bodyFr).slice(0, 10);
  await Promise.all(todo.map(async (p) => {
    try {
      const [t, b] = await Promise.all([translate(p.title, p.lang ?? 'en', 'fr'), translate(p.body, p.lang ?? 'en', 'fr')]);
      p.titleFr = t; p.bodyFr = b;
      await ddb.send(new PutCommand({ TableName: TABLE, Item: p }));
    } catch { /* réessayé à la prochaine lecture */ }
  }));
}

export async function voiceFeed(who: Who | null) {
  const { trusted, me, listings } = await readerOf(who);
  const all = (await scanPosts()).filter((p) => visibleTo(p, trusted)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  await backfillFr(all);
  const ls = listings ?? (all.some((p) => !p.anonymous) ? await scanAll() : null);
  return { trusted, posts: all.map((p) => view(p, me, ls)) };
}

export async function voicePost(id: string, who: Who | null) {
  const { trusted, me, listings } = await readerOf(who);
  const p = await getPost(id);
  if (!p || p.status !== 'published') return null;
  if (!visibleTo(p, trusted)) return { aaiOnly: true };
  await backfillFr([p]);
  return view(p, me, listings ?? (p.anonymous ? null : await scanAll()));
}

/** Publication : AAI vérifié uniquement, charte acceptée, 5 posts par 24 h au plus. */
export async function voiceCreate(who: Who, raw: Record<string, unknown>) {
  const listings = await scanAll();
  if (!who.sub || !trustedReader(who, listings)) throw new Error('Unauthorized');
  const own = listings.find((x) => x.owner === who.sub)!;
  if (!own.voiceCharterAt) {
    if (raw.charter !== true) return { ok: false, reason: 'charter' };
    own.voiceCharterAt = new Date().toISOString();
    await putListing(own);
  }
  const title = str(raw.title, VOICE_LIMITS.title);
  const body = str(raw.body, VOICE_LIMITS.body);
  if (title.length < 3 || body.length < 10) return { ok: false, reason: 'short' };
  const tag = await mac(who.sub);
  const since = Date.now() - 24 * 3600 * 1000;
  if ((await scanPosts()).filter((p) => p.authorTag === tag && Date.parse(p.createdAt) > since).length >= VOICE_LIMITS.perDay) return { ok: false, reason: 'rate' };
  const anonymous = raw.anonymous === true;
  const lang = (VOICE_LANGS as readonly string[]).includes(String(raw.lang)) ? String(raw.lang) : 'en';
  // Version anglaise automatique ; en cas d'échec, le post est publié dans sa langue d'origine seulement
  let titleEn: string | null = null, bodyEn: string | null = null;
  if (lang !== 'en') {
    try { [titleEn, bodyEn] = await Promise.all([translate(title, lang, 'en'), translate(body, lang, 'en')]); } catch { titleEn = bodyEn = null; }
  }
  // Version portugaise (Brésil) automatique, pour les lecteurs de l'interface pt-BR
  let titlePt: string | null = null, bodyPt: string | null = null;
  if (lang !== 'pt') {
    try { [titlePt, bodyPt] = await Promise.all([translate(title, lang, 'pt'), translate(body, lang, 'pt')]); } catch { titlePt = bodyPt = null; }
  }
  // Versions espagnole (Amérique latine) et italienne automatiques
  let titleEs: string | null = null, bodyEs: string | null = null, titleIt: string | null = null, bodyIt: string | null = null;
  if (lang !== 'es') {
    try { [titleEs, bodyEs] = await Promise.all([translate(title, lang, 'es-MX'), translate(body, lang, 'es-MX')]); } catch { titleEs = bodyEs = null; }
  }
  if (lang !== 'it') {
    try { [titleIt, bodyIt] = await Promise.all([translate(title, lang, 'it'), translate(body, lang, 'it')]); } catch { titleIt = bodyIt = null; }
  }
  // Version française automatique
  let titleFr: string | null = null, bodyFr: string | null = null;
  if (lang !== 'fr') {
    try { [titleFr, bodyFr] = await Promise.all([translate(title, lang, 'fr'), translate(body, lang, 'fr')]); } catch { titleFr = bodyFr = null; }
  }
  const id = randomUUID();
  const p: Post = {
    id, title, body, lang, titleEn, bodyEn, titlePt, bodyPt, titleEs, bodyEs, titleIt, bodyIt, titleFr, bodyFr,
    tags: Array.isArray(raw.tags) ? [...new Set(raw.tags.filter((x): x is string => (VOICE_TAGS as readonly string[]).includes(String(x))))].slice(0, 3) : [],
    audience: raw.audience === 'public' ? 'public' : 'aai',
    anonymous,
    authorTag: tag,
    // Identité conservée chiffrée (obligation de l'hébergeur), jamais affichée pour un post anonyme
    authorSealed: await sealValue({ sub: who.sub, listingId: own.id, name: own.displayName }, id, 'voice-author'),
    authorListingId: anonymous ? null : own.id,
    authorName: anonymous ? null : own.displayName,
    status: 'published', reactors: {}, reports: [],
  };
  await savePost(p);
  return { ok: true, post: view(p, tag, listings) };
}

export async function voiceDelete(who: Who, id: string) {
  if (!who.sub) throw new Error('Unauthorized');
  const p = await getPost(id);
  if (!p || p.authorTag !== (await mac(who.sub))) throw new Error('Unauthorized');
  await ddb.send(new DeleteCommand({ TableName: TABLE, Key: { id } }));
  return { ok: true };
}

/** Réaction : AAI vérifié ; un clic sur la même réaction la retire. */
export async function voiceReact(who: Who, id: string, kind: string) {
  const { trusted, me, listings } = await readerOf(who);
  if (!trusted || !me) throw new Error('Unauthorized');
  if (!(VOICE_REACTIONS as readonly string[]).includes(kind)) throw new Error('reaction');
  const p = await getPost(id);
  if (!p || !visibleTo(p, true)) throw new Error('none');
  p.reactors ??= {};
  if (p.reactors[me] === kind) delete p.reactors[me]; else p.reactors[me] = kind;
  await savePost(p);
  return view(p, me, listings);
}

/** Signalement : ouvert à tous (y compris sans compte), comme l'exige le DSA ; masquage automatique au-delà d'un seuil. */
export async function voiceReport(who: Who | null, id: string, reasonRaw: unknown, contactRaw: unknown) {
  const p = await getPost(id);
  if (!p || p.status === 'removed') throw new Error('none');
  const reason = str(reasonRaw, 500);
  if (reason.length < 5) return { ok: false, reason: 'short' };
  const by = who?.sub ? await mac(who.sub) : 'public';
  p.reports ??= [];
  if (by !== 'public' && p.reports.some((r: any) => r.by === by)) return { ok: true, already: true };
  if (p.reports.length >= 50) return { ok: true };
  p.reports.push({ by, reason, contact: str(contactRaw, 200) || null, at: new Date().toISOString() });
  const members = new Set(p.reports.filter((r: any) => r.by !== 'public').map((r: any) => r.by)).size;
  if (p.status === 'published' && (members >= HIDE_AT_MEMBERS || p.reports.length >= HIDE_AT_TOTAL)) { p.status = 'hidden'; p.hiddenReason = 'reports'; }
  await savePost(p);
  await notifyAdmins(p, reason).catch(() => undefined);
  return { ok: true };
}

async function notifyAdmins(p: Post, reason: string) {
  const r = await cognito.send(new ListUsersInGroupCommand({ UserPoolId: POOL, GroupName: 'directory-admin' }));
  const to = (r.Users ?? []).map((u) => u.Attributes?.find((a) => a.Name === 'email')?.Value).filter((e): e is string => !!e);
  if (!to.length) return;
  await ses.send(new SendEmailCommand({
    FromEmailAddress: FROM,
    Destination: { ToAddresses: to },
    Content: { Simple: {
      Subject: { Data: `Voice of AAI : signalement${p.status === 'hidden' ? ' (post masqué automatiquement)' : ''}`, Charset: 'UTF-8' },
      Body: { Text: { Data: `Un post a été signalé.\n\nTitre : ${p.title}\nMotif : ${reason}\nSignalements : ${p.reports.length}\nÉtat : ${p.status}\n\nModération : https://directory.iama.fr/#/admin\nPost : ${SITE}/#/voice/${p.id}\n\nVoice of AAI`, Charset: 'UTF-8' } },
    } },
  }));
}

// ---- Administration ----
export async function adminVoiceList() {
  return (await scanPosts())
    .sort((a, b) => (b.reports?.length ?? 0) - (a.reports?.length ?? 0) || b.createdAt.localeCompare(a.createdAt))
    .map((p) => ({
      id: p.id, title: p.title, body: p.body, audience: p.audience, anonymous: p.anonymous, authorName: p.anonymous ? null : p.authorName,
      status: p.status, hiddenReason: p.hiddenReason ?? null, createdAt: p.createdAt,
      reports: (p.reports ?? []).map((r: any) => ({ reason: r.reason, contact: r.contact, at: r.at, member: r.by !== 'public' })),
    }));
}

export async function adminVoiceAction(id: string, action: string) {
  const p = await getPost(id);
  if (!p) throw new Error('none');
  switch (action) {
    case 'hide': p.status = 'hidden'; p.hiddenReason = 'admin'; break;
    case 'publish': p.status = 'published'; p.hiddenReason = null; p.reports = []; break;
    case 'remove': p.status = 'removed'; p.hiddenReason = 'admin'; p.title = '—'; p.body = ''; p.titleEn = null; p.bodyEn = null; p.titlePt = null; p.bodyPt = null; p.titleEs = null; p.bodyEs = null; p.titleIt = null; p.bodyIt = null; p.titleFr = null; p.bodyFr = null; break;
    default: throw new Error('action');
  }
  await savePost(p);
  return { ok: true };
}
