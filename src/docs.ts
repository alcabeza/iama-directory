import type { Lang } from './i18n';

// Guide utilisateur (PDF) : bucket S3 de documentation iama.fr, diffusé par CloudFront
export const DOCS_BASE = 'https://d3ulknhm60dsva.cloudfront.net';
export const guideUrl = (lang: Lang) => `${DOCS_BASE}/guides/iama-directory-${lang}.pdf`;
