import { createHash } from 'node:crypto';

// Vérification d'un badge Credly à partir de son URL publique.
// 1. Page JSON publique du badge (nom du badge, titulaire, expiration, état).
// 2. À défaut, assertion Open Badges v2 publiée par Credly (expiration, révocation, e-mail haché du titulaire).
// Le badge doit être le badge AWS Authorized Instructor, non révoqué, non expiré, et appartenir à l'inscrit.

export type BadgeStatus = 'verified' | 'review' | 'failed' | 'expired';
export type BadgeCheck = {
  status: BadgeStatus;
  note: string; // code lu par l'interface
  badgeId?: string;
  badgeName?: string;
  expires?: string | null;
  holder?: string;
};

const UA = { 'User-Agent': 'iama-directory/1.0 (+https://directory.iama.fr)', Accept: 'application/json' };

export function badgeIdFrom(url: string): string | null {
  const m = /credly\.com\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?badges\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(url.trim());
  return m ? m[1].toLowerCase() : null;
}

async function getJson(url: string): Promise<any | null> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const r = await fetch(url, { headers: UA, signal: ctrl.signal });
    clearTimeout(timer);
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

const norm = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w.length > 1);

/** Même personne si tous les mots du plus court des deux noms figurent dans l'autre. */
export function sameName(a: string, b: string): boolean {
  const x = norm(a), y = norm(b);
  if (!x.length || !y.length) return false;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.every((w) => long.includes(w));
}

const isAai = (name: string, issuer: string) =>
  /authori[sz]ed\s+instructor/i.test(name) && /(aws|amazon)/i.test(`${name} ${issuer}`);

function emailMatches(recipient: any, email: string): boolean {
  if (!recipient || !email) return false;
  const id = String(recipient.identity ?? '');
  if (!recipient.hashed) return id.toLowerCase() === email.toLowerCase();
  const [algo, hash] = id.split('$');
  if (!hash || !/^sha256$/i.test(algo)) return false;
  const h = createHash('sha256').update(email.toLowerCase() + (recipient.salt ?? '')).digest('hex');
  return h === hash.toLowerCase();
}

export async function checkBadge(url: string, displayName: string, email: string): Promise<BadgeCheck> {
  const badgeId = badgeIdFrom(url);
  if (!badgeId) return { status: 'failed', note: 'badUrl' };

  let badgeName = '', issuer = '', holder = '', expires: string | null = null, revoked = false, emailOk = false, read = false;

  const page = await getJson(`https://www.credly.com/badges/${badgeId}.json`);
  const d = page?.data ?? page;
  if (d && (d.badge_template || d.issued_to)) {
    read = true;
    badgeName = d.badge_template?.name ?? '';
    issuer = [d.badge_template?.owner?.name, d.issuer?.summary, ...(d.issuer?.entities ?? []).map((e: any) => e?.entity?.name)].filter(Boolean).join(' ');
    holder = d.issued_to || [d.issued_to_first_name, d.issued_to_last_name].filter(Boolean).join(' ');
    expires = d.expires_at_date || d.expires_at || null;
    revoked = d.state === 'revoked' || d.state === 'rejected' || !!d.revoked_at;
  }

  const obi = await getJson(`https://api.credly.com/v1/obi/v2/badge_assertions/${badgeId}`);
  if (obi && (obi.badge || obi.recipient)) {
    read = true;
    if (obi.revoked) revoked = true;
    if (!expires && obi.expires) expires = obi.expires;
    emailOk = emailMatches(obi.recipient, email);
    if (!badgeName && typeof obi.badge === 'string') {
      const cls = await getJson(obi.badge);
      badgeName = cls?.name ?? '';
      if (typeof cls?.issuer === 'string') issuer = (await getJson(cls.issuer))?.name ?? issuer;
    }
  }

  const base = { badgeId, badgeName, expires, holder };
  if (!read) return { ...base, status: 'review', note: 'unreadable' };
  if (badgeName && !isAai(badgeName, issuer)) return { ...base, status: 'failed', note: 'notAai' };
  if (revoked) return { ...base, status: 'failed', note: 'revoked' };
  if (expires && Date.parse(expires) < Date.now()) return { ...base, status: 'expired', note: 'expired' };
  if (!badgeName) return { ...base, status: 'review', note: 'unreadable' };
  if (emailOk || (holder && sameName(holder, displayName))) return { ...base, status: 'verified', note: 'ok' };
  return { ...base, status: 'review', note: 'nameMismatch' };
}
