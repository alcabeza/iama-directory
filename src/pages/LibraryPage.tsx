import { useEffect, useState } from 'react';
import { client, errText, parseJson } from '../client';
import { L, LANG_NAMES, type Lang } from '../i18n';
import type { Session } from '../App';

// Bibliothèque des instructeurs (#/library) : livres d'IAMA réservés aux AAI vérifiés.
// La liste et les liens de téléchargement viennent de la Lambda, qui contrôle le groupe « aai ».
type Files = Record<string, { pages: number; size: number }>;
const ORDER: Lang[] = ['fr', 'en', 'pt', 'es', 'it'];

// Ouverture de la bibliothèque aux AAI : janvier 2027 (l'administrateur y a accès avant, pour tester).
export const LIBRARY_OPENS = Date.parse('2027-01-01T00:00:00+01:00');
export const libraryOpen = () => Date.now() >= LIBRARY_OPENS;

export const libraryNav = (lang: Lang) => L(lang, { fr: 'Bibliothèque', en: 'Library', pt: 'Biblioteca', es: 'Biblioteca', it: 'Biblioteca' });

export default function LibraryPage({ lang, session }: { lang: Lang; session: Session | null }) {
  const admin = !!session?.groups.includes('directory-admin');
  const closed = !admin && !libraryOpen();
  const allowed = !closed && !!session && (session.groups.includes('aai') || admin);
  const [files, setFiles] = useState<Files | null | undefined>(undefined);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!allowed) return;
    (async () => {
      const r = await client.queries.library();
      if (r.errors?.length) throw new Error(r.errors[0].message);
      const d = parseJson(r.data);
      setFiles(d?.items?.find((x: { id: string }) => x.id === 'limited')?.files ?? {});
    })().catch((e) => { setError(errText(e) || 'Error'); setFiles(null); });
  }, [allowed]);

  const download = async (l: string) => {
    setBusy(l); setError('');
    try {
      const r = await client.queries.libraryLink({ item: 'limited', lang: l });
      if (r.errors?.length) throw new Error(r.errors[0].message);
      window.location.href = parseJson(r.data).url;
    } catch (e) { setError(errText(e) || 'Error'); }
    setBusy('');
  };

  const mb = (n: number) => `${(n / 1048576).toFixed(1).replace('.', lang === 'en' ? '.' : ',')} ${lang === 'en' ? 'MB' : 'Mo'}`;
  const T = {
    title: L(lang, { fr: 'Bibliothèque des instructeurs', en: 'Instructor library', pt: 'Biblioteca dos instrutores', es: 'Biblioteca de instructores', it: 'Biblioteca degli istruttori' }),
    lead: L(lang, {
      fr: "Les livres d'IAMA, offerts aux AWS Authorized Instructors dont le badge est vérifié.",
      en: 'IAMA books, offered to AWS Authorized Instructors with a verified badge.',
      pt: 'Os livros da IAMA, oferecidos aos AWS Authorized Instructors com badge verificado.',
      es: 'Los libros de IAMA, ofrecidos a los AWS Authorized Instructors con badge verificado.',
      it: 'I libri di IAMA, offerti agli AWS Authorized Instructors con badge verificato.',
    }),
    book: L(lang, { fr: 'Simulations d’avant-ventes gagnantes', en: 'Winning Pre-Sales Simulations', pt: 'Simulações de pré-venda vencedoras', es: 'Simulaciones de preventa ganadoras', it: 'Simulazioni di prevendita vincenti' }),
    edition: L(lang, { fr: 'Édition limitée · dix rendez-vous', en: 'Limited edition · ten meetings', pt: 'Edição limitada · dez reuniões', es: 'Edición limitada · diez reuniones', it: 'Edizione limitata · dieci incontri' }),
    desc: L(lang, {
      fr: "Dix rendez-vous d'avant-vente cloud restitués en entier, avec l'architecture AWS proposée pour chacun. Chaque langue a son héroïne : Camille, Emily, Camila, Lucía ou Giulia.",
      en: 'Ten cloud pre-sales meetings told in full, each with its proposed AWS architecture. Each language has its own heroine: Camille, Emily, Camila, Lucía or Giulia.',
      pt: 'Dez reuniões de pré-venda em nuvem reproduzidas na íntegra, cada uma com a arquitetura AWS proposta. Cada idioma tem sua heroína: Camille, Emily, Camila, Lucía ou Giulia.',
      es: 'Diez reuniones de preventa en la nube reproducidas íntegramente, cada una con la arquitectura AWS propuesta. Cada idioma tiene su heroína: Camille, Emily, Camila, Lucía o Giulia.',
      it: 'Dieci incontri di prevendita cloud riportati integralmente, ciascuno con l’architettura AWS proposta. Ogni lingua ha la sua eroina: Camille, Emily, Camila, Lucía o Giulia.',
    }),
    licence: L(lang, {
      fr: 'Licence CC BY-NC-ND 4.0 : vous pouvez la partager librement, sans modification ni usage commercial.',
      en: 'CC BY-NC-ND 4.0 license: you may share it freely, without modification or commercial use.',
      pt: 'Licença CC BY-NC-ND 4.0: você pode compartilhá-la livremente, sem modificações nem uso comercial.',
      es: 'Licencia CC BY-NC-ND 4.0: puede compartirla libremente, sin modificaciones ni uso comercial.',
      it: 'Licenza CC BY-NC-ND 4.0: può condividerla liberamente, senza modifiche né uso commerciale.',
    }),
    pages: (n: number) => L(lang, { fr: `${n} pages`, en: `${n} pages`, pt: `${n} páginas`, es: `${n} páginas`, it: `${n} pagine` }),
    get: L(lang, { fr: 'Télécharger', en: 'Download', pt: 'Baixar', es: 'Descargar', it: 'Scarica' }),
    soon: L(lang, {
      fr: "Au printemps 2027 : les volumes 1 et 2 et le complément « Créer ses propres simulations ». Vous pourrez aussi les offrir à vos stagiaires depuis cette page, par des liens d'invitation personnels.",
      en: 'In spring 2027: Volumes 1 and 2 and the companion “Create Your Own Simulations.” You will also be able to offer them to your trainees from this page, through personal invitation links.',
      pt: 'No segundo trimestre de 2027: os volumes 1 e 2 e o complemento “Crie suas próprias simulações”. Você também poderá oferecê-los aos seus alunos por esta página, com links de convite pessoais.',
      es: 'En el segundo trimestre de 2027: los volúmenes 1 y 2 y el complemento “Cree sus propias simulaciones”. También podrá ofrecerlos a sus participantes desde esta página, con enlaces de invitación personales.',
      it: 'Nella primavera 2027: i volumi 1 e 2 e il complemento “Crea le tue simulazioni”. Potrà anche offrirli ai suoi corsisti da questa pagina, con link di invito personali.',
    }),
    resource: L(lang, {
      fr: "Ces livres sont une ressource personnelle d'IAMA, indépendante d'AWS : ce ne sont pas des supports de cours officiels.",
      en: 'These books are a personal IAMA resource, independent of AWS: they are not official course material.',
      pt: 'Estes livros são um recurso pessoal da IAMA, independente da AWS: não são material oficial de curso.',
      es: 'Estos libros son un recurso personal de IAMA, independiente de AWS: no son material oficial de curso.',
      it: 'Questi libri sono una risorsa personale di IAMA, indipendente da AWS: non sono materiale ufficiale dei corsi.',
    }),
    denied: L(lang, {
      fr: 'La bibliothèque est réservée aux AAI dont le badge est vérifié. Créez ou complétez votre fiche pour faire vérifier votre badge Credly.',
      en: 'The library is for AAIs with a verified badge. Create or complete your listing to have your Credly badge checked.',
      pt: 'A biblioteca é reservada aos AAIs com badge verificado. Crie ou complete seu perfil para verificar seu badge Credly.',
      es: 'La biblioteca está reservada a los AAI con badge verificado. Cree o complete su ficha para verificar su badge de Credly.',
      it: 'La biblioteca è riservata agli AAI con badge verificato. Crei o completi la sua scheda per far verificare il suo badge Credly.',
    }),
    myListing: L(lang, { fr: 'Ma fiche', en: 'My listing', pt: 'Meu perfil', es: 'Mi ficha', it: 'La mia scheda' }),
    opensJan: L(lang, {
      fr: 'La bibliothèque ouvrira en janvier 2027. Vous pourrez alors y télécharger l’édition limitée, dans la langue de votre choix.',
      en: 'The library opens in January 2027. You will then be able to download the limited edition in the language of your choice.',
      pt: 'A biblioteca abrirá em janeiro de 2027. Você poderá então baixar a edição limitada no idioma de sua escolha.',
      es: 'La biblioteca abrirá en enero de 2027. Entonces podrá descargar la edición limitada en el idioma que prefiera.',
      it: 'La biblioteca aprirà a gennaio 2027. Potrà allora scaricare l’edizione limitata nella lingua che preferisce.',
    }),
    loading: L(lang, { fr: 'Chargement…', en: 'Loading…', pt: 'Carregando…', es: 'Cargando…', it: 'Caricamento…' }),
  };

  return (
    <main className="page narrow">
      <p className="eyebrow">{T.title}</p>
      <h1>{T.book}</h1>
      <p className="muted">{T.lead}</p>
      {closed ? (
        <div className="card"><p>{T.opensJan}</p></div>
      ) : !allowed ? (
        <div className="card">
          <p>{T.denied}</p>
          <a className="btn" href="#/me">{T.myListing}</a>
        </div>
      ) : (
        <>
          <div className="card">
            <h2 className="card-title">{T.edition}</h2>
            <p>{T.desc}</p>
            {files === undefined && <p className="muted">{T.loading}</p>}
            {files && (
              <ul className="library-files" style={{ listStyle: 'none', padding: 0, margin: '12px 0' }}>
                {ORDER.filter((l) => files[l]).map((l) => (
                  <li key={l} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderTop: '1px solid var(--field-line)' }}>
                    <span><strong>{LANG_NAMES[l]}</strong> <span className="small muted">· {T.pages(files[l].pages)} · {mb(files[l].size)}</span></span>
                    <button type="button" className="btn small" disabled={!!busy} onClick={() => download(l)}>{busy === l ? T.loading : T.get}</button>
                  </li>
                ))}
              </ul>
            )}
            <p className="small muted">{T.licence}</p>
          </div>
          <div className="card">
            <p className="small">{T.soon}</p>
          </div>
          {error && <p className="error">{error}</p>}
          <p className="small muted">{T.resource}</p>
        </>
      )}
    </main>
  );
}
