import { generateClient } from 'aws-amplify/data';
import { fetchAuthSession } from 'aws-amplify/auth';
import type { Schema } from '../amplify/data/resource';
import type { Mode, Vis, VisField } from './catalog';

export const client = generateClient<Schema>();
export const publicClient = generateClient<Schema>({ authMode: 'apiKey' });

export const parseJson = (v: unknown) => (typeof v === 'string' ? JSON.parse(v) : v) as any;

/** Fiche telle que l'annuaire la renvoie (champs déjà filtrés par le serveur). */
export type Card = {
  id: string;
  slug?: string;
  editedAt?: string | null;
  tier?: 'champion' | null;
  founderNo?: number;
  specialties?: import('./catalog').Specialty[];
  knowledgeCount?: number;
  unavailable?: import('./catalog').Period[];
  displayName: string;
  country: string;
  verifiedAt?: string | null;
  mode?: Mode;
  availability?: 'open' | 'contact' | 'closed' | null;
  contactEmail?: string | null;
  delivery?: import('./catalog').Delivery | null;
  phone?: string | null;
  signal?: string | null;
  whatsapp?: string | null;
  telegram?: string | null;
  booking?: string | null;
  openTo?: string[];
  hasPublicCard?: boolean;
  title?: string | null;
  affiliation?: string | null;
  affiliations?: string[] | null;
  atpPartners?: string[];
  awsAgency?: string | null;
  bio?: string | null;
  region?: string | null;
  languages?: string[];
  domains?: string[];
  courses?: string[];
  certifications?: string[];
  linkedin?: string | null;
  website?: string | null;
  photo?: string | null;
};

export type MyListing = Card & {
  slug?: string;
  badgeUrl: string;
  badgeName?: string | null;
  badgeExpires?: string | null;
  status?: string;
  statusNote?: string;
  checkedAt?: string | null;
  noindex?: boolean;
  visibility: Record<VisField, Vis>;
  hiddenByAdmin?: boolean;
  certsSource?: 'credly' | null;
  approvedCourses?: string[] | null;
  approvedAt?: string | null;
  certsReadAt?: string | null;
  unavailable?: import('./catalog').Period[];
};

export async function groups(force = false): Promise<string[]> {
  try {
    const s = await fetchAuthSession({ forceRefresh: force });
    const g = s.tokens?.idToken?.payload?.['cognito:groups'];
    return Array.isArray(g) ? (g as string[]) : [];
  } catch { return []; }
}

export function errText(e: unknown) {
  const m = (e as { errors?: { message?: string }[] })?.errors?.[0]?.message ?? (e as Error)?.message ?? '';
  return m;
}
