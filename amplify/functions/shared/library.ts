import { GetObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ScanCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, type Who } from './listing';
import { nominativeLink } from './copies';

// Bibliothèque : livres d'IAMA.
// - Édition limitée (licence CC) : AAI vérifiés seulement (groupe « aai »), le 1er janvier 2027, cinq langues.
// - Volumes 1 et 2 et complément : lecteurs certifiés vérifiés (groupe « readers ») et AAI, en exemplaire nominatif,
//   ouverts langue par langue selon la feuille de route (iama.fr/a-propos) ; le complément sort avec le volume 1.
// L'administrateur voit tout avant les dates d'ouverture, pour tester. Le navigateur ne reçoit que des liens signés de cinq minutes.
const s3 = new S3Client({});
const BUCKET = process.env.LIBRARY_BUCKET ?? '';
const LINK_SECONDS = 300;

type Lang = 'fr' | 'en' | 'pt' | 'es' | 'it';
type File = { key: string; pages: number; name?: string };
// Date d'ouverture par langue (null = administrateur seulement, date pas encore fixée)
type Opens = Partial<Record<Lang, number | null>>;
type Item = { id: string; nominative: boolean; groups: string[]; opens: Opens; files: Partial<Record<Lang, File>> };

const AAI = 'aai', READERS = 'readers', TRAINEES = 'trainees', ADMIN = 'directory-admin';
// Minuit, heure de Paris (heure d'hiver jusqu'au dernier dimanche de mars, heure d'été jusqu'au dernier dimanche d'octobre).
const day = (d: string) => { const m = Number(d.slice(5, 7)); return Date.parse(`${d}T00:00:00${m >= 4 && m <= 10 ? '+02:00' : '+01:00'}`); };
// Feuille de route (iama.fr/a-propos) : printemps = 1er mars, juin = 1er juin, septembre = 1er septembre 2027.
const LIMITED_OPEN = day('2027-01-01');
const MARCH = day('2027-03-01'), JUNE = day('2027-06-01'), SEPTEMBER = day('2027-09-01');
// Volume 1 + complément : FR/EN 1er mars ; PT-BR/ES/IT 1er juin ; arabe septembre 2027 (à traduire).
const VOL1_OPEN: Opens = { fr: MARCH, en: MARCH, pt: JUNE, es: JUNE, it: JUNE };
// Volume 2 : FR/EN 1er juin ; PT-BR/ES/IT 1er septembre (à traduire) ; arabe novembre 2027 (à traduire).
const VOL2_OPEN: Opens = { fr: JUNE, en: JUNE, pt: SEPTEMBER, es: SEPTEMBER, it: SEPTEMBER };

const ITEMS: Item[] = [
  {
    id: 'limited', nominative: false, groups: [AAI], opens: { fr: LIMITED_OPEN, en: LIMITED_OPEN, pt: LIMITED_OPEN, es: LIMITED_OPEN, it: LIMITED_OPEN },
    files: {
      fr: { key: 'limited/FR/Simulations_avant-ventes_gagnantes_Edition_limitee_CC-BY-NC-ND.pdf', pages: 248 },
      en: { key: 'limited/EN/Winning_Pre-Sales_Simulations_Limited_Edition_CC.pdf', pages: 240 },
      pt: { key: 'limited/PT-BR/Simulacoes_de_pre-venda_vencedoras_Edicao_limitada_CC-BY-NC-ND.pdf', pages: 248 },
      es: { key: 'limited/ES/Simulaciones_de_preventa_ganadoras_Edicion_limitada_CC-BY-NC-ND.pdf', pages: 248 },
      it: { key: 'limited/IT/Simulazioni_di_prevendita_vincenti_Edizione_limitata_CC-BY-NC-ND.pdf', pages: 248 },
    },
  },
  {
    id: 'vol1', nominative: true, groups: [READERS, AAI], opens: VOL1_OPEN,
    files: {
      fr: { key: 'masters/FR/vol1.pdf', pages: 530, name: 'Simulations_avant-ventes_gagnantes_Volume_1' },
      en: { key: 'masters/EN/vol1.pdf', pages: 508, name: 'Winning_Pre-Sales_Simulations_Volume_1' },
      pt: { key: 'masters/PT-BR/vol1.pdf', pages: 536, name: 'Simulacoes_de_pre-venda_vencedoras_Volume_1' },
      es: { key: 'masters/ES/vol1.pdf', pages: 538, name: 'Simulaciones_de_preventa_ganadoras_Volumen_1' },
      it: { key: 'masters/IT/vol1.pdf', pages: 532, name: 'Simulazioni_di_prevendita_vincenti_Volume_1' },
    },
  },
  {
    id: 'vol2', nominative: true, groups: [READERS, AAI], opens: VOL2_OPEN,
    files: {
      fr: { key: 'masters/FR/vol2.pdf', pages: 506, name: 'Simulations_avant-ventes_gagnantes_Volume_2' },
      en: { key: 'masters/EN/vol2.pdf', pages: 484, name: 'Winning_Pre-Sales_Simulations_Volume_2' },
      pt: { key: 'masters/PT-BR/vol2.pdf', pages: 508, name: 'Simulacoes_de_pre-venda_vencedoras_Volume_2' },
      es: { key: 'masters/ES/vol2.pdf', pages: 508, name: 'Simulaciones_de_preventa_ganadoras_Volumen_2' },
      it: { key: 'masters/IT/vol2.pdf', pages: 494, name: 'Simulazioni_di_prevendita_vincenti_Volume_2' },
    },
  },
  {
    id: 'annex', nominative: true, groups: [READERS, AAI], opens: VOL1_OPEN,
    files: {
      fr: { key: 'masters/FR/annex.pdf', pages: 50, name: 'Creer_ses_propres_simulations' },
      en: { key: 'masters/EN/annex.pdf', pages: 50, name: 'Create_Your_Own_Simulations' },
      pt: { key: 'masters/PT-BR/annex.pdf', pages: 50, name: 'Criar_as_proprias_simulacoes' },
      es: { key: 'masters/ES/annex.pdf', pages: 50, name: 'Crear_sus_propias_simulaciones' },
      it: { key: 'masters/IT/annex.pdf', pages: 50, name: 'Creare_le_proprie_simulazioni' },
    },
  },
];

const isAdmin = (who: Who) => (who.groups ?? []).includes(ADMIN);
/** Stagiaires invités par un instructeur : seulement les livres de leur session (lus sur leur fiche lecteur). */
async function traineeItems(who: Who): Promise<string[]> {
  if (!(who.groups ?? []).includes(TRAINEES) || !process.env.TABLE_READER) return [];
  const r = await ddb.send(new ScanCommand({ TableName: process.env.TABLE_READER, FilterExpression: '#o = :o', ExpressionAttributeNames: { '#o': 'owner' }, ExpressionAttributeValues: { ':o': who.sub } }));
  let items = r.Items ?? []; let start = r.LastEvaluatedKey;
  while (!items.length && start) {
    const n = await ddb.send(new ScanCommand({ TableName: process.env.TABLE_READER, ExclusiveStartKey: start, FilterExpression: '#o = :o', ExpressionAttributeNames: { '#o': 'owner' }, ExpressionAttributeValues: { ':o': who.sub } }));
    items = n.Items ?? []; start = n.LastEvaluatedKey;
  }
  return (items[0]?.allowedItems as string[]) ?? [];
}
const langOpen = (who: Who, it: Item, lang: string) => {
  if (isAdmin(who)) return true;
  const o = it.opens[lang as Lang];
  return o != null && Date.now() >= o;
};
const canSee = (who: Who, it: Item, invited: string[] = []) => {
  if (!who.sub) return false;
  if (isAdmin(who)) return true;
  const g = who.groups ?? [];
  const member = it.groups.some((x) => g.includes(x)) || (it.nominative && invited.includes(it.id));
  return member && Object.keys(it.files).some((l) => langOpen(who, it, l));
};

/** Livres visibles par l'utilisateur, avec les langues disponibles (une langue absente du compartiment n'est pas proposée). */
export async function library(who: Who) {
  if (!who.sub) throw new Error('Unauthorized');
  const invited = await traineeItems(who);
  const visible = ITEMS.filter((it) => canSee(who, it, invited));
  const items = await Promise.all(visible.map(async (it) => {
    const files: Record<string, { pages: number; size: number }> = {};
    await Promise.all(Object.entries(it.files).filter(([lang]) => langOpen(who, it, lang)).map(async ([lang, f]) => {
      try {
        const h = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: f!.key }));
        files[lang] = { pages: f!.pages, size: h.ContentLength ?? 0 };
      } catch { /* fichier pas encore déposé */ }
    }));
    return { id: it.id, nominative: it.nominative, files };
  }));
  return { items, admin: isAdmin(who) };
}

/** Nom du destinataire d'un exemplaire nominatif : fiche lecteur, sinon fiche de l'annuaire, sinon e-mail. */
async function holderName(who: Who): Promise<string> {
  for (const table of [process.env.TABLE_READER, process.env.TABLE_LISTING]) {
    if (!table) continue;
    const r = await ddb.send(new ScanCommand({ TableName: table, FilterExpression: '#o = :o', ExpressionAttributeNames: { '#o': 'owner' }, ExpressionAttributeValues: { ':o': who.sub } }));
    let items = r.Items ?? [];
    let start = r.LastEvaluatedKey;
    while (!items.length && start) {
      const n = await ddb.send(new ScanCommand({ TableName: table, ExclusiveStartKey: start, FilterExpression: '#o = :o', ExpressionAttributeNames: { '#o': 'owner' }, ExpressionAttributeValues: { ':o': who.sub } }));
      items = n.Items ?? []; start = n.LastEvaluatedKey;
    }
    const name = items[0]?.displayName;
    if (name) return String(name);
  }
  return String(who.claims?.email ?? 'IAMA');
}

/** Lien de téléchargement : direct pour l'édition limitée, exemplaire nominatif (fabriqué en arrière-plan) pour les volumes. */
export async function libraryLink(who: Who, id: string, lang: string) {
  const it = ITEMS.find((x) => x.id === id);
  if (!it || !canSee(who, it, await traineeItems(who))) throw new Error('Unauthorized');
  const f = it.files[lang as Lang];
  if (!f) throw new Error('Not found');
  if (!langOpen(who, it, lang)) throw new Error('Unauthorized');
  if (it.nominative) {
    return nominativeLink({
      owner: who.sub!, name: await holderName(who), email: String(who.claims?.email ?? ''), item: id, lang, masterKey: f.key, baseName: f.name ?? id,
    });
  }
  const name = f.key.split('/').pop()!;
  const url = await getSignedUrl(s3, new GetObjectCommand({
    Bucket: BUCKET, Key: f.key, ResponseContentDisposition: `attachment; filename="${name}"`, ResponseContentType: 'application/pdf',
  }), { expiresIn: LINK_SECONDS });
  console.log(JSON.stringify({ event: 'library-download', sub: who.sub, item: id, lang }));
  return { ready: true, url };
}
