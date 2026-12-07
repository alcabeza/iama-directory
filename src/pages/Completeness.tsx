import type { Texts } from '../texts';

type F = { title: string; bio: string; photo: string; languages: string[]; domains: string[]; courses: string[]; certifications: string[]; affiliations: string[]; delivery: Record<string, boolean>; linkedin: string; region: string };

// Jauge « fiche complète » : part des rubriques renseignées, et celles qui manquent
export function Completeness({ f, t }: { f: F; t: Texts }) {
  const items: [keyof Texts['fields'], boolean][] = [
    ['title', !!f.title.trim()], ['bio', f.bio.trim().length >= 80], ['photo', !!f.photo], ['languages', f.languages.length > 0],
    ['domains', f.domains.length > 0], ['courses', f.courses.length > 0], ['certifications', f.certifications.length > 0],
    ['affiliation', f.affiliations.length > 0], ['delivery', Object.keys(f.delivery).length > 0], ['linkedin', !!f.linkedin], ['region', !!f.region.trim()],
  ];
  const done = items.filter(([, ok]) => ok).length;
  const pct = Math.round((done / items.length) * 100);
  const missing = items.filter(([, ok]) => !ok).map(([k]) => t.fields[k]);
  return (
    <div className="card gauge">
      <div className="gauge-head">
        <strong>{t.completeTitle}</strong>
        <span className={`gauge-pct ${pct === 100 ? 'full' : ''}`}>{pct} %</span>
      </div>
      <div className="gauge-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t.completeTitle}><span style={{ width: `${pct}%` }} /></div>
      <span className="small muted">{missing.length ? `${t.completeMissing} ${missing.join(', ')}.` : t.completeDone}</span>
    </div>
  );
}
