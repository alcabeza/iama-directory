import { useEffect, useRef, useState } from 'react';
import { client, errText, parseJson, type Card, type MyListing } from '../client';
import {
  type Affiliation, AFFILIATIONS, affiliationsOf, type Delivery, type DeliveryKey, type Period, MAX_PERIODS, MODES, MODE_OPTIONS, CERTIFICATIONS, COUNTRIES, COURSES, DEFAULT_VIS, DOMAINS, domainLabel, LANGUAGE_NAMES, LANGUAGES, OPEN_TO, PUBLIC_CARD_ITEMS, type PublicCard, VIS_FIELDS, isContactField, type Mode, type Vis, type VisField,
} from '../catalog';
import type { Lang } from '../i18n';
import { countryName, fmtDate, type Texts } from '../texts';
import { Avatar } from '../TrainerCard';
import { OpenAvatar } from '../OpenAvatar';
import { CardView } from './CardView';
import { BOOKMARKLET, takeLinkedInImport, type LinkedInImport } from '../linkedinImport';
import { AaiReportError, parseAaiReport } from '../aaiReportImport';
import { MyLink } from './MyLink';
import { Completeness } from './Completeness';

type Prefill = { displayName?: string | null; linkedin?: string | null; certifications?: string[] | null; photo?: string | null } | null;

type Form = {
  availability: 'open' | 'contact' | 'closed'; contactEmail: string; phone: string; signal: string; whatsapp: string; telegram: string; booking: string; openTo: string[]; publicCard: PublicCard; delivery: Delivery; unavailable: Period[]; displayName: string; title: string; bio: string; affiliations: Affiliation[]; atpPartners: string; awsAgency: string; country: string; region: string; languages: string[]; domains: string[]; courses: string[]; certifications: string[];
  linkedin: string; website: string; photo: string; badgeUrl: string; approvedCourses: string[] | null; approvedAt: string; mode: Mode; noindex: boolean; visibility: Record<VisField, Vis>;
};

const empty: Form = {
  availability: 'contact', contactEmail: '', phone: '', signal: '', whatsapp: '', telegram: '', booking: '', openTo: [], publicCard: { on: false, items: ['contactEmail', 'booking', 'linkedin', 'website'] }, delivery: {}, unavailable: [], displayName: '', title: '', bio: '', affiliations: [], atpPartners: '', awsAgency: '', country: 'FR', region: '', languages: [], domains: [], courses: [], certifications: [], linkedin: '', website: '',
  photo: '', badgeUrl: '', approvedCourses: null, approvedAt: '', mode: 'peers', noindex: true, visibility: { ...DEFAULT_VIS },
};

const fromListing = (l: MyListing): Form => ({
  availability: l.availability ?? 'contact', contactEmail: l.contactEmail ?? '', phone: l.phone ?? '', signal: l.signal ?? '', whatsapp: l.whatsapp ?? '', telegram: l.telegram ?? '', booking: l.booking ?? '', openTo: l.openTo ?? [], publicCard: (l as any).publicCard ?? { on: false, items: ['contactEmail', 'booking', 'linkedin', 'website'] }, delivery: l.delivery ?? {}, unavailable: l.unavailable ?? [], displayName: l.displayName ?? '', title: l.title ?? '', bio: l.bio ?? '', affiliations: affiliationsOf(l), atpPartners: (l.atpPartners ?? []).join(', '), awsAgency: l.awsAgency ?? '', country: l.country ?? 'FR', region: l.region ?? '', languages: l.languages ?? [], domains: l.domains ?? [],
  courses: l.courses ?? [], certifications: l.certifications ?? [], linkedin: l.linkedin ?? '', website: l.website ?? '', photo: l.photo ?? '',
  badgeUrl: l.badgeUrl ?? '', approvedCourses: l.approvedCourses?.length ? l.approvedCourses : null, approvedAt: l.approvedAt ?? '', mode: l.mode === 'public' ? 'public' : 'peers', noindex: l.noindex !== false, visibility: { ...DEFAULT_VIS, ...l.visibility },
});

// Recadrage carré centré, 256 × 256, JPEG (comme le profil formateur d'iama.fr)
async function toAvatar(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('image')); i.src = url; });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    canvas.getContext('2d')!.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally { URL.revokeObjectURL(url); }
}

/** Aperçu calculé dans le navigateur avec les mêmes règles que le serveur. */
function previewCard(f: Form, level: 'public' | 'peers' | 'amazon'): Card {
  const v = f.visibility;
  const open = (k: VisField) => isContactField(k)
    ? level === 'peers' && (v[k] === 'peers' || v[k] === 'public')
    : (level === 'public' ? v[k] === 'public' : level === 'peers' ? v[k] === 'public' || v[k] === 'peers' : v[k] !== 'hidden');
  const c: Card = { id: 'preview', displayName: f.displayName || '—', country: f.country, verifiedAt: new Date().toISOString(), mode: f.mode };
  const val: Record<VisField, unknown> = {
    availability: f.availability, openTo: f.openTo, contactEmail: f.contactEmail || null, phone: f.phone || null, signal: f.signal || null, whatsapp: f.whatsapp || null, telegram: f.telegram || null, booking: f.booking || null, delivery: Object.keys(f.delivery).length ? f.delivery : null, title: f.title || null, bio: f.bio || null, affiliation: f.affiliations[0] ?? null, region: f.region || null, languages: f.languages, domains: f.domains, courses: f.courses, certifications: f.certifications,
    linkedin: f.linkedin || null, website: f.website || null, photo: f.photo || null,
  };
  for (const k of VIS_FIELDS) if (open(k)) (c as any)[k] = val[k];
  if (open('availability') && f.unavailable.length) c.unavailable = f.unavailable;
  if (open('affiliation') && f.affiliations.length) {
    c.affiliations = f.affiliations;
    if (f.affiliations.includes('atp')) c.atpPartners = f.atpPartners.split(',').map((x) => x.trim()).filter(Boolean);
    if (f.affiliations.includes('awsAgency') && f.awsAgency.trim()) c.awsAgency = f.awsAgency.trim();
  }
  return c;
}

function Multi({ label, options, value, onChange, name, allowed, note }: { label: string; options: readonly string[]; value: string[]; onChange: (v: string[]) => void; name?: (o: string) => string; allowed?: string[] | null; note?: string }) {
  return (
    <fieldset className="multi">
      <legend>{label}</legend>
      <div className="multi-grid">
        {options.map((o) => (
          <label key={o} className={`multi-opt ${value.includes(o) ? 'on' : ''} ${allowed && !allowed.includes(o) ? 'off' : ''}`}>
            <input type="checkbox" checked={value.includes(o)} disabled={!!allowed && !allowed.includes(o)} onChange={(e) => onChange(e.target.checked ? [...value, o] : value.filter((x) => x !== o))} />
            {name ? name(o) : o}
          </label>
        ))}
      </div>
      {note && <p className="small muted">{note}</p>}
    </fieldset>
  );
}

export default function MyListingPage({ t, lang, onGroups }: { t: Texts; lang: Lang; onGroups: () => void }) {
  const [listing, setListing] = useState<MyListing | null | undefined>(undefined);
  const [prefill, setPrefill] = useState<Prefill>(null);
  const [f, setF] = useState<Form>(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const bmRef = useRef<HTMLAnchorElement>(null);
  const [imported, setImported] = useState<LinkedInImport | null>(null);
  const [help, setHelp] = useState(false);
  const [aaiHelp, setAaiHelp] = useState(false);
  const [aaiMsg, setAaiMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const aaiRef = useRef<HTMLInputElement>(null);
  // Le lien du favori est posé hors de React (React refuse les adresses javascript: dans href)
  useEffect(() => { bmRef.current?.setAttribute('href', BOOKMARKLET); });
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));
  const setPeriod = (i: number, p: Period) => setF((x) => ({ ...x, unavailable: x.unavailable.map((q, j) => (j === i ? p : q)) }));
  const setDelivery = (k: DeliveryKey, on: boolean) => setF((p) => {
    const d: Delivery = { ...p.delivery, [k]: on };
    if (!on) delete d[k];
    for (const m of MODES) if (!d[m]) for (const o of MODE_OPTIONS[m]) delete d[o];
    return { ...p, delivery: d };
  });

  useEffect(() => {
    (async () => {
      const r = await client.queries.getMyListing();
      if (r.errors?.length) throw new Error(r.errors[0].message);
      const d = parseJson(r.data) as { listing: MyListing | null; prefill: Prefill };
      setListing(d.listing);
      setPrefill(d.prefill);
      if (d.listing) setF(fromListing(d.listing));
      else if (d.prefill) setF((p) => applyPrefill(p, d.prefill));
      // Données apportées par le favori LinkedIn : préremplies, à vérifier avant d'enregistrer
      const li = takeLinkedInImport();
      if (li) {
        setImported(li);
        setF((p) => ({ ...p, title: li.title || p.title, bio: li.bio || p.bio, linkedin: li.linkedin || p.linkedin }));
      }
    })().catch((e) => { setListing(null); setError(errText(e) || t.error); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function applyPrefill(p: Form, pf: Prefill): Form {
    if (!pf) return p;
    return {
      ...p,
      displayName: p.displayName || pf.displayName || '',
      linkedin: p.linkedin || pf.linkedin || '',
      photo: p.photo || pf.photo || '',
      certifications: p.certifications.length ? p.certifications : (pf.certifications ?? []).filter((c): c is string => !!c && (CERTIFICATIONS as readonly string[]).includes(c)),
    };
  }

  const setMode = (mode: Mode) => setF((p) => {
    const visibility = { ...p.visibility };
    if (mode === 'peers') for (const k of VIS_FIELDS) if (visibility[k] === 'public') visibility[k] = 'peers';
    return { ...p, mode, visibility };
  });

  // Rapport « AAI Instructor Report » : lu dans le navigateur, préremplit nom, pays, cours, domaines, certifications
  async function importAaiReport(file: File) {
    setAaiMsg(null);
    try {
      const r = parseAaiReport(await file.text());
      const credly = listing?.certsSource === 'credly';
      setF((p) => ({
        ...p,
        displayName: p.displayName || r.displayName,
        country: r.country || p.country,
        courses: r.courses,
        approvedCourses: r.courses,
        approvedAt: r.report.scrapedAt,
        ...(r.providers.length && !p.affiliations.includes('atp') ? { affiliations: [...p.affiliations, 'atp' as const], atpPartners: r.providers.join(', ') } : {}),
        domains: [...new Set([...p.domains, ...r.domains])],
        certifications: credly ? p.certifications : r.certifications,
      }));
      setAaiMsg({ ok: true, text: t.aaiDone(r.courses.length, r.domains.length, credly ? 0 : r.certifications.length, fmtDate(r.report.scrapedAt, lang)) });
    } catch (e) {
      setAaiMsg({ ok: false, text: e instanceof AaiReportError && e.message === 'json' ? t.aaiBadJson : t.aaiBadFormat });
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setInfo(''); setBusy(true);
    try {
      const r = await client.mutations.saveMyListing({ input: JSON.stringify({ ...f, atpPartners: f.atpPartners.split(','), uiLang: lang }) });
      if (r.errors?.length) throw new Error(r.errors[0].message);
      const out = parseJson(r.data) as { ok: boolean; reason?: string; listing?: MyListing };
      if (!out.ok) setError(t.reasons[out.reason ?? ''] ?? t.error);
      else { setListing(out.listing!); setF(fromListing(out.listing!)); setInfo(t.saved); onGroups(); }
    } catch (err) {
      const m = errText(err);
      setError(m === 'missing' ? t.reasons.missing : m || t.error);
    } finally { setBusy(false); }
  }

  // Changement immédiat de disponibilité, sans toucher au reste du formulaire
  async function changeAvailability(value: 'open' | 'contact' | 'closed') {
    setError(''); setBusy(true);
    try {
      if (listing) {
        const r = await client.mutations.setAvailability({ availability: value });
        if (r.errors?.length) throw new Error(r.errors[0].message);
        setListing((parseJson(r.data) as { listing: MyListing }).listing);
      }
      set('availability', value);
    } catch (err) { setError(errText(err) || t.error); } finally { setBusy(false); }
  }

  async function recheck() {
    setError(''); setInfo(''); setBusy(true);
    try {
      const r = await client.mutations.recheckMyBadge({});
      if (r.errors?.length) throw new Error(r.errors[0].message);
      const out = parseJson(r.data) as { listing: MyListing };
      setListing(out.listing); setF((p) => ({ ...p, certifications: out.listing.certifications ?? p.certifications })); onGroups();
    } catch (err) { setError(errText(err) || t.error); } finally { setBusy(false); }
  }

  async function remove() {
    if (!window.confirm(t.deleteConfirm)) return;
    setBusy(true);
    try {
      const r = await client.mutations.deleteMyListing();
      if (r.errors?.length) throw new Error(r.errors[0].message);
      setListing(null); setF(applyPrefill(empty, prefill)); setInfo(t.deleted); onGroups();
    } catch (err) { setError(errText(err) || t.error); } finally { setBusy(false); }
  }

  if (listing === undefined) return <main className="page"><p className="muted">{t.loading}</p></main>;

  const sorted = [...COUNTRIES].sort((a, b) => countryName(a, lang).localeCompare(countryName(b, lang), lang));
  const levels: Vis[] = f.mode === 'public' ? ['public', 'peers', 'amazon', 'hidden'] : ['peers', 'amazon', 'hidden'];

  return (
    <main className="page me-page">
      <h1 className="title">{t.meTitle}</h1>
      {!listing && <p className="subtitle">{t.meCreate}</p>}

      {listing && (
        <div className={`card status-card st-${listing.status}`} role="status">
          <strong>{t.status[listing.status ?? ''] ?? listing.status}</strong>
          {listing.statusNote && <span className="small">{t.reasons[listing.statusNote] ?? ''}</span>}
          <span className="muted small">
            {listing.checkedAt && t.lastCheck(fmtDate(listing.checkedAt, lang))}
            {listing.badgeExpires && ` · ${t.expiresOn(fmtDate(listing.badgeExpires, lang))}`}
          </span>
          {listing.hiddenByAdmin && <span className="error small">{t.hiddenByAdmin}</span>}
          {listing.status !== 'verified' && <button className="btn secondary" onClick={recheck} disabled={busy}>{t.recheck}</button>}
        </div>
      )}

      <div className="card open-card">
        <OpenAvatar name={f.displayName || '?'} photo={f.photo && f.visibility.photo !== 'hidden' ? f.photo : null} size={48} availability={f.availability} />
        <div className="open-text">
          <strong>{t.availabilityTitle}</strong>
          <span className="small muted">{t.availabilityHelp[f.availability]}</span>
        </div>
        <div className="avail-choice" role="radiogroup" aria-label={t.availabilityTitle}>
          {(['open', 'contact', 'closed'] as const).map((v) => (
            <button key={v} type="button" role="radio" aria-checked={f.availability === v} className={`avail-btn av-${v} ${f.availability === v ? 'on' : ''}`} disabled={busy} onClick={() => changeAvailability(v)}>
              <span className="dot" />{t.availabilityLabels[v]}
            </button>
          ))}
        </div>
      </div>

      {(f.availability === 'open' || f.availability === 'contact') && (
        <div className="card periods">
          <strong>{t.periodsTitle}</strong>
          <span className="small muted">{t.periodsHelp}</span>
          {f.unavailable.map((p, i) => (
            <div key={i} className="period-row">
              <input type="date" aria-label={t.periodFrom} value={p.from} onChange={(e) => setPeriod(i, { ...p, from: e.target.value })} />
              <span aria-hidden="true">→</span>
              <input type="date" aria-label={t.periodTo} value={p.to} min={p.from} onChange={(e) => setPeriod(i, { ...p, to: e.target.value })} />
              <input type="text" placeholder={t.periodNote} maxLength={60} value={p.note ?? ''} onChange={(e) => setPeriod(i, { ...p, note: e.target.value })} />
              <button type="button" className="btn link" onClick={() => set('unavailable', f.unavailable.filter((_, j) => j !== i))}>{t.periodRemove}</button>
            </div>
          ))}
          {f.unavailable.length < MAX_PERIODS && (
            <button type="button" className="btn secondary" onClick={() => { const d = new Date().toISOString().slice(0, 10); set('unavailable', [...f.unavailable, { from: d, to: d }]); }}>{t.periodAdd}</button>
          )}
          {listing && JSON.stringify(f.unavailable) !== JSON.stringify(listing.unavailable ?? []) && <span className="small muted">{t.periodsSaveHint}</span>}
        </div>
      )}

      <div className="me-side-cards">
        {listing?.slug && <MyLink slug={listing.slug} mode={listing.mode === 'public' ? 'public' : 'peers'} t={t} />}
        <Completeness f={f} t={t} />
      </div>

      <div className="me-grid">
        <form className="form card" onSubmit={save}>
          {prefill && <button type="button" className="btn link" onClick={() => setF((p) => applyPrefill({ ...p, displayName: '', linkedin: '', photo: '', certifications: [] }, prefill))}>{t.prefill}</button>}
          <label>{t.fields.displayName} *<input value={f.displayName} onChange={(e) => set('displayName', e.target.value)} required maxLength={80} /></label>
          <div className="li-import">
            <div className="li-import-row">
              <strong>{t.aaiTitle}</strong>
              <button type="button" className="info-btn" aria-expanded={aaiHelp} aria-controls="aai-help" aria-label={t.aaiHelpLabel} onClick={() => setAaiHelp((v) => !v)}>?</button>
            </div>
            {aaiHelp && (
              <div id="aai-help" className="info-bubble" role="note">
                <ol>{t.aaiSteps.map((s) => <li key={s}>{s}</li>)}</ol>
                <p className="small muted">{t.aaiPrivacy}</p>
                <p className="small"><a href="https://github.com/alcabeza/aai-instructor-report/blob/main/docs/installation.md" target="_blank" rel="noopener noreferrer">{t.aaiGetExtension}</a></p>
                <p className="small"><a href="https://github.com/alcabeza/aai-instructor-report/releases/latest" target="_blank" rel="noopener noreferrer">{t.aaiFirefox}</a></p>
              </div>
            )}
            <div className="li-import-row">
              <input ref={aaiRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const file = e.target.files?.[0]; if (file) importAaiReport(file); e.target.value = ''; }} />
              <button type="button" className="btn secondary" onClick={() => aaiRef.current?.click()}>{t.aaiChoose}</button>
              <span className="small muted">{t.aaiWhat}</span>
            </div>
            {aaiMsg && <p className={aaiMsg.ok ? 'ok-msg' : 'error small'} role="status">{aaiMsg.text}</p>}
          </div>
          <div className="li-import">
            <div className="li-import-row">
              <strong>{t.liTitle}</strong>
              <button type="button" className="info-btn" aria-expanded={help} aria-controls="li-help" aria-label={t.liHelpLabel} onClick={() => setHelp((v) => !v)}>?</button>
            </div>
            {help && (
              <div id="li-help" className="info-bubble" role="note">
                <ol>{t.liSteps.map((s) => <li key={s}>{s}</li>)}</ol>
                <p className="small muted">{t.liPrivacy}</p>
                <p className="small muted">{t.liFallback}</p>
              </div>
            )}
            <div className="li-import-row">
              <a ref={bmRef} className="bookmarklet" draggable onClick={(e) => { e.preventDefault(); setHelp(true); }} title={t.liDrag}>iama ← LinkedIn</a>
              <span className="small muted">{t.liDrag}</span>
            </div>
            {imported && <p className="ok-msg" role="status">{t.liDone}</p>}
            {imported && !imported.bio && !imported.title && <p className="error small">{t.liEmpty}</p>}
          </div>
          <p className="small muted">{t.linkedinPasteHelp}</p>
          <label>{t.fields.title}<input value={f.title} onChange={(e) => set('title', e.target.value)} maxLength={200} placeholder={t.titlePlaceholder} /></label>
          <label>{t.fields.bio}
            <textarea rows={6} value={f.bio} onChange={(e) => set('bio', e.target.value)} maxLength={1500} />
            <span className="small muted">{f.bio.length} / 1500</span>
          </label>
          <div className="form inline tight">
            <label>{t.fields.country} *
              <select value={f.country} onChange={(e) => set('country', e.target.value)}>
                {sorted.map((c) => <option key={c} value={c}>{countryName(c, lang)}</option>)}
              </select>
            </label>
            <label className="grow">{t.fields.region}<input value={f.region} onChange={(e) => set('region', e.target.value)} maxLength={80} /></label>
          </div>
          <fieldset className="multi">
            <legend>{t.fields.affiliation}</legend>
            <div className="multi-grid">
              {AFFILIATIONS.map((a) => (
                <label key={a} className={`multi-opt ${f.affiliations.includes(a) ? 'on' : ''}`}>
                  <input type="checkbox" checked={f.affiliations.includes(a)}
                    onChange={(e) => set('affiliations', e.target.checked ? AFFILIATIONS.filter((x) => x === a || f.affiliations.includes(x)) : f.affiliations.filter((x) => x !== a))} />
                  {t.affiliations[a]}
                </label>
              ))}
            </div>
            <span className="small muted">{t.affiliationsHelp}</span>
            {f.affiliations.includes('atp') && (
              <label>{t.atpPartnersLabel}
                <input value={f.atpPartners} onChange={(e) => set('atpPartners', e.target.value)} placeholder="Global Knowledge France" maxLength={420} />
                <span className="small muted">{t.atpPartnersHelp}</span>
              </label>
            )}
            {f.affiliations.includes('awsAgency') && (
              <label>{t.awsAgencyLabel}
                <input value={f.awsAgency} onChange={(e) => set('awsAgency', e.target.value)} placeholder="Discoverer" maxLength={80} />
              </label>
            )}
          </fieldset>
          <label>{t.fields.badgeUrl} *
            <input type="url" inputMode="url" placeholder="https://www.credly.com/users/…" value={f.badgeUrl} onChange={(e) => set('badgeUrl', e.target.value)} required />
            <span className="small">{t.badgeHelp}</span>
          </label>
          <fieldset className="multi delivery">
            <legend>{t.fields.delivery}</legend>
            {MODES.map((m) => (
              <div key={m} className="delivery-row">
                <label className="check"><input type="checkbox" checked={!!f.delivery[m]} onChange={(e) => setDelivery(m, e.target.checked)} /> <span>{t.deliveryLabels[m]}</span></label>
                {f.delivery[m] && MODE_OPTIONS[m].map((k) => (
                  <label key={k} className="check sub"><input type="checkbox" checked={!!f.delivery[k]} onChange={(e) => setDelivery(k, e.target.checked)} /> <span>{t.deliveryLabels[k]}</span></label>
                ))}
              </div>
            ))}
          </fieldset>
          <Multi label={t.fields.languages} options={LANGUAGES} value={f.languages} onChange={(v) => set('languages', v)} name={(o) => LANGUAGE_NAMES[o]?.[lang] ?? o} />
          <Multi label={t.fields.domains} options={DOMAINS} name={(d) => domainLabel(d, lang)} value={f.domains} onChange={(v) => set('domains', v)} />
          <Multi
            label={t.fields.courses}
            options={f.approvedCourses
              ? [...f.approvedCourses, ...COURSES.filter((c) => !f.approvedCourses!.includes(c))]
              : [...new Set([...COURSES, ...f.courses])].sort((a, b) => a.localeCompare(b))}
            value={f.courses}
            onChange={(v) => set('courses', v)}
            allowed={f.approvedCourses}
            note={f.approvedCourses ? t.coursesApproved(f.approvedCourses.length, fmtDate(f.approvedAt, lang)) : undefined}
          />
          {listing?.certsSource === 'credly' ? (
            <fieldset className="multi">
              <legend>{t.fields.certifications}</legend>
              <div className="chips">{f.certifications.length ? f.certifications.map((c) => <span key={c} className="chip">{c}</span>) : <span className="muted small">—</span>}</div>
              <p className="small muted">{t.certsFromCredly(fmtDate(listing.certsReadAt, lang))}</p>
              <button type="button" className="btn link" onClick={recheck} disabled={busy}>{t.certsRefresh}</button>
            </fieldset>
          ) : (
            <Multi label={t.fields.certifications} options={CERTIFICATIONS} value={f.certifications} onChange={(v) => set('certifications', v)} />
          )}
          <label>{t.fields.linkedin}<input type="url" placeholder="https://www.linkedin.com/in/…" value={f.linkedin} onChange={(e) => set('linkedin', e.target.value)} /></label>
          <label>{t.fields.website}<input type="url" placeholder="https://…" value={f.website} onChange={(e) => set('website', e.target.value)} /></label>
          <div className="form inline tight">
            <label className="grow">{t.fields.contactEmail}<input type="email" value={f.contactEmail} onChange={(e) => set('contactEmail', e.target.value)} /></label>
            <label className="grow">{t.fields.phone}<input type="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+33 6 12 34 56 78" /></label>
          </div>
          <div className="form inline tight">
            <label className="grow">{t.fields.signal}<input value={f.signal} onChange={(e) => set('signal', e.target.value)} placeholder={t.signalPlaceholder} /></label>
            <label className="grow">{t.fields.whatsapp}<input type="tel" value={f.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} placeholder="+33 6 12 34 56 78" /></label>
            <label className="grow">{t.fields.telegram}<input value={f.telegram} onChange={(e) => set('telegram', e.target.value)} placeholder="@nom" /></label>
          </div>
          <label>{t.fields.booking}<input type="url" placeholder="https://calendly.com/…" value={f.booking} onChange={(e) => set('booking', e.target.value)} /></label>
          <p className="small muted">{t.contactHelp}</p>
          <Multi label={t.fields.openTo} options={OPEN_TO} value={f.openTo} onChange={(v) => set('openTo', v)} name={(o) => t.openTo[o] ?? o} note={t.openToHelp} />
          <div className="photo-row">
            <Avatar name={f.displayName || '?'} photo={f.photo || null} size={56} />
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; try { set('photo', await toAvatar(file)); } catch { setError(t.photoBad); } }} />
            <button type="button" className="btn secondary" onClick={() => fileRef.current?.click()}>{t.photoChange}</button>
            {f.photo && <button type="button" className="btn link" onClick={() => set('photo', '')}>{t.photoRemove}</button>}
            {f.photo && (
              <label className="photo-vis">
                <span className="small">{t.photoShownTo}</span>
                <select value={f.visibility.photo} onChange={(e) => set('visibility', { ...f.visibility, photo: e.target.value as Vis })}>
                  {levels.map((v) => <option key={v} value={v}>{t.photoLevels[v]}</option>)}
                </select>
              </label>
            )}
          </div>
          {f.photo && <p className="small muted">{f.mode === 'public' ? t.photoHelpPublic : t.photoHelpPeers}</p>}

          <fieldset className="vis">
            <legend>{t.visibilityTitle}</legend>
            <div className="mode-choice">
              {(['peers', 'public'] as Mode[]).map((m) => (
                <label key={m} className={`mode-opt ${f.mode === m ? 'on' : ''}`}>
                  <input type="radio" name="mode" checked={f.mode === m} onChange={() => setMode(m)} />
                  <span><strong>{m === 'peers' ? t.modePeers : t.modePublic}</strong><span className="small muted">{m === 'peers' ? t.modePeersText : t.modePublicText}</span></span>
                </label>
              ))}
            </div>
            <p className="small muted">{t.alwaysShown}</p>
            <p className="small contact-guarantee">🔒 {t.contactGuarantee}</p>
            <div className="vis-table">
              {VIS_FIELDS.map((k) => (
                <label key={k} className="vis-row">
                  <span>{t.fields[k]}</span>
                  <select value={isContactField(k) ? (['public', 'peers'].includes(f.visibility[k]) ? 'peers' : 'hidden') : f.visibility[k]} onChange={(e) => set('visibility', { ...f.visibility, [k]: e.target.value as Vis })}>
                    {(isContactField(k) ? (['peers', 'hidden'] as Vis[]) : levels).map((v) => <option key={v} value={v}>{isContactField(k) && v === 'peers' ? t.contactPeers : t.levels[v]}</option>)}
                  </select>
                </label>
              ))}
            </div>
            {f.mode === 'public' && (
              <div className="public-card-box">
                <label className="check"><input type="checkbox" checked={f.publicCard.on} onChange={(e) => set('publicCard', { ...f.publicCard, on: e.target.checked })} /> <span><strong>{t.publicCardOn}</strong></span></label>
                <p className="small muted">{t.publicCardText}</p>
                {f.publicCard.on && (
                  <>
                    <div className="multi-grid">
                      {PUBLIC_CARD_ITEMS.map((k) => (
                        <label key={k} className={`multi-opt ${f.publicCard.items.includes(k) ? 'on' : ''}`}>
                          <input type="checkbox" checked={f.publicCard.items.includes(k)} onChange={(e) => set('publicCard', { ...f.publicCard, items: e.target.checked ? [...f.publicCard.items, k] : f.publicCard.items.filter((x) => x !== k) })} />
                          {t.fields[k]}
                        </label>
                      ))}
                    </div>
                    {f.publicCard.items.some((k) => isContactField(k)) && <p className="small warn-msg">⚠ {t.publicCardWarning}</p>}
                    {f.availability !== 'open' && <p className="small muted">{t.publicCardNeedsOpen}</p>}
                    {listing?.slug && <p className="small">{t.publicCardLink} <code>{`https://directory.iama.fr/#/aai/${listing.slug}?card=1`}</code></p>}
                  </>
                )}
              </div>
            )}
            {f.mode === 'public' && (
              <label className="check"><input type="checkbox" checked={f.noindex} onChange={(e) => set('noindex', e.target.checked)} /> <span>{t.noindex}</span></label>
            )}
          </fieldset>

          {error && <p className="error" role="alert">{error}</p>}
          {info && <p className="ok-msg" role="status">{info}</p>}
          <button className="btn" type="submit" disabled={busy}>{busy ? t.saving : t.save}</button>
        </form>

        <aside className="me-preview">
          <h2 className="section">{t.preview}</h2>
          <h3 className="small muted">{t.previewPeers}</h3>
          <CardView c={{ ...previewCard(f, 'peers'), tier: /champion/i.test(listing?.badgeName ?? '') ? 'champion' : null, founderNo: listing?.founderNo, specialties: ['public', 'peers'].includes(f.visibility.certifications) ? listing?.specialties : undefined, knowledgeCount: listing?.knowledgeCount }} t={t} lang={lang} peerView />
          {Object.values(f.visibility).includes('amazon') && (
            <>
              <h3 className="small muted">{t.previewAmazon}</h3>
              <CardView c={{ ...previewCard(f, 'amazon'), tier: /champion/i.test(listing?.badgeName ?? '') ? 'champion' : null, founderNo: listing?.founderNo, specialties: f.visibility.certifications !== 'hidden' ? listing?.specialties : undefined, knowledgeCount: listing?.knowledgeCount }} t={t} lang={lang} peerView />
            </>
          )}
          <h3 className="small muted">{t.previewPublic}</h3>
          {f.mode === 'public' ? <CardView c={{ ...previewCard(f, 'public'), tier: /champion/i.test(listing?.badgeName ?? '') ? 'champion' : null, founderNo: listing?.founderNo, specialties: f.visibility.certifications === 'public' ? listing?.specialties : undefined, knowledgeCount: listing?.knowledgeCount }} t={t} lang={lang} /> : <p className="muted small">{t.previewNone}</p>}
          {listing && (
            <div className="card danger">
              <h3>{t.deleteTitle}</h3>
              <p className="small">{t.deleteText}</p>
              <button className="btn secondary" onClick={remove} disabled={busy}>{t.delete}</button>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
