import { useEffect, useState } from 'react';
import { fetchUserAttributes, getCurrentUser, signOut } from 'aws-amplify/auth';
import { AuthGate } from './AuthGate';
import { Header } from './Header';
import { Footer } from './Footer';
import { GuideLink } from './GuideLink';
import { guideUrl } from './docs';
import { MoonIcon, SunIcon } from './Icons';
import { applyTheme, resolveTheme, saveLang, saveTheme, storedLang, storedTheme, type Theme } from './prefs';
import { htmlLang, LANGS, type Lang } from './i18n';
import { texts } from './texts';
import { client, groups, parseJson } from './client';
import { isAmazonEmail } from './catalog';
import DirectoryPage from './pages/DirectoryPage';
import Register from './pages/Register';
import MyListingPage from './pages/MyListingPage';
import Admin from './pages/Admin';
import ListingPage from './pages/ListingPage';
import VoicePage, { VoiceCharter } from './pages/VoicePage';
import LibraryPage, { libraryNav, libraryOpen } from './pages/LibraryPage';
import ReaderPage from './pages/ReaderPage';
import InvitePage from './pages/InvitePage';
import { L } from './i18n';
import { voiceTexts } from './voiceTexts';

// voice.iama.fr : même application, ouverte directement sur Voice of AAI
const VOICE_HOST = /^voice\./.test(window.location.hostname);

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
  // Lecteur certifié sans fiche d'annuaire : on lui montre l'espace lecteur au lieu de « Ma fiche »
  const [isReader, setIsReader] = useState(false);
  const t = texts[lang];

  useEffect(() => { saveLang(lang); document.documentElement.lang = htmlLang(lang); }, [lang]);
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
  useEffect(() => {
    if (!session || session.groups.includes('aai') || session.groups.includes('directory-admin')) { setIsReader(false); return; }
    client.queries.getMyReader().then((r) => setIsReader(!!parseJson(r.data)), () => setIsReader(false));
  }, [session?.email, session?.groups.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  // Titre de l'onglet : Voice of AAI sur voice.iama.fr et dans la rubrique Voice
  useEffect(() => {
    const r = window.location.hash.replace(/^#/, '').split('?')[0] || '/';
    document.title = VOICE_HOST || r.startsWith('/voice') ? 'Voice of AAI · IAMA' : 'iama Directory · IAMA';
  }, [hash]);

  if (session === undefined) return null;

  const raw = hash.replace(/^#/, '').split('?')[0] || '/';
  const route = VOICE_HOST && raw === '/' ? '/voice' : raw;
  const needsAuth = route === '/login' || route === '/readers/login' || route === '/me' || route === '/admin' || (route === '/library' && libraryOpen());

  // Connexion : module commun d'iama.fr ; une fois connecté, retour vers la page demandée
  if (needsAuth && !session) {
    return (
      <>
        <AuthGate>
          {() => <AfterLogin onDone={() => { if (route === '/login') window.location.hash = VOICE_HOST ? '#/voice' : '#/me'; else if (route === '/readers/login') window.location.hash = '#/readers'; loadSession(true); }} />}
        </AuthGate>
        <Footer voice={VOICE_HOST} />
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
        title={VOICE_HOST || route.startsWith('/voice') ? voiceTexts[lang].name : t.space}
        right={
          <>
            <nav className="dir-nav" aria-label={t.app}>
              {nav(VOICE_HOST ? '/directory' : '/', t.directory)}
              {nav('/voice', voiceTexts[lang].nav)}
              {session && !amazonOnly && !isReader && nav('/me', t.myListing)}
              {session && isReader && nav('/readers', L(lang, { fr: 'Espace lecteur', en: 'Reader area', pt: 'Espaço do leitor', es: 'Espacio de lector', it: 'Spazio lettore' }))}
              {session && (((session.groups.includes('aai') || session.groups.includes('readers') || session.groups.includes('trainees')) && libraryOpen()) || isAdmin) && nav('/library', libraryNav(lang))}
              {isAdmin && nav('/admin', t.admin)}
            </nav>
            <div className="lang-switch" role="group" aria-label={t.langLabel}>
              {LANGS.map((l) => (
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
      {route === '/voice/charter' ? (
        <VoiceCharter lang={lang} />
      ) : route === '/voice' || route.startsWith('/voice/') ? (
        <VoicePage key={route} lang={lang} session={session ?? null} postId={route.startsWith('/voice/') ? decodeURIComponent(route.slice(7)) : undefined} />
      ) : route.startsWith('/aai/') ? (
        <ListingPage slug={decodeURIComponent(route.slice(5))} t={t} lang={lang} session={session ?? null} />
      ) : route === '/register' ? (
        <Register t={t} lang={lang} />
      ) : route.startsWith('/invite/') ? (
        <InvitePage token={decodeURIComponent(route.slice(8))} lang={lang} session={session ?? null} onGroups={() => loadSession(true)} />
      ) : route === '/readers' || route === '/readers/login' || (route === '/me' && session && isReader) ? (
        <ReaderPage lang={lang} session={session ?? null} onGroups={() => loadSession(true)} />
      ) : route === '/me' && session ? (
        <MyListingPage t={t} lang={lang} onGroups={() => loadSession(true)} />
      ) : route === '/library' && (session || !libraryOpen()) ? (
        <LibraryPage lang={lang} session={session ?? null} />
      ) : route === '/admin' && isAdmin ? (
        <Admin t={t} lang={lang} />
      ) : (
        <DirectoryPage t={t} lang={lang} session={session ?? null} />
      )}
      <Footer voice={route === '/voice' || route.startsWith('/voice/')} />
    </>
  );
}
