import { useEffect, useMemo, useState } from 'react';
import { client, errText, parseJson, publicClient, type Card } from '../client';
import { DOMAINS, domainLabel, LANGUAGE_NAMES, OPEN_TO, hasSchedule, isAmazonEmail } from '../catalog';
import type { Lang } from '../i18n';
import { countryName, type Texts } from '../texts';
import type { Session } from '../App';
import { CardView } from './CardView';
import { MapView } from './MapView';
// Logo en SVG intégré : le texte suit la couleur du thème (clair ou sombre)
import logoSvg from '../../public/directory-logo.svg?raw';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Annuaire : fiches publiques pour tous, annuaire complet pour les AAI vérifiés
export default function DirectoryPage({ t, lang, session }: { t: Texts; lang: Lang; session: Session }) {
  const peer = !!session && (session.groups.includes('aai') || session.groups.includes('directory-admin') || isAmazonEmail(session.email));
  const [cards, setCards] = useState<Card[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [country, setCountry] = useState('');
  const [language, setLanguage] = useState('');
  const [domain, setDomain] = useState('');
  const [course, setCourse] = useState('');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [mode, setMode] = useState('');
  const [openTo, setOpenTo] = useState('');
  const [view, setView] = useState<'list' | 'map'>('list');
  const [founders, setFounders] = useState<{ count: number; limit: number } | null>(null);
  useEffect(() => {
    publicClient.queries.founderStats().then((r) => { const v = parseJson(r.data) as { count: number; limit: number } | null; if (v?.limit) setFounders(v); }).catch(() => {});
  }, []);

  useEffect(() => {
    setCards(null);
    (async () => {
      const r = peer ? await client.queries.peerDirectory() : await publicClient.queries.publicDirectory();
      if (r.errors?.length) throw new Error(r.errors[0].message);
      setCards(((parseJson(r.data) as Card[]) ?? []).sort((a, b) => a.displayName.localeCompare(b.displayName, lang)));
    })().catch((e) => setError(errText(e) || t.error));
  }, [peer]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = cards ?? [];
  const countries = useMemo(() => [...new Set(list.map((c) => c.country))].sort((a, b) => countryName(a, lang).localeCompare(countryName(b, lang), lang)), [list, lang]);
  const languages = useMemo(() => [...new Set(list.flatMap((c) => c.languages ?? []))], [list]);
  const domains = useMemo(() => DOMAINS.filter((d) => list.some((c) => c.domains?.includes(d))), [list]);
  const courses = useMemo(() => [...new Set(list.flatMap((c) => c.courses ?? []))].sort((a, b) => a.localeCompare(b)), [list]);
  const shown = list.filter((c) =>
    (!q || norm(c.displayName).includes(norm(q))) &&
    (!country || c.country === country) &&
    (!language || c.languages?.includes(language)) &&
    (!domain || c.domains?.includes(domain)) &&
    (!course || c.courses?.includes(course)) &&
    (!onlyOpen || c.availability === 'open') &&
    (!openTo || c.openTo?.includes(openTo)) &&
    (!mode || (mode === 'offHours' ? hasSchedule(c.delivery, 'OffHours') : mode === 'weekends' ? hasSchedule(c.delivery, 'Weekends') : !!c.delivery?.[mode])));
  const filtered = !!(q || country || language || domain || course || onlyOpen || mode || openTo);
  const openToOptions = OPEN_TO.filter((o) => list.some((c) => c.openTo?.includes(o)));

  return (
    <main className="page">
      <section className="home-hero dir-hero">
        <span className="dir-logo" dangerouslySetInnerHTML={{ __html: logoSvg }} />
        <span className="home-eyebrow">{t.eyebrow}</span>
        <h1 className="title">{t.heroTitle}</h1>
        <p className="home-lead">{t.heroLead}</p>
        {founders && (
          <p className="founder-counter" role="status">
            <strong>★ {t.founderCounter(Math.min(founders.count, founders.limit), founders.limit)}</strong>
            <span className="founder-bar" aria-hidden="true"><span style={{ width: `${Math.min(100, (founders.count / founders.limit) * 100)}%` }} /></span>
            <span className="small">{t.founderLeft(Math.max(0, founders.limit - founders.count))}</span>
          </p>
        )}
        {!session && (
          <div className="dir-cta">
            <a className="btn" href="#/register">{t.register}</a>
            <a className="btn secondary" href="#/login">{t.signIn}</a>
          </div>
        )}
      </section>

      {session && !peer && <p className="ro-notice" role="status">{t.peerLocked} <a href="#/me">{t.myListing}</a></p>}

      <div className="dir-filters" role="search">
        <input type="search" placeholder={t.search} aria-label={t.search} value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label={t.allCountries} value={country} onChange={(e) => setCountry(e.target.value)}>
          <option value="">{t.allCountries}</option>
          {countries.map((c) => <option key={c} value={c}>{countryName(c, lang)}</option>)}
        </select>
        <select aria-label={t.allLanguages} value={language} onChange={(e) => setLanguage(e.target.value)}>
          <option value="">{t.allLanguages}</option>
          {languages.map((l) => <option key={l} value={l}>{LANGUAGE_NAMES[l]?.[lang] ?? l}</option>)}
        </select>
        <select aria-label={t.allDomains} value={domain} onChange={(e) => setDomain(e.target.value)}>
          <option value="">{t.allDomains}</option>
          {domains.map((d) => <option key={d} value={d}>{domainLabel(d, lang)}</option>)}
        </select>
        <select aria-label={t.allCourses} value={course} onChange={(e) => setCourse(e.target.value)}>
          <option value="">{t.allCourses}</option>
          {courses.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select aria-label={t.allModes} value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="">{t.allModes}</option>
          {(['vilt', 'ilt', 'iltAbroad', 'hybrid', 'offHours', 'weekends'] as const).map((k) => <option key={k} value={k}>{t.modeFilter[k]}</option>)}
        </select>
        {openToOptions.length > 0 && (
          <select aria-label={t.allOpenTo} value={openTo} onChange={(e) => setOpenTo(e.target.value)}>
            <option value="">{t.allOpenTo}</option>
            {openToOptions.map((o) => <option key={o} value={o}>{t.openTo[o]}</option>)}
          </select>
        )}
        <label className="open-filter"><input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} /> {t.onlyOpen}{list.some((c) => c.availability === 'open') ? ` (${list.filter((c) => c.availability === 'open').length})` : ''}</label>
        {filtered && <button className="btn link" onClick={() => { setQ(''); setCountry(''); setLanguage(''); setDomain(''); setCourse(''); setOnlyOpen(false); setMode(''); setOpenTo(''); }}>{t.reset}</button>}
      </div>

      {error && <p className="error">{error}</p>}
      {!cards && !error && <p className="muted">{t.loading}</p>}
      {cards && (
        <>
          <div className="dir-view-row">
            <p className="muted small">{peer ? t.peerCount(list.length) : t.publicCount(list.length)}{!peer && ` · ${t.peersNote}`}</p>
            <div className="lang-switch view-switch" role="group" aria-label={t.viewLabel}>
              <button className={view === 'list' ? 'on' : ''} aria-pressed={view === 'list'} onClick={() => setView('list')}>{t.viewList}</button>
              <button className={view === 'map' ? 'on' : ''} aria-pressed={view === 'map'} onClick={() => setView('map')}>{t.viewMap}</button>
            </div>
          </div>
          {view === 'map' && <MapView cards={shown} lang={lang} t={t} onPick={(c) => { setCountry(c); setView('list'); }} />}
          {shown.length === 0 && list.length > 0 && <p className="muted">{t.noResult}</p>}
          {view === 'list' && <div className="dir-grid">
            {shown.map((c) => <CardView key={c.id} c={c} t={t} lang={lang} peerView={peer} />)}
          </div>}
        </>
      )}
    </main>
  );
}
