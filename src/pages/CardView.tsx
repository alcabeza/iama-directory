import { OpenAvatar } from '../OpenAvatar';
import { affiliationsOf, domainLabel, LANGUAGE_NAMES, MODES, MODE_OPTIONS, OPEN_TO, signalLink, telegramLink, upcoming, whatsappLink } from '../catalog';
import type { Card } from '../client';
import { downloadPublicCard, downloadVcard, hasContactCard } from '../vcard';
import type { Lang } from '../i18n';
import { countryName, fmtDate, type Texts } from '../texts';

// Fiche d'un AAI dans l'annuaire : n'affiche que les champs renvoyés par le serveur pour ce lecteur
export function CardView({ c, t, lang, peerView }: { c: Card; t: Texts; lang: Lang; peerView?: boolean }) {
  const place = [c.region, countryName(c.country, lang)].filter(Boolean).join(', ');
  const langs = (c.languages ?? []).map((l) => LANGUAGE_NAMES[l]?.[lang] ?? l);
  return (
    <article className="dir-card">
      <div className="dir-card-head">
        <OpenAvatar name={c.displayName} photo={c.photo} size={56} availability={c.availability} label={c.availability ? t.availabilityLabels[c.availability] : undefined} />
        <div className="dir-card-id">
          <h3>
            {c.linkedin ? <a href={c.linkedin} target="_blank" rel="noopener noreferrer">{c.displayName}</a> : c.displayName}
          </h3>
          {c.title && <span className="dir-title">{c.title}</span>}
          {affiliationsOf(c).length > 0 && (
            <span className="small">
              {affiliationsOf(c).map((a) => (a === 'awsAgency' ? t.awsAgencyShort : t.affiliations[a])
                + (a === 'atp' && c.atpPartners?.length ? ` : ${c.atpPartners.join(', ')}` : '')
                + (a === 'awsAgency' && c.awsAgency ? ` : ${c.awsAgency}` : '')).join(' · ')}
            </span>
          )}
          <span className="muted small">{place}</span>
          <span className="verified-tag" title={c.verifiedAt ? t.verifiedOn(fmtDate(c.verifiedAt, lang)) : undefined}>✓ {t.verified}{c.tier === 'champion' ? ` · ${t.champion}` : ''}</span>
          {c.founderNo ? <span className="founder-tag" title={t.founderTitle}>★ {t.founder(c.founderNo)}</span> : null}
        </div>
        {peerView && c.mode !== 'public' && <span className="badge closed">{t.peersOnly}</span>}
      </div>
      {c.bio && <p className="dir-bio small">{c.bio}</p>}
      {(c.openTo?.length ?? 0) > 0 && (
        <p className="small"><strong>{t.fields.openTo} :</strong> {OPEN_TO.filter((o) => c.openTo!.includes(o)).map((o) => t.openTo[o]).join(' · ')}</p>
      )}
      {upcoming(c.unavailable).length > 0 && (
        <p className="small unavail">{t.unavailableShort}{' '}{upcoming(c.unavailable).map((p) => fmtPeriod(p, lang) + (p.note ? ` (${p.note})` : '')).join(' ; ')}</p>
      )}
      {c.delivery && (
        <div className="chips">
          {MODES.filter((m) => c.delivery![m]).map((m) => (
            <span key={m} className="chip mode">
              {[t.deliveryChips[m], ...MODE_OPTIONS[m].filter((k) => c.delivery![k]).map((k) => t.deliveryChips[k])].join(' · ')}
            </span>
          ))}
        </div>
      )}
      {langs.length > 0 && <p className="small"><strong>{t.fields.languages} :</strong> {langs.join(', ')}</p>}
      {(c.domains?.length ?? 0) > 0 && (
        <div className="chips">{c.domains!.map((d) => <span key={d} className="chip">{domainLabel(d, lang)}</span>)}</div>
      )}
      {(c.courses?.length ?? 0) > 0 && (
        <details className="small">
          <summary>{t.fields.courses} ({c.courses!.length})</summary>
          <ul className="dir-list">{c.courses!.map((x) => <li key={x}>{x}</li>)}</ul>
        </details>
      )}
      {(c.certifications?.length ?? 0) > 0 && (
        <details className="small">
          <summary>{t.fields.certifications} ({c.certifications!.length})</summary>
          <ul className="dir-list">{c.certifications!.map((x) => <li key={x}>{x}</li>)}</ul>
        </details>
      )}
      {(c.contactEmail || c.phone) && c.availability !== 'closed' && (
        <p className="small">
          {c.contactEmail && <a href={`mailto:${c.contactEmail}`}>{c.contactEmail}</a>}
          {c.contactEmail && c.phone && ' · '}
          {c.phone && <a href={`tel:${c.phone.replace(/[^+\d]/g, '')}`}>{c.phone}</a>}
        </p>
      )}
      {(c.signal || c.whatsapp || c.telegram || c.booking) && c.availability !== 'closed' && (
        <p className="small contact-apps">
          {[
            c.signal && <a key="s" href={signalLink(c.signal)} target="_blank" rel="noopener noreferrer">Signal</a>,
            c.whatsapp && <a key="w" href={whatsappLink(c.whatsapp)} target="_blank" rel="noopener noreferrer">WhatsApp</a>,
            c.telegram && <a key="t" href={telegramLink(c.telegram)} target="_blank" rel="noopener noreferrer">Telegram</a>,
            c.booking && <a key="b" href={c.booking} target="_blank" rel="noopener noreferrer">{t.bookingLink}</a>,
          ].filter(Boolean).flatMap((el, i) => (i ? [' · ', el] : [el]))}
        </p>
      )}
      {(c.specialties?.length ?? 0) > 0 && (
        <div className="spec-row" aria-label={t.specialties}>
          {c.specialties!.slice(0, 10).map((b) => b.image
            ? <img key={b.name} src={b.image} alt={b.name} title={b.name} width={34} height={34} loading="lazy" />
            : <span key={b.name} className="chip">{b.name}</span>)}
          {c.specialties!.length > 10 && <span className="small muted">+{c.specialties!.length - 10}</span>}
          {(c.knowledgeCount ?? 0) > 0 && <span className="small muted">{t.knowledge(c.knowledgeCount!)}</span>}
        </div>
      )}
      {c.website && (
        <p className="small"><a href={c.website} target="_blank" rel="noopener noreferrer">{c.website.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '')}</a></p>
      )}
      {peerView && c.id !== 'preview' && c.availability !== 'closed' && hasContactCard(c) && (c.contactEmail || c.phone || c.signal || c.whatsapp || c.telegram || c.booking) && (
        <p className="small"><button type="button" className="btn link" title={t.addContactHelp} onClick={() => downloadVcard(c)}>＋ {t.addContact}</button></p>
      )}
      {c.hasPublicCard && c.id !== 'preview' && c.slug && !(peerView && (c.contactEmail || c.phone || c.signal || c.whatsapp || c.telegram || c.booking)) && (
        <p className="small"><button type="button" className="btn secondary small-btn" title={t.publicCardHelp} onClick={() => downloadPublicCard(c.slug!)}>{t.publicCardDownload}</button></p>
      )}
      <div className="dir-card-foot small muted">
        {c.editedAt && <span>{t.updatedOn(fmtDate(c.editedAt, lang))}</span>}
        {c.slug && c.id !== 'preview' && <a href={`#/aai/${c.slug}`}>{t.openListing}</a>}
      </div>
    </article>
  );
}

function fmtPeriod(p: { from: string; to: string }, lang: Lang) {
  const f = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString(lang === 'en' ? 'en-GB' : lang === 'pt' ? 'pt-BR' : 'fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  return p.from === p.to ? f(p.from) : `${f(p.from)} → ${f(p.to)}`;
}
