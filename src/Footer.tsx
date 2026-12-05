import { useEffect, useState } from 'react';

// Langue courante de la page (posée sur <html lang>)
function usePageLang() {
  const [lang, setLang] = useState(document.documentElement.lang === 'en' ? 'en' : 'fr');
  useEffect(() => {
    const obs = new MutationObserver(() => setLang(document.documentElement.lang === 'en' ? 'en' : 'fr'));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    setLang(document.documentElement.lang === 'en' ? 'en' : 'fr');
    return () => obs.disconnect();
  }, []);
  return lang;
}

const YEAR = new Date().getFullYear();

// Mêmes avertissements que le reste d'iama.fr ; hébergeur propre à ce sous-domaine
const TEXT = {
  fr: {
    independent: 'Site personnel et indépendant, non affilié à Amazon Web Services. AWS est une marque d’Amazon.com, Inc. ou de ses filiales. Les opinions exprimées n’engagent que l’auteur.',
    directory: 'Chaque fiche est publiée par l’instructeur lui-même, qui en est responsable. Le statut AAI affiché provient de son badge Credly, vérifié à l’inscription puis chaque mois.',
    privacy: 'Données : fiches enregistrées avec le consentement de chaque instructeur, visibles selon ses réglages, modifiables et supprimables à tout moment depuis « Ma fiche ». L’adresse du badge et l’e-mail ne sont jamais affichés. Aucune donnée n’est vendue ni partagée.',
    legal: 'Mentions légales : IAMA · Hébergeur : Amazon Web Services EMEA SARL (AWS Amplify, région Paris).',
    rights: `© ${YEAR} IAMA.`,
  },
  en: {
    independent: 'Personal, independent site, not affiliated with Amazon Web Services. AWS is a trademark of Amazon.com, Inc. or its affiliates. Opinions expressed are the author’s own.',
    directory: 'Each listing is published by the instructor, who is responsible for it. The AAI status shown comes from their Credly badge, checked at sign-up and every month.',
    privacy: 'Data: listings are stored with each instructor’s consent, shown according to their settings, and can be changed or deleted at any time from “My listing”. Badge addresses and emails are never shown. No data is sold or shared.',
    legal: 'Legal notice: IAMA · Host: Amazon Web Services EMEA SARL (AWS Amplify, Paris Region).',
    rights: `© ${YEAR} IAMA.`,
  },
};

export function Footer() {
  const t = TEXT[usePageLang() as 'fr' | 'en'];
  return (
    <footer className="site-footer">
      <p>{t.independent}</p>
      <p>{t.directory}</p>
      <p>{t.privacy}</p>
      <p>{t.legal}</p>
      <p className="rights">{t.rights}</p>
    </footer>
  );
}
