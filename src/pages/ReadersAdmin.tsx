import { useEffect, useState } from 'react';
import { client, errText, parseJson } from '../client';
import { L, type Lang } from '../i18n';

// Administration du référentiel des lecteurs certifiés AWS : à valider en tête, consentements visibles
type Row = {
  id: string; displayName: string; email: string; holder?: string; credlyUrl: string; status: string; statusNote?: string;
  certifications: string[]; newsConsent: boolean; createdAt?: string;
};
const ORDER: Record<string, number> = { review: 0, failed: 1, expired: 2, verified: 3 };

export default function ReadersAdmin({ lang }: { lang: Lang }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const T = {
    title: L(lang, { fr: 'Lecteurs certifiés', en: 'Certified readers', pt: 'Leitores certificados', es: 'Lectores certificados', it: 'Lettori certificati' }),
    news: L(lang, { fr: 'nouvelles : oui', en: 'news: yes', pt: 'novidades: sim', es: 'novedades: sí', it: 'novità: sì' }),
    approve: L(lang, { fr: 'Valider', en: 'Approve', pt: 'Aprovar', es: 'Aprobar', it: 'Approva' }),
    recheck: L(lang, { fr: 'Revérifier', en: 'Check again', pt: 'Verificar de novo', es: 'Verificar de nuevo', it: 'Verifica di nuovo' }),
    remove: L(lang, { fr: 'Supprimer', en: 'Delete', pt: 'Excluir', es: 'Eliminar', it: 'Elimina' }),
    confirm: L(lang, { fr: 'Supprimer ce lecteur ?', en: 'Delete this reader?', pt: 'Excluir este leitor?', es: '¿Eliminar este lector?', it: 'Eliminare questo lettore?' }),
    credly: 'Credly',
    holder: L(lang, { fr: 'titulaire Credly', en: 'Credly holder', pt: 'titular no Credly', es: 'titular en Credly', it: 'titolare Credly' }),
  };
  const load = async () => {
    try {
      const r = await client.queries.adminReaders();
      if (r.errors?.length) throw new Error(r.errors[0].message);
      setRows((parseJson(r.data) as Row[]).sort((a, b) => (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9) || a.displayName.localeCompare(b.displayName)));
    } catch (e) { setError(errText(e) || 'Error'); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function act(id: string, action: string) {
    if (action === 'delete' && !window.confirm(T.confirm)) return;
    setBusy(id + action);
    try {
      const r = await client.mutations.adminReaderAction({ id, action });
      if (r.errors?.length) throw new Error(r.errors[0].message);
      await load();
    } catch (e) { setError(errText(e) || 'Error'); } finally { setBusy(''); }
  }

  return (
    <section>
      <h2 className="title">{T.title}{rows ? ` (${rows.length})` : ''}</h2>
      {error && <p className="error">{error}</p>}
      <div className="admin-list">
        {rows?.map((r) => (
          <div key={r.id} className={`card admin-row st-${r.status}`}>
            <div>
              <strong>{r.displayName}</strong> <span className="muted small">{r.email}</span>
              <div className="small"><span className="badge closed">{r.status}</span> {r.statusNote}{r.newsConsent && ` · ${T.news}`}</div>
              <div className="muted small">
                {r.holder && r.holder !== r.displayName && `${T.holder} : ${r.holder} · `}
                {r.certifications.join(' · ')}
              </div>
            </div>
            <div className="admin-actions">
              <a className="btn link" href={r.credlyUrl} target="_blank" rel="noopener noreferrer">{T.credly}</a>
              {r.status !== 'verified' && <button className="btn" disabled={!!busy} onClick={() => act(r.id, 'approve')}>{T.approve}</button>}
              <button className="btn secondary" disabled={!!busy} onClick={() => act(r.id, 'recheck')}>{T.recheck}</button>
              <button className="btn link" disabled={!!busy} onClick={() => act(r.id, 'delete')}>{T.remove}</button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
