import { useEffect, useState } from 'react';

// Langue courante de la page (posée sur <html lang>)
function usePageLang() {
  const [lang, setLang] = useState<'fr' | 'en' | 'pt'>((() => { const v = (document.documentElement.lang || '').toLowerCase(); return v.startsWith('en') ? 'en' : v.startsWith('pt') ? 'pt' : 'fr'; })());
  useEffect(() => {
    const obs = new MutationObserver(() => setLang((() => { const v = (document.documentElement.lang || '').toLowerCase(); return v.startsWith('en') ? 'en' : v.startsWith('pt') ? 'pt' : 'fr'; })()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    setLang((() => { const v = (document.documentElement.lang || '').toLowerCase(); return v.startsWith('en') ? 'en' : v.startsWith('pt') ? 'pt' : 'fr'; })());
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
  pt: {
    independent: 'Site pessoal e independente, não afiliado à Amazon Web Services. AWS é uma marca registrada da Amazon.com, Inc. ou de suas afiliadas. As opiniões expressas são do autor.',
    directory: 'Cada perfil é publicado pelo próprio instrutor, que é responsável por ele. O status AAI exibido vem do seu badge no Credly, verificado no cadastro e depois todo mês.',
    privacy: 'Dados: perfis armazenados com o consentimento de cada instrutor, exibidos conforme as suas configurações e que podem ser alterados ou excluídos a qualquer momento em "Meu perfil". O endereço do badge e o e-mail nunca são exibidos. Nenhum dado é vendido ou compartilhado.',
    legal: 'Aviso legal: IAMA · Hospedagem: Amazon Web Services EMEA SARL (AWS Amplify, Região de Paris).',
    rights: `© ${YEAR} IAMA.`,
  },
};

export function Footer() {
  const t = TEXT[usePageLang()];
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
