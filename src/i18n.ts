export type Lang = 'fr' | 'en' | 'pt' | 'es' | 'it';
export const LANGS: Lang[] = ['fr', 'en', 'pt', 'es', 'it'];
export const LANG_NAMES: Record<Lang, string> = { fr: 'Français', en: 'English', pt: 'Português (Brasil)', es: 'Español (Latinoamérica)', it: 'Italiano' };
/** Attribut lang du document. */
export const htmlLang = (l: Lang) => (l === 'pt' ? 'pt-BR' : l === 'es' ? 'es-419' : l);
/** Locale pour les dates et les nombres. */
export const locale = (l: Lang) => ({ fr: 'fr-FR', en: 'en-GB', pt: 'pt-BR', es: 'es-419', it: 'it-IT' })[l] ?? 'fr-FR';
/** Langue lue dans un attribut lang ou une préférence ; français à défaut. */
export const parseLang = (v: string | null | undefined): Lang => {
  const x = (v || '').toLowerCase();
  return x.startsWith('en') ? 'en' : x.startsWith('pt') ? 'pt' : x.startsWith('es') ? 'es' : x.startsWith('it') ? 'it' : 'fr';
};
export const isLang = (v: unknown): v is Lang => typeof v === 'string' && (LANGS as string[]).includes(v);
/** Choisit un texte par langue ; l'anglais sert de repli hors français. */
export const L = <T,>(l: Lang, m: { fr: T; en: T; pt?: T; es?: T; it?: T }): T => (m[l] ?? (l === 'fr' ? m.fr : m.en)) as T;
/** Page d'accueil d'iama.fr dans la langue. */
export const homeUrl = (l: Lang) => (l === 'fr' ? 'https://iama.fr/' : `https://iama.fr/${l}/`);
