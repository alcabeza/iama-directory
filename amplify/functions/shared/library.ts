import { GetObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Who } from './listing';

// Bibliothèque des instructeurs : livres d'IAMA réservés aux AAI vérifiés (groupe « aai ») et à l'administrateur.
// Les PDF sont dans un compartiment privé ; le navigateur ne reçoit qu'un lien signé de courte durée.
const s3 = new S3Client({});
const BUCKET = process.env.LIBRARY_BUCKET ?? '';
const LINK_SECONDS = 300;

type Lang = 'fr' | 'en' | 'pt' | 'es' | 'it';
type Item = { id: string; files: Partial<Record<Lang, { key: string; pages: number }>> };

// Clés dans le compartiment de la bibliothèque (déposées depuis livres/personnalisees/ du bucket de travail)
const ITEMS: Item[] = [
  {
    id: 'limited',
    files: {
      fr: { key: 'limited/FR/Simulations_avant-ventes_gagnantes_Edition_limitee_CC-BY-NC-ND.pdf', pages: 248 },
      en: { key: 'limited/EN/Winning_Pre-Sales_Simulations_Limited_Edition_CC.pdf', pages: 240 },
      pt: { key: 'limited/PT-BR/Simulacoes_de_pre-venda_vencedoras_Edicao_limitada_CC-BY-NC-ND.pdf', pages: 248 },
      es: { key: 'limited/ES/Simulaciones_de_preventa_ganadoras_Edicion_limitada_CC-BY-NC-ND.pdf', pages: 248 },
      it: { key: 'limited/IT/Simulazioni_di_prevendita_vincenti_Edizione_limitata_CC-BY-NC-ND.pdf', pages: 248 },
    },
  },
];

// Ouverture aux AAI en janvier 2027 ; l'administrateur y a accès avant, pour tester.
const OPENS = Date.parse('2027-01-01T00:00:00+01:00');

function allowed(who: Who) {
  const g = who.groups ?? [];
  const admin = g.includes('directory-admin');
  if (!who.sub || !(g.includes('aai') || admin)) throw new Error('Unauthorized');
  if (!admin && Date.now() < OPENS) throw new Error('Library opens in January 2027');
}

/** Liste des livres disponibles, avec la taille de chaque fichier (une langue absente du compartiment n'est pas proposée). */
export async function library(who: Who) {
  allowed(who);
  const items = await Promise.all(ITEMS.map(async (it) => {
    const files: Record<string, { pages: number; size: number }> = {};
    await Promise.all(Object.entries(it.files).map(async ([lang, f]) => {
      try {
        const h = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: f!.key }));
        files[lang] = { pages: f!.pages, size: h.ContentLength ?? 0 };
      } catch { /* fichier pas encore déposé */ }
    }));
    return { id: it.id, files };
  }));
  return { items };
}

/** Lien de téléchargement signé, valable cinq minutes. */
export async function libraryLink(who: Who, id: string, lang: string) {
  allowed(who);
  const f = ITEMS.find((x) => x.id === id)?.files[lang as Lang];
  if (!f) throw new Error('Not found');
  const name = f.key.split('/').pop()!;
  const url = await getSignedUrl(s3, new GetObjectCommand({
    Bucket: BUCKET,
    Key: f.key,
    ResponseContentDisposition: `attachment; filename="${name}"`,
    ResponseContentType: 'application/pdf',
  }), { expiresIn: LINK_SECONDS });
  console.log(JSON.stringify({ event: 'library-download', sub: who.sub, item: id, lang }));
  return { url };
}
