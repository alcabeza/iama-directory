import { useEffect, useState } from 'react';
import { client, errText, parseJson, publicClient, type Card } from '../client';
import type { Lang } from '../i18n';
import type { Texts } from '../texts';
import type { Session } from '../App';
import { CardView } from './CardView';
import { isAmazonEmail } from '../catalog';
import { downloadPublicCard } from '../vcard';

// Fiche seule, à l'adresse #/aai/<slug> : ce que voit ce lecteur (visiteur ou AAI connecté)
export default function ListingPage({ slug, t, lang, session }: { slug: string; t: Texts; lang: Lang; session: Session }) {
  const peer = !!session && (session.groups.includes('aai') || session.groups.includes('directory-admin') || isAmazonEmail(session.email));
  const [card, setCard] = useState<Card | null | undefined>(undefined);
  const [peersOnly, setPeersOnly] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      const r = peer ? await client.queries.peerListing({ slug }) : await publicClient.queries.publicListing({ slug });
      if (r.errors?.length) throw new Error(r.errors[0].message);
      const d = parseJson(r.data);
      if (d?.peersOnly) { setPeersOnly(true); setCard(null); } else setCard(d ?? null);
    })().catch((e) => { setError(errText(e) || t.error); setCard(null); });
  }, [slug, peer]); // eslint-disable-line react-hooks/exhaustive-deps
  // Lien direct …/#/aai/<slug>?card=1 : télécharge la carte de visite publique
  useEffect(() => {
    if (card?.hasPublicCard && /[?&]card=1\b/.test(window.location.hash)) downloadPublicCard(slug);
  }, [card]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <main className="page narrow">
      <p className="small"><a href="#/">← {t.directory}</a></p>
      {card === undefined && <p className="muted">{t.loading}</p>}
      {error && <p className="error">{error}</p>}
      {peersOnly && (
        <div className="card">
          <p>{t.listingPeersOnly}</p>
          <a className="btn" href="#/login">{t.signIn}</a>
        </div>
      )}
      {card === null && !peersOnly && !error && <p className="muted">{t.listingNotFound}</p>}
      {card && <div className="listing-solo"><CardView c={card} t={t} lang={lang} peerView={peer} /></div>}
    </main>
  );
}
