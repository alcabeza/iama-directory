import { useState } from 'react';
import { errText, parseJson, publicClient } from '../client';
import { COUNTRIES, isAmazonEmail } from '../catalog';
import type { Lang } from '../i18n';
import { countryName, type Texts } from '../texts';

// Inscription d'un AAI sans compte iama.fr : badge vérifié, puis compte créé dans le pool partagé
export default function Register({ t, lang }: { t: Texts; lang: Lang }) {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [country, setCountry] = useState('FR');
  const [badgeUrl, setBadgeUrl] = useState('');
  const [company, setCompany] = useState(''); // champ piège, invisible
  const [consent, setConsent] = useState(false);
  const [responsible, setResponsible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const amazon = isAmazonEmail(email);
  const sorted = [...COUNTRIES].sort((a, b) => countryName(a, lang).localeCompare(countryName(b, lang), lang));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!consent || !responsible) return setError(t.reasons.consent);
    setBusy(true);
    try {
      const r = await publicClient.mutations.register({ input: JSON.stringify({ displayName, email, country, badgeUrl, company, lang, consent: true }) });
      if (r.errors?.length) throw new Error(r.errors[0].message);
      const out = parseJson(r.data) as { ok: boolean; reason?: string; created?: boolean; existing?: boolean; status?: string };
      if (!out.ok) setError(t.reasons[out.reason ?? ''] ?? t.error);
      else if (out.existing) setDone(t.regExists);
      else if (out.created) setDone(out.status === 'amazon' ? t.regAmazonDone : out.status === 'verified' ? t.regDone : t.regReview);
      else setDone(t.regDone);
    } catch (err) {
      setError(errText(err) || t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page narrow">
      <h1 className="title">{t.regTitle}</h1>
      <p className="subtitle">{t.regLead}</p>
      <p className="small">{t.regExisting} <a href="#/login">{t.regExistingAction}</a></p>
      {done ? (
        <div className="card" role="status">
          <p>{done}</p>
          <a className="btn" href="#/login">{t.signIn}</a>
        </div>
      ) : (
        <form className="form card" onSubmit={submit}>
          <label>{t.fields.displayName} *<input value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoComplete="name" required maxLength={80} /></label>
          <label>{t.fields.email} *<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
          <label>{t.fields.country} *
            <select value={country} onChange={(e) => setCountry(e.target.value)}>
              {sorted.map((c) => <option key={c} value={c}>{countryName(c, lang)}</option>)}
            </select>
          </label>
          {amazon && <p className="ro-notice small">{t.regAmazon}</p>}
          <label>{t.fields.badgeUrl}{amazon ? '' : ' *'}
            <input type="url" inputMode="url" placeholder="https://www.credly.com/users/…" value={badgeUrl} onChange={(e) => setBadgeUrl(e.target.value)} required={!amazon} />
            <span className="small">{t.badgeHelp}</span>
          </label>
          <label className="hp" aria-hidden="true">Company<input tabIndex={-1} autoComplete="off" value={company} onChange={(e) => setCompany(e.target.value)} /></label>
          <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> <span>{t.consent}</span></label>
          <label className="check"><input type="checkbox" checked={responsible} onChange={(e) => setResponsible(e.target.checked)} /> <span>{t.responsibility}</span></label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn" type="submit" disabled={busy}>{busy ? t.checking : t.submit}</button>
        </form>
      )}
    </main>
  );
}
