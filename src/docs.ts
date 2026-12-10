import type { Lang } from './i18n';

// Guide utilisateur (PDF) : bucket S3 de documentation iama.fr, diffusé par CloudFront
export const DOCS_BASE = 'https://d3ulknhm60dsva.cloudfront.net';
// Guide pt-BR à venir : le guide anglais en attendant.
export const guideUrl = (lang: Lang) => `${DOCS_BASE}/guides/iama-directory-${lang === 'pt' ? 'en' : lang}.pdf`;
