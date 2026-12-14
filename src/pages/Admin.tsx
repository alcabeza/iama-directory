import { useEffect, useState } from 'react';
import { client, errText, parseJson } from '../client';
import type { Lang } from '../i18n';
import { countryName, fmtDate, type Texts } from '../texts';
import VoiceAdmin from './VoiceAdmin';
import ReadersAdmin from './ReadersAdmin';
import CopiesAdmin from './CopiesAdmin';

type Row = {
  id: string; displayName: string; email?: string; country: string; status?: string; statusNote?: string; badgeUrl: string; badgeName?: string;
  badgeExpires?: string; checkedAt?: string; mode?: string; hidden?: boolean; createdAt?: string;
};

const ORDER: Record<string, number> = { review: 0, failed: 1, expired: 2, verified: 3 };

// Administration : fiches à valider en tête, puis toutes les fiches
export default function Admin({ t, lang }: { t: Texts; lang: Lang }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = async () => {
    try {
      const r = await client.queries.adminList();
      if (r.errors?.length) throw new Error(r.errors[0].message);
      setRows((parseJson(r.data) as Row[]).sort((a, b) => (ORDER[a.status ?? ''] ?? 9) - (ORDER[b.status ?? ''] ?? 9) || a.displayName.localeCompare(b.displayName)));
    } catch (e) { setError(errText(e) || t.error); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function act(id: string, action: string) {
    if (action === 'delete' && !window.confirm(t.removeConfirm)) return;
    setBusy(id + action);
    try {
      const r = await client.mutations.adminAction({ id, action });
      if (r.errors?.length) throw new Error(r.errors[0].message);
      await load();
    } catch (e) { setError(errText(e) || t.error); } finally { setBusy(''); }
  }

  return (
    <main className="page">
      <h1 className="title">{t.adminTitle}{rows ? ` (${rows.length})` : ''}</h1>
      {error && <p className="error">{error}</p>}
      {!rows && !error && <p className="muted">{t.loading}</p>}
      <div className="admin-list">
        {rows?.map((r) => (
          <div key={r.id} className={`card admin-row st-${r.status}`}>
            <div>
              <strong>{r.displayName}</strong> <span className="muted small">{countryName(r.country, lang)} · {r.email}</span>
              <div className="small">
                <span className="badge closed">{t.status[r.status ?? ''] ?? r.status}</span> {t.reasons[r.statusNote ?? ''] ?? ''}
                {r.hidden && <span className="badge live"> {t.hide}</span>}
              </div>
              <div className="muted small">
                {r.badgeName && `${r.badgeName} · `}
                {r.badgeExpires && `${t.expiresOn(fmtDate(r.badgeExpires, lang))} · `}
                {r.mode === 'public' ? t.modePublic : t.modePeers}
                {r.checkedAt && ` · ${t.lastCheck(fmtDate(r.checkedAt, lang))}`}
              </div>
            </div>
            <div className="admin-actions">
              <a className="btn link" href={r.badgeUrl} target="_blank" rel="noopener noreferrer">{t.openBadge}</a>
              {r.status !== 'verified' && <button className="btn" disabled={!!busy} onClick={() => act(r.id, 'approve')}>{t.approve}</button>}
              <button className="btn secondary" disabled={!!busy} onClick={() => act(r.id, 'recheck')}>{t.adminRecheck}</button>
              <button className="btn secondary" disabled={!!busy} onClick={() => act(r.id, r.hidden ? 'unhide' : 'hide')}>{r.hidden ? t.unhide : t.hide}</button>
              <button className="btn link" disabled={!!busy} onClick={() => act(r.id, 'delete')}>{t.remove}</button>
            </div>
          </div>
        ))}
      </div>
      <ReadersAdmin lang={lang} />
      <CopiesAdmin lang={lang} />
      <VoiceAdmin lang={lang} />
    </main>
  );
}
