import { useEffect, useState } from 'react';
import { client, errText, parseJson } from '../client';
import type { Lang } from '../i18n';
import { fmtDate } from '../texts';
import { voiceTexts } from '../voiceTexts';

type Row = {
  id: string; title: string; body: string; audience: string; anonymous: boolean; authorName: string | null; status: string; hiddenReason: string | null;
  createdAt: string; reports: { reason: string; contact: string | null; at: string; member: boolean }[];
};

// Modération de Voice of AAI : posts signalés en tête. L'auteur d'un post anonyme n'est jamais affiché, même ici.
export default function VoiceAdmin({ lang }: { lang: Lang }) {
  const v = voiceTexts[lang];
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const load = async () => {
    try {
      const r = await client.queries.adminVoiceList();
      if (r.errors?.length) throw new Error(r.errors[0].message);
      setRows(parseJson(r.data));
    } catch (e) { setError(errText(e)); }
  };
  useEffect(() => { load(); }, []);
  async function act(id: string, action: string) {
    if (action === 'remove' && !window.confirm(v.adminRemoveConfirm)) return;
    setBusy(id);
    try {
      const r = await client.mutations.adminVoiceAction({ id, action });
      if (r.errors?.length) throw new Error(r.errors[0].message);
      await load();
    } catch (e) { setError(errText(e)); } finally { setBusy(''); }
  }
  return (
    <section className="voice-admin">
      <h2 className="subtitle">{v.adminTitle}{rows ? ` (${rows.length})` : ''}</h2>
      {error && <p className="error">{error}</p>}
      {rows?.length === 0 && <p className="muted">{v.adminEmpty}</p>}
      <div className="admin-list">
        {rows?.map((r) => (
          <div key={r.id} className={`card admin-row voice-st-${r.status}`}>
            <div>
              <strong>{r.title}</strong> <span className="muted small">{r.anonymous ? v.anonymous : r.authorName} · {v.audience[r.audience]} · {fmtDate(r.createdAt, lang)}</span>
              <div className="small">
                <span className="badge closed">{v.adminStatus[r.status] ?? r.status}</span>
                {r.hiddenReason && r.status === 'hidden' && <span className="muted"> {v.adminHiddenBy[r.hiddenReason]}</span>}
                {r.reports.length > 0 && <span className="badge live"> {v.adminReports(r.reports.length)}</span>}
              </div>
              {r.status !== 'removed' && <details className="small"><summary>…</summary><p className="voice-body">{r.body}</p></details>}
              {r.reports.length > 0 && (
                <ul className="small voice-reports">
                  {r.reports.map((x, i) => <li key={i}><strong>{x.member ? v.adminMember : v.adminPublic}</strong> · {fmtDate(x.at, lang)} : {x.reason}{x.contact ? ` (${x.contact})` : ''}</li>)}
                </ul>
              )}
            </div>
            <div className="admin-actions">
              <a className="btn link" href={`#/voice/${r.id}`}>↗</a>
              {r.status === 'published' && <button className="btn secondary" disabled={!!busy} onClick={() => act(r.id, 'hide')}>{v.adminHide}</button>}
              {r.status === 'hidden' && <button className="btn" disabled={!!busy} onClick={() => act(r.id, 'publish')}>{v.adminPublish}</button>}
              {r.status !== 'removed' && <button className="btn link" disabled={!!busy} onClick={() => act(r.id, 'remove')}>{v.adminRemove}</button>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
