import { OpenAvatar } from '../OpenAvatar';
import { LANGUAGE_NAMES } from '../catalog';
import type { Card } from '../client';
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
          {c.affiliation && (
            <span className="small">
              {t.affiliations[c.affiliation]}
              {c.affiliation === 'atp' && c.atpPartners?.length ? ` : ${c.atpPartners.join(', ')}` : ''}
            </span>
          )}
          <span className="muted small">{place}</span>
          <span className="verified-tag" title={c.verifiedAt ? t.verifiedOn(fmtDate(c.verifiedAt, lang)) : undefined}>✓ {t.verified}</span>
        </div>
        {peerView && c.mode !== 'public' && <span className="badge closed">{t.peersOnly}</span>}
      </div>
      {c.bio && <p className="dir-bio small">{c.bio}</p>}
      {c.delivery && (
        <div className="chips">
          {c.delivery.vilt && <span className="chip mode">{t.deliveryChips.vilt}{c.delivery.viltEquip ? ` · ${t.deliveryChips.viltEquip}` : ''}</span>}
          {c.delivery.ilt && <span className="chip mode">{t.deliveryChips.ilt}{c.delivery.iltAbroad ? ` · ${t.deliveryChips.iltAbroad}` : ''}</span>}
          {c.delivery.hybrid && <span className="chip mode">{t.deliveryChips.hybrid}</span>}
          {c.delivery.offHours && <span className="chip mode">{t.deliveryChips.offHours}</span>}
          {c.delivery.weekends && <span className="chip mode">{t.deliveryChips.weekends}</span>}
        </div>
      )}
      {langs.length > 0 && <p className="small"><strong>{t.fields.languages} :</strong> {langs.join(', ')}</p>}
      {(c.domains?.length ?? 0) > 0 && (
        <div className="chips">{c.domains!.map((d) => <span key={d} className="chip">{d}</span>)}</div>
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
      {c.website && (
        <p className="small"><a href={c.website} target="_blank" rel="noopener noreferrer">{c.website.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '')}</a></p>
      )}
    </article>
  );
}
