// Import du fichier JSON exporté par l'extension « AAI Instructor Report » (Chrome, Edge, Firefox) (portail des AAI).
// Le fichier est lu dans le navigateur : il n'est jamais envoyé au serveur. On n'en garde que ce qui sert
// à la fiche (nom, pays, cours habilités, domaines, certifications) ; indicateurs, sessions et notes restent de côté.

import { COUNTRIES, DOMAINS, cleanCourse, cleanPartners, matchCertification } from './catalog';

export type AaiReportImport = {
  displayName: string;
  country: string; // code ISO, vide si non reconnu
  courses: string[];
  domains: string[];
  certifications: string[];
  providers: string[];
  report: { approved: number; delivered: number; scrapedAt: string; champion: boolean };
};

// Domaines du portail AAI → domaines de l'annuaire
const DOMAIN_MAP: [RegExp, (typeof DOMAINS)[number]][] = [
  [/solutions architect/i, 'Architecture'],
  [/dev ?ops/i, 'DevOps'],
  [/^developer$/i, 'Developer'],
  [/sys ?ops|cloud ?ops/i, 'Operations'],
  [/machine learning/i, 'Machine Learning'],
  [/generative ai|ai practitioner/i, 'Generative AI'],
  [/security/i, 'Security'],
  [/data engineer|data analytics/i, 'Data & Analytics'],
  [/network/i, 'Networking'],
  [/database/i, 'Databases'],
];
const FOUNDATION = /cloud practitioner essentials|technical essentials/i;
// Exclus par défaut : demi-journées Discovery Day et sessions internes d'habilitation
const SKIP = /^(AWS Discovery Day:|Instructor Enablement:)/i;

function countryCode(region: unknown): string {
  if (typeof region !== 'string' || !region.trim()) return '';
  const want = region.trim().toLowerCase();
  const names = new Intl.DisplayNames(['en'], { type: 'region' });
  return COUNTRIES.find((c) => (names.of(c) ?? '').toLowerCase() === want) ?? '';
}

export class AaiReportError extends Error {}

export function parseAaiReport(text: string): AaiReportImport {
  let d: any;
  try { d = JSON.parse(text); } catch { throw new AaiReportError('json'); }
  if (!d || typeof d !== 'object' || !/portal\.aai\.aws\.training/.test(String(d.source ?? '')) || !Array.isArray(d.approved)) {
    throw new AaiReportError('format');
  }
  const approved = (d.approved as any[]).filter((c) => c && typeof c.course === 'string');
  const kept = approved.filter((c) => !SKIP.test(c.course));
  const courses = [...new Set(kept.map((c) => cleanCourse(c.course)).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b));
  const domains = new Set<string>();
  for (const c of kept) {
    for (const [re, dom] of DOMAIN_MAP) if (re.test(String(c.domain ?? ''))) domains.add(dom);
    if (FOUNDATION.test(c.course)) domains.add('Cloud foundations');
  }
  const certifications = [...new Set(
    (Array.isArray(d.certifications) ? d.certifications : [])
      .filter((c: any) => c && c.expired !== true && (!c.expires || Date.parse(c.expires) >= Date.now()))
      .map((c: any) => matchCertification(String(c.name ?? '')))
      .filter((x: string | null): x is string => !!x),
  )] as string[];
  return {
    displayName: typeof d.profile?.name === 'string' ? d.profile.name.trim().slice(0, 80) : '',
    country: countryCode(d.profile?.region),
    courses,
    domains: DOMAINS.filter((x) => domains.has(x)),
    certifications,
    providers: cleanPartners(d.providers),
    report: {
      approved: approved.length,
      delivered: approved.filter((c) => Number(c.deliveries) > 0).length,
      scrapedAt: String(d.scrapedAt ?? ''),
      champion: d.profile?.statuses?.Champion === true,
    },
  };
}
