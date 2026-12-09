import { useEffect, useState, type ReactNode } from 'react';

// Langue de l'interface (attribut lang de la page, tenu à jour par l'application)
function useUiLang(): 'fr' | 'en' {
  const read = () => (document.documentElement.lang || '').toLowerCase().startsWith('en') ? 'en' : 'fr';
  const [lang, setLang] = useState<'fr' | 'en'>(read);
  useEffect(() => {
    const obs = new MutationObserver(() => setLang(read()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    setLang(read());
    return () => obs.disconnect();
  }, []);
  return lang;
}

// Retour à la page d'accueil d'iama.fr, dans la langue de l'interface
export function HomeLink() {
  const lang = useUiLang();
  const label = lang === 'en' ? 'Back to iama.fr' : 'Retour à iama.fr';
  return (
    <a className="icon-btn home-btn" href={lang === 'en' ? 'https://iama.fr/en/' : 'https://iama.fr/'} title={label} aria-label={label}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
      </svg>
    </a>
  );
}

// Bandeau commun, même charte que l'espace auteur IAMA
export function Header({ title, right }: { title: ReactNode; right?: ReactNode }) {
  const lang = useUiLang();
  return (
    <header className="appbar">
      <div className="brand">
        <a className="logo logo-home" href={lang === 'en' ? 'https://iama.fr/en/' : 'https://iama.fr/'} title="iama.fr">IA<span>MA</span>.</a> {title}
      </div>
      <div className="appbar-right"><HomeLink />{right}</div>
    </header>
  );
}
