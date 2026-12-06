import { useEffect, useState } from 'react';
import { fetchUserAttributes, getCurrentUser, signOut } from 'aws-amplify/auth';
import { AuthGate } from './AuthGate';
import { Header } from './Header';
import { Footer } from './Footer';
import { GuideLink } from './GuideLink';
import { guideUrl } from './docs';
import { MoonIcon, SunIcon } from './Icons';
import { applyTheme, resolveTheme, saveLang, saveTheme, storedLang, storedTheme, type Theme } from './prefs';
import type { Lang } from './i18n';
import { texts } from './texts';
import { groups } from './client';
import { isAmazonEmail } from './catalog';
import DirectoryPage from './pages/DirectoryPage';
import Register from './pages/Register';
import MyListingPage from './pages/MyListingPage';
import Admin from './pages/Admin';
import ListingPage from './pages/ListingPage';

function useHash() {
  const [hash, setHash] = useState(window.location.hash || '#/');
  useEffect(() => {
    const on = () => setHash(window.location.hash || '#/');
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

// Rendu par le module de connexion une fois l'utilisateur authentifié
function AfterLogin({ onDone }: { onDone: () => void }) {
  useEffect(() => { onDone(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export type Session = { email: string; groups: string[] } | null;

export default function App() {
  const hash = useHash();
  const [lang, setLang] = useState<Lang>(storedLang);
  const [theme, setTheme] = useState<Theme>(storedTheme);
  const [session, setSession] = useState<Session | undefined>(undefined);
  const t = texts[lang];

  useEffect(() => { saveLang(lang); document.documentElement.lang = lang; }, [lang]);
  useEffect(() => {
    saveTheme(theme);
    applyTheme(theme);
  }, [theme]);

  const loadSession = async (force = false) => {
    try {
      await getCurrentUser();
      const attrs = await fetchUserAttributes();
      setSession({ email: attrs.email ?? '', groups: await groups(force) });
    } catch {
      setSession(null);
    }
  };
  useEffect(() => { loadSession(); }, [hash]);

  if (session === undefined) return null;

  const route = hash.replace(/^#/, '').split('?')[0] || '/';
  const needsAuth = route === '/login' || route === '/me' || route === '/admin';

  // Connexion : module commun d'iama.fr ; une fois connecté, retour vers la page demandée
  if (needsAuth && !session) {
    return (
      <>
        <AuthGate>
          {() => <AfterLogin onDone={() => { if (route === '/login') window.location.hash = '#/me'; loadSession(true); }} />}
        </AuthGate>
        <Footer />
      </>
    );
  }

  const dark = resolveTheme(theme) === 'dark';
  const isAdmin = !!session?.groups.includes('directory-admin');
  const amazonOnly = !!session && isAmazonEmail(session.email) && !session.groups.includes('aai') && !isAdmin;
  const nav = (to: string, label: string) => (
    <a href={`#${to}`} className={route === to ? 'on' : ''} aria-current={route === to ? 'page' : undefined}>{label}</a>
  );

  return (
    <>
      <Header
        title={t.space}
        right={
          <>
            <nav className="dir-nav" aria-label={t.app}>
              {nav('/', t.directory)}
              {session && !amazonOnly && nav('/me', t.myListing)}
              {isAdmin && nav('/admin', t.admin)}
            </nav>
            <div className="lang-switch" role="group" aria-label={t.langLabel}>
              {(['fr', 'en'] as Lang[]).map((l) => (
                <button key={l} className={lang === l ? 'on' : ''} aria-pressed={lang === l} onClick={() => setLang(l)}>{l.toUpperCase()}</button>
              ))}
            </div>
            <button className="icon-btn" aria-label={dark ? t.toLight : t.toDark} title={dark ? t.toLight : t.toDark} onClick={() => setTheme(dark ? 'light' : 'dark')}>
              {dark ? <SunIcon /> : <MoonIcon />}
            </button>
            {session ? (
              <>
                <GuideLink href={guideUrl(lang)} label={t.guide} />
                <span className="who">{session.email}</span>
                <button className="btn link light" onClick={async () => { await signOut(); setSession(null); window.location.hash = '#/'; }}>{t.signOut}</button>
              </>
            ) : (
              <>
                <a href="#/register">{t.register}</a>
                <a href="#/login">{t.signIn}</a>
              </>
            )}
          </>
        }
      />
      {route.startsWith('/aai/') ? (
        <ListingPage slug={decodeURIComponent(route.slice(5))} t={t} lang={lang} session={session ?? null} />
      ) : route === '/register' ? (
        <Register t={t} lang={lang} />
      ) : route === '/me' && session ? (
        <MyListingPage t={t} lang={lang} onGroups={() => loadSession(true)} />
      ) : route === '/admin' && isAdmin ? (
        <Admin t={t} lang={lang} />
      ) : (
        <DirectoryPage t={t} lang={lang} session={session ?? null} />
      )}
      <Footer />
    </>
  );
}
