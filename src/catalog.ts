// Listes fermées de l'annuaire, partagées entre l'interface et la Lambda (validation côté serveur).
// Noms de cours et de certifications AWS laissés en anglais.

export const DOMAINS = [
  'Cloud foundations', 'Architecture', 'Operations', 'Developer', 'DevOps', 'Security', 'Networking',
  'Data & Analytics', 'Databases', 'Machine Learning', 'Generative AI', 'Migration', 'Business',
] as const;

// Domaines affichés en portugais (les valeurs enregistrées restent en anglais)
const DOMAIN_PT: Record<string, string> = {
  'Cloud foundations': 'Fundamentos de nuvem', Architecture: 'Arquitetura', Operations: 'Operações', Developer: 'Desenvolvimento',
  DevOps: 'DevOps', Security: 'Segurança', Networking: 'Redes', 'Data & Analytics': 'Dados e análise', Databases: 'Bancos de dados',
  'Machine Learning': 'Machine Learning', 'Generative AI': 'IA generativa', Migration: 'Migração', Business: 'Negócios',
};
const DOMAIN_ES: Record<string, string> = {
  'Cloud foundations': 'Fundamentos de nube', Architecture: 'Arquitectura', Operations: 'Operaciones', Developer: 'Desarrollo',
  DevOps: 'DevOps', Security: 'Seguridad', Networking: 'Redes', 'Data & Analytics': 'Datos y análisis', Databases: 'Bases de datos',
  'Machine Learning': 'Machine Learning', 'Generative AI': 'IA generativa', Migration: 'Migración', Business: 'Negocios',
};
const DOMAIN_IT: Record<string, string> = {
  'Cloud foundations': 'Fondamenti del cloud', Architecture: 'Architettura', Operations: 'Operations', Developer: 'Sviluppo',
  DevOps: 'DevOps', Security: 'Sicurezza', Networking: 'Networking', 'Data & Analytics': 'Dati e analisi', Databases: 'Database',
  'Machine Learning': 'Machine Learning', 'Generative AI': 'IA generativa', Migration: 'Migrazione', Business: 'Business',
};
const DOMAIN_LOCAL: Record<string, Record<string, string>> = { pt: DOMAIN_PT, es: DOMAIN_ES, it: DOMAIN_IT };
export const domainLabel = (d: string, lang: string) => DOMAIN_LOCAL[lang]?.[d] ?? d;

export const COURSES = [
  'AWS Cloud Practitioner Essentials', 'AWS Technical Essentials', 'AWS Generative AI Essentials', 'AWS AI Practitioner Essentials',
  'Architecting on AWS', 'Advanced Architecting on AWS', 'Cloud Operations on AWS', 'Developing on AWS', 'Advanced Developing on AWS',
  'DevOps Engineering on AWS', 'Security Engineering on AWS', 'AWS Security Essentials', 'Networking Essentials for Cloud Applications on AWS',
  'Advanced AWS Networking', 'Data Warehousing on AWS', 'Building Data Lakes on AWS', 'Building Batch Data Analytics Solutions on AWS',
  'Building Streaming Data Analytics Solutions on AWS', 'Data Engineering on AWS', 'Planning and Designing Databases on AWS',
  'Practical Data Science with Amazon SageMaker', 'The Machine Learning Pipeline on AWS', 'MLOps Engineering on AWS',
  'Developing Generative AI Applications on AWS', 'Developing Serverless Solutions on AWS', 'Running Containers on Amazon EKS',
  'Migrating to AWS', 'AWS Cloud for Finance Professionals', 'Agentic AI Foundations', 'Building Agentic AI with Amazon Bedrock AgentCore',
  'Building Advanced Agentic Systems on AWS', 'AWS AI Business Strategist',
] as const;

export const CERTIFICATIONS = [
  'Cloud Practitioner', 'AI Practitioner', 'Solutions Architect – Associate', 'Developer – Associate', 'CloudOps Engineer – Associate', 'SysOps Administrator – Associate',
  'Data Engineer – Associate', 'Machine Learning Engineer – Associate', 'Solutions Architect – Professional', 'DevOps Engineer – Professional',
  'Generative AI Developer – Professional', 'Advanced Networking – Specialty', 'Security – Specialty', 'Machine Learning – Specialty',
] as const;

export const LANGUAGES = ['fr', 'en', 'de', 'es', 'it', 'pt', 'nl', 'pl', 'ar', 'ja', 'ko', 'zh', 'hi', 'tr', 'sv', 'he'] as const;

export const LANGUAGE_NAMES: Record<string, { fr: string; en: string; pt: string; es: string; it: string }> = {
  fr: { fr: 'Français', en: 'French', pt: 'Francês', es: 'Francés', it: 'Francese' }, en: { fr: 'Anglais', en: 'English', pt: 'Inglês', es: 'Inglés', it: 'Inglese' }, de: { fr: 'Allemand', en: 'German', pt: 'Alemão', es: 'Alemán', it: 'Tedesco' },
  es: { fr: 'Espagnol', en: 'Spanish', pt: 'Espanhol', es: 'Español', it: 'Spagnolo' }, it: { fr: 'Italien', en: 'Italian', pt: 'Italiano', es: 'Italiano', it: 'Italiano' }, pt: { fr: 'Portugais', en: 'Portuguese', pt: 'Português', es: 'Portugués', it: 'Portoghese' },
  nl: { fr: 'Néerlandais', en: 'Dutch', pt: 'Holandês', es: 'Neerlandés', it: 'Olandese' }, pl: { fr: 'Polonais', en: 'Polish', pt: 'Polonês', es: 'Polaco', it: 'Polacco' }, ar: { fr: 'Arabe', en: 'Arabic', pt: 'Árabe', es: 'Árabe', it: 'Arabo' },
  ja: { fr: 'Japonais', en: 'Japanese', pt: 'Japonês', es: 'Japonés', it: 'Giapponese' }, ko: { fr: 'Coréen', en: 'Korean', pt: 'Coreano', es: 'Coreano', it: 'Coreano' }, zh: { fr: 'Chinois', en: 'Chinese', pt: 'Chinês', es: 'Chino', it: 'Cinese' },
  hi: { fr: 'Hindi', en: 'Hindi', pt: 'Hindi', es: 'Hindi', it: 'Hindi' }, tr: { fr: 'Turc', en: 'Turkish', pt: 'Turco', es: 'Turco', it: 'Turco' }, sv: { fr: 'Suédois', en: 'Swedish', pt: 'Sueco', es: 'Sueco', it: 'Svedese' }, he: { fr: 'Hébreu', en: 'Hebrew', pt: 'Hebraico', es: 'Hebreo', it: 'Ebraico' },
};

// Codes pays ISO 3166-1 alpha-2 ; les noms viennent d'Intl.DisplayNames dans la langue de l'interface
export const COUNTRIES = (
  'AE AR AT AU BE BG BR CA CH CL CN CO CZ DE DK DZ EE EG ES FI FR GB GR HK HR HU ID IE IL IN IS IT JP KE KR LT LU LV MA MX MY NG NL NO NZ PE PH PK PL PT RO RS SA SE SG SI SK TH TN TR TW UA US VN ZA'
).split(' ');

// Champs dont l'AAI règle la visibilité. Nom et pays : toujours visibles des pairs, publics en mode public.
export const VIS_FIELDS = ['availability', 'openTo', 'contactEmail', 'phone', 'signal', 'whatsapp', 'telegram', 'booking', 'delivery', 'title', 'bio', 'affiliation', 'region', 'languages', 'domains', 'courses', 'certifications', 'linkedin', 'website', 'photo'] as const;
// Coordonnées : chiffrées côté serveur, visibles des seuls AAI vérifiés (jamais du public ni d'Amazon)
export const CONTACT_FIELDS = ['contactEmail', 'phone', 'signal', 'whatsapp', 'telegram', 'booking'] as const;
export const isContactField = (f: string) => (CONTACT_FIELDS as readonly string[]).includes(f);
// Carte de visite publique : éléments que l'AAI choisit d'y mettre (fiche publique et ouverte aux missions uniquement)
export const PUBLIC_CARD_ITEMS = ['contactEmail', 'phone', 'booking', 'linkedin', 'website'] as const;
export type PublicCard = { on: boolean; items: string[] };
// Voice of AAI : thèmes des posts et réactions
export const VOICE_TAGS = ['pedagogy', 'tools', 'courses', 'certification', 'career', 'ai', 'community', 'other'] as const;
export const VOICE_REACTIONS = ['useful', 'agree'] as const;
export const VOICE_LIMITS = { title: 120, body: 4000, perDay: 5 };
// Langues de rédaction (codes Amazon Translate) : une version anglaise est produite automatiquement
export const VOICE_LANGS = ['en', 'fr', 'es', 'pt', 'it', 'de', 'nl', 'pl', 'tr', 'ar', 'ja', 'ko'] as const;
// « Ouvert à » : ce que l'AAI recherche auprès des autres instructeurs
export const OPEN_TO = ['coTeaching', 'substitute', 'studyBuddy', 'mentoring', 'experience'] as const;
export type OpenTo = (typeof OPEN_TO)[number];
// Canaux de messagerie : liens ouverts dans l'application concernée
export const signalLink = (v: string) => /^[+\d][\d\s().-]+$/.test(v) ? `https://signal.me/#p/${v.replace(/[^+\d]/g, '')}` : `https://signal.me/#u/${v}`;
export const whatsappLink = (v: string) => `https://wa.me/${v.replace(/\D/g, '')}`;
export const telegramLink = (v: string) => `https://t.me/${v.replace(/^@/, '')}`;
export type VisField = (typeof VIS_FIELDS)[number];
export type Vis = 'public' | 'peers' | 'amazon' | 'hidden';
// Niveau du lecteur : public < pairs AAI < Amazon (adresse @amazon.com vérifiée) ; un champ « amazon » n'est vu que d'Amazon
export type ReaderLevel = 'public' | 'peers' | 'amazon';
export const isAmazonEmail = (e: string | null | undefined) => /@amazon\.com$/i.test((e ?? '').trim());
export type Mode = 'peers' | 'public';

export const DEFAULT_VIS: Record<VisField, Vis> = {
  availability: 'peers', openTo: 'peers', contactEmail: 'hidden', phone: 'hidden', signal: 'hidden', whatsapp: 'hidden', telegram: 'hidden', booking: 'hidden', delivery: 'peers', title: 'peers', bio: 'peers', affiliation: 'peers', region: 'peers', languages: 'peers', domains: 'peers', courses: 'peers', certifications: 'peers',
  linkedin: 'hidden', website: 'hidden', photo: 'hidden',
};

// « AWS Certified Solutions Architect - Professional » → « Solutions Architect – Professional »
// SysOps Administrator reste une certification à part : un badge SysOps encore valide s'affiche à côté de CloudOps
const certKey = (s: string) => s.replace(/^AWS Certified\s+/i, '').replace(/^'+/, '').replace(/\s+[-–—]\s+/g, ' – ').replace(/\s+/g, ' ').trim().toLowerCase();
const CERT_ALIASES: Record<string, string> = {};
export function matchCertification(name: string): string | null {
  const k = certKey(name);
  return CERTIFICATIONS.find((c) => certKey(c) === k) ?? CERT_ALIASES[k] ?? null;
}

// Cours : noms officiels du catalogue AWS (ceux du portail AAI), au-delà de la liste de suggestions ci-dessus
export function cleanCourse(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s+/g, ' ').trim();
  return s.length >= 3 && s.length <= 120 && /^[\p{L}\p{N} :–\-()&,.'’/+]+$/u.test(s) ? s : null;
}
export const MAX_COURSES = 80;

// Statuts de l'AAI, cumulables : indépendant, Authorized Training Partner, salarié d'AWS, freelance pour AWS via une agence
export const AFFILIATIONS = ['independent', 'atp', 'aws', 'awsAgency'] as const;
export type Affiliation = (typeof AFFILIATIONS)[number];
/** Statuts d'une fiche : la liste si elle existe, sinon l'ancien statut unique. */
export const affiliationsOf = (l: { affiliations?: (string | null)[] | null; affiliation?: string | null }): Affiliation[] =>
  [...new Set((l.affiliations?.length ? l.affiliations : l.affiliation ? [l.affiliation] : []).filter((a): a is Affiliation => (AFFILIATIONS as readonly string[]).includes(String(a))))];
export const MAX_PARTNERS = 5;
export function cleanPartners(v: unknown): string[] {
  const list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [];
  return [...new Set(list.map((x) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, 80) : '')).filter((x) => x.length >= 2))].slice(0, MAX_PARTNERS);
}

// Disponibilité : open = ouvert aux demandes (vert), contact = pas en recherche mais joignable (orange), closed = ne pas contacter (rouge)
export const AVAILABILITIES = ['open', 'contact', 'closed'] as const;
export type Availability = (typeof AVAILABILITIES)[number];

// Modalités de formation et, pour chacune, les options qui la complètent (équipement, étranger, horaires)
export const MODES = ['vilt', 'ilt', 'hybrid'] as const;
export type Mode3 = (typeof MODES)[number];
export const MODE_OPTIONS: Record<Mode3, string[]> = {
  vilt: ['viltEquip', 'viltOffHours', 'viltWeekends'],
  ilt: ['iltAbroad', 'iltOffHours', 'iltWeekends'],
  hybrid: ['hybridOffHours', 'hybridWeekends'],
};
export const DELIVERY_KEYS = [...MODES, ...Object.values(MODE_OPTIONS).flat()] as string[];
export type DeliveryKey = string;
export type Delivery = Record<string, boolean>;
export function cleanDelivery(v: unknown): Delivery | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const d: Delivery = {};
  for (const m of MODES) {
    if (o[m] !== true) continue;
    d[m] = true;
    for (const k of MODE_OPTIONS[m]) if (o[k] === true) d[k] = true;
  }
  return Object.keys(d).length ? d : null;
}
/** Vrai si au moins une modalité cochée accepte cette option d'horaire (offHours / weekends). */
export const hasSchedule = (d: Delivery | null | undefined, opt: 'OffHours' | 'Weekends') => !!d && MODES.some((m) => d[m] && d[m + opt]);

// Périodes d'indisponibilité indicatives : { from, to (AAAA-MM-JJ), note }
export type Period = { from: string; to: string; note?: string };
export const MAX_PERIODS = 6;
const isoDay = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : '');
export function cleanPeriods(v: unknown): Period[] {
  if (!Array.isArray(v)) return [];
  const out: Period[] = [];
  for (const p of v) {
    if (!p || typeof p !== 'object') continue;
    const o = p as Record<string, unknown>;
    let from = isoDay(o.from), to = isoDay(o.to) || from;
    if (!from) continue;
    if (to < from) [from, to] = [to, from];
    const note = typeof o.note === 'string' ? o.note.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
    out.push(note ? { from, to, note } : { from, to });
  }
  return out.sort((a, b) => a.from.localeCompare(b.from)).slice(0, MAX_PERIODS);
}
/** Périodes en cours ou à venir. */
export const upcoming = (ps: Period[] | null | undefined, today = new Date().toISOString().slice(0, 10)) => (ps ?? []).filter((p) => p.to >= today);

export function slugify(name: string): string {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'aai';
}

// Badges AWS de spécialité lus sur Credly (cohortes, Guide, « Demonstrated », Well-Architected…)
export type Specialty = { name: string; image?: string };

// Membres fondateurs : les 100 premiers AAI vérifiés, numérotés une fois pour toutes dans l'ordre d'inscription
export const FOUNDER_LIMIT = 100;
