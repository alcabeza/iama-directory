import { parseLang, type Lang } from './i18n';
import { useEffect, useState } from 'react';

// Langue courante de la page (posée sur <html lang>)
function usePageLang() {
  const [lang, setLang] = useState<Lang>(parseLang(document.documentElement.lang));
  useEffect(() => {
    const obs = new MutationObserver(() => setLang(parseLang(document.documentElement.lang)));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    setLang(parseLang(document.documentElement.lang));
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
  es: {
    independent: 'Sitio personal e independiente, no afiliado a Amazon Web Services. AWS es una marca registrada de Amazon.com, Inc. o de sus afiliadas. Las opiniones expresadas son del autor.',
    directory: 'Cada perfil lo publica el propio instructor, que es responsable de él. El estatus AAI mostrado proviene de su badge en Credly, verificado al registrarse y luego cada mes.',
    privacy: 'Datos: perfiles guardados con el consentimiento de cada instructor, mostrados según su configuración y que pueden modificarse o eliminarse en cualquier momento en "Mi perfil". La dirección del badge y el correo nunca se muestran. Ningún dato se vende ni se comparte.',
    legal: 'Aviso legal: IAMA · Alojamiento: Amazon Web Services EMEA SARL (AWS Amplify, Región de París).',
    rights: `© ${YEAR} IAMA.`,
  },
  it: {
    independent: 'Sito personale e indipendente, non affiliato ad Amazon Web Services. AWS è un marchio di Amazon.com, Inc. o delle sue affiliate. Le opinioni espresse sono dell’autore.',
    directory: 'Ogni profilo è pubblicato dall’istruttore stesso, che ne è responsabile. Lo stato AAI mostrato deriva dal suo badge su Credly, verificato alla registrazione e poi ogni mese.',
    privacy: 'Dati: profili conservati con il consenso di ciascun istruttore, mostrati secondo le sue impostazioni e modificabili o eliminabili in qualsiasi momento da "Il mio profilo". L’indirizzo del badge e l’e-mail non vengono mai mostrati. Nessun dato viene venduto o condiviso.',
    legal: 'Note legali: IAMA · Hosting: Amazon Web Services EMEA SARL (AWS Amplify, Regione di Parigi).',
    rights: `© ${YEAR} IAMA.`,
  },
};

// Voice of AAI (voice.iama.fr et #/voice) : des posts, pas des fiches
const VOICE = {
  fr: {
    directory: 'Chaque post est publié, signé ou anonyme, par un instructeur dont le badge AAI est vérifié sur Credly, et sous sa responsabilité. Tout lecteur peut signaler un post ; la modération suit la charte de Voice of AAI.',
    privacy: 'Données : l’identité de l’auteur d’un post anonyme est conservée chiffrée et n’est jamais affichée. Chaque auteur peut supprimer ses posts à tout moment. Aucune donnée n’est vendue ni partagée.',
  },
  en: {
    directory: 'Each post is published, signed or anonymous, by an instructor whose AAI badge is verified on Credly, under their own responsibility. Any reader can report a post; moderation follows the Voice of AAI charter.',
    privacy: 'Data: the identity of an anonymous post’s author is stored encrypted and never shown. Authors can delete their posts at any time. No data is sold or shared.',
  },
  pt: {
    directory: 'Cada post é publicado, assinado ou anônimo, por um instrutor cujo badge AAI é verificado no Credly, sob sua própria responsabilidade. Qualquer leitor pode denunciar um post; a moderação segue a carta do Voice of AAI.',
    privacy: 'Dados: a identidade do autor de um post anônimo é armazenada criptografada e nunca é exibida. Cada autor pode excluir seus posts a qualquer momento. Nenhum dado é vendido ou compartilhado.',
  },
  es: {
    directory: 'Cada post lo publica, firmado o anónimo, un instructor cuyo badge AAI está verificado en Credly, bajo su propia responsabilidad. Cualquier lector puede reportar un post; la moderación sigue la carta de Voice of AAI.',
    privacy: 'Datos: la identidad del autor de un post anónimo se guarda cifrada y nunca se muestra. Cada autor puede eliminar sus posts en cualquier momento. Ningún dato se vende ni se comparte.',
  },
  it: {
    directory: 'Ogni post è pubblicato, firmato o anonimo, da un istruttore il cui badge AAI è verificato su Credly, sotto la propria responsabilità. Qualsiasi lettore può segnalare un post; la moderazione segue la carta di Voice of AAI.',
    privacy: 'Dati: l’identità dell’autore di un post anonimo è conservata cifrata e non viene mai mostrata. Ogni autore può eliminare i propri post in qualsiasi momento. Nessun dato viene venduto o condiviso.',
  },
};

export function Footer({ voice = false }: { voice?: boolean }) {
  const lang = usePageLang();
  const t = voice ? { ...TEXT[lang], ...VOICE[lang] } : TEXT[lang];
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
