import { useEffect, useState } from 'react';
import { client, errText, parseJson } from '../client';
import { L, type Lang } from '../i18n';

// Registre des exemplaires nominatifs : retrouver le destinataire d'un code de traçabilité
type Row = { id: string; name: string; email: string; item: string; lang: string; status: string; requestedAt: string; downloads?: number; error?: string };

export default function CopiesAdmin({ lang }: { lang: Lang }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    client.queries.adminCopies().then((r) => {
      if (r.errors?.length) throw new Error(r.errors[0].message);
      setRows(parseJson(r.data) as Row[]);
    }).catch((e) => setError(errText(e) || 'Error'));
  }, []);
  const T = {
    title: L(lang, { fr: 'Exemplaires nominatifs', en: 'Personal copies', pt: 'Exemplares nominais', es: 'Ejemplares nominativos', it: 'Copie nominative' }),
    search: L(lang, { fr: 'Code, nom ou e-mail', en: 'Code, name or email', pt: 'Código, nome ou e-mail', es: 'Código, nombre o correo', it: 'Codice, nome o e-mail' }),
    dl: L(lang, { fr: 'téléchargements', en: 'downloads', pt: 'downloads', es: 'descargas', it: 'download' }),
  };
  const k = q.trim().toLowerCase().replace(/[^a-z0-9@.]/g, '');
  const shown = (rows ?? []).filter((r) => !k || `${r.id}${r.name}${r.email}`.toLowerCase().replace(/[^a-z0-9@.]/g, '').includes(k));
  return (
    <section>
      <h2 className="title">{T.title}{rows ? ` (${rows.length})` : ''}</h2>
      {error && <p className="error">{error}</p>}
      <input placeholder={T.search} value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 320, marginBottom: 12 }} />
      <div className="admin-list">
        {shown.map((r) => (
          <div key={r.id} className="card admin-row">
            <div>
              <strong>{r.id}</strong> <span className="small">{r.name}</span> <span className="muted small">{r.email}</span>
              <div className="muted small">{r.item} · {r.lang.toUpperCase()} · {r.status}{r.error ? ` (${r.error})` : ''} · {r.requestedAt.slice(0, 16).replace('T', ' ')} · {r.downloads ?? 0} {T.dl}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
