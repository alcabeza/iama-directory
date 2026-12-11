import { Fragment, useEffect, useMemo, useState } from 'react';
import { client, errText, parseJson, publicClient } from '../client';
import { VOICE_LANGS, VOICE_LIMITS, VOICE_REACTIONS, VOICE_TAGS } from '../catalog';
import { htmlLang, type Lang } from '../i18n';
import { fmtDate } from '../texts';
import { voiceTexts, type VoiceTexts } from '../voiceTexts';
import type { Session } from '../App';

type Post = {
  id: string; title: string; body: string; lang: string; titleEn: string | null; bodyEn: string | null; titlePt?: string | null; bodyPt?: string | null; titleEs?: string | null; bodyEs?: string | null; titleIt?: string | null; bodyIt?: string | null; titleFr?: string | null; bodyFr?: string | null; tags: string[]; audience: 'public' | 'aai';
  createdAt: string; author: { anonymous: boolean; name?: string; slug?: string | null }; reactions: Record<string, number>; myReaction: string | null; mine: boolean;
};

const langName = (code: string, ui: Lang) => {
  try { return new Intl.DisplayNames([htmlLang(ui as Lang)], { type: 'language' }).of(code) ?? code; } catch { return code; }
};
const READ_KEY = 'voice-read';
type ReadMode = 'original' | 'fr' | 'en' | 'pt' | 'es' | 'it';
const TR = ['fr', 'en', 'pt', 'es', 'it'] as const;
type TrLang = (typeof TR)[number];
const sfx = (l: TrLang) => (l === 'fr' ? 'Fr' : l === 'en' ? 'En' : l === 'pt' ? 'Pt' : l === 'es' ? 'Es' : 'It');
const readPref = (): ReadMode => { try { const v = localStorage.getItem(READ_KEY); return (TR as readonly string[]).includes(v ?? '') ? (v as ReadMode) : 'original'; } catch { return 'original'; } };

// Texte brut : retours à la ligne conservés, liens rendus cliquables, aucun HTML interprété
function Body({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s<>"]+)/g);
  return <div className="voice-body">{parts.map((p, i) => /^https?:\/\//.test(p)
    ? <a key={i} href={p} target="_blank" rel="nofollow ugc noopener noreferrer">{p}</a>
    : <Fragment key={i}>{p}</Fragment>)}</div>;
}

function PostCard({ p, v, lang, trusted, read, onChange, solo }: { p: Post; v: VoiceTexts; lang: Lang; trusted: boolean; read: ReadMode; onChange: (p: Post | null) => void; solo?: boolean }) {
  const has = (l: TrLang) => p.lang !== l && !!(p as any)[`body${sfx(l)}`];
  const hasFr = has('fr'), hasEn = has('en'), hasPt = has('pt'), hasEs = has('es'), hasIt = has('it');
  // Version affichée : celle choisie par le lecteur quand elle existe, sinon l'original
  const pick = (r: ReadMode): ReadMode => (r !== 'original' && has(r) ? r : 'original');
  const [shownAs, setShownAs] = useState<ReadMode>(pick(read));
  useEffect(() => { setShownAs(pick(read)); }, [read, hasFr, hasEn, hasPt, hasEs, hasIt]); // eslint-disable-line react-hooks/exhaustive-deps
  const english = shownAs !== 'original';
  // Bouton de bascule : vers l'original, ou vers la langue de l'interface si une traduction existe, sinon l'anglais
  const alt: ReadMode = lang !== 'en' && has(lang as TrLang) ? (lang as TrLang) : hasEn ? 'en' : TR.find((l) => has(l)) ?? 'original';
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState('');
  const [contact, setContact] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const title: string = shownAs === 'original' ? p.title : (p as any)[`title${sfx(shownAs)}`] ?? p.title;
  const body: string = shownAs === 'original' ? p.body : (p as any)[`body${sfx(shownAs)}`] ?? p.body;

  async function react(kind: string) {
    if (!trusted || busy) return;
    setBusy(true);
    try {
      const r = await client.mutations.voiceReact({ id: p.id, kind });
      if (r.errors?.length) throw new Error(r.errors[0].message);
      onChange(parseJson(r.data));
    } catch (e) { setMsg(errText(e)); } finally { setBusy(false); }
  }
  async function remove() {
    if (!window.confirm(v.deleteConfirm)) return;
    const r = await client.mutations.voiceDelete({ id: p.id });
    if (r.errors?.length) { setMsg(r.errors[0].message); return; }
    onChange(null);
  }
  async function report() {
    setBusy(true);
    try {
      const args = { id: p.id, reason, contact: contact || null };
      const r = trusted || (await signedIn()) ? await client.mutations.voiceReport(args) : await publicClient.mutations.voiceReport(args);
      if (r.errors?.length) throw new Error(r.errors[0].message);
      setReporting(false); setReason(''); setContact(''); setMsg(v.reportDone);
    } catch (e) { setMsg(errText(e)); } finally { setBusy(false); }
  }
  const url = `${window.location.origin}/#/voice/${p.id}`;

  return (
    <article className={`voice-post ${solo ? 'solo' : ''}`}>
      <header className="voice-head">
        <div className="voice-author">
          {p.author.anonymous ? <span className="voice-anon">🛡 {v.anonymous}</span>
            : p.author.slug ? <a href={`https://directory.iama.fr/#/aai/${p.author.slug}`}><strong>{p.author.name}</strong></a> : <strong>{p.author.name}</strong>}
          <span className="muted small">{v.posted(fmtDate(p.createdAt, lang))}</span>
        </div>
        <span className={`voice-aud ${p.audience}`}>{v.audience[p.audience]}</span>
      </header>
      <h2 className="voice-title">{solo ? title : <a href={`#/voice/${p.id}`}>{title}</a>}</h2>
      <Body text={body} />
      {(hasFr || hasEn || hasPt || hasEs || hasIt || p.lang !== 'en') && (
        <p className="small muted voice-lang">
          {english ? v.translatedFrom(langName(p.lang, lang)) : v.writtenIn(langName(p.lang, lang))}
          {alt !== 'original' && <> · <button type="button" className="btn link" onClick={() => setShownAs(english ? 'original' : alt)}>{english ? v.showOriginal : alt === 'fr' ? v.showFrench : alt === 'pt' ? v.showPortuguese : alt === 'es' ? v.showSpanish : alt === 'it' ? v.showItalian : v.showEnglish}</button></>}
        </p>
      )}
      {p.tags.length > 0 && <div className="chips">{p.tags.map((t) => <span key={t} className="chip">{v.tags[t] ?? t}</span>)}</div>}
      <footer className="voice-foot">
        <div className="voice-reacts">
          {VOICE_REACTIONS.map((k) => (
            <button key={k} type="button" className={`voice-react ${p.myReaction === k ? 'on' : ''}`} disabled={!trusted || busy} title={trusted ? undefined : v.reactHint} onClick={() => react(k)}>
              {v.reactions[k]} <span>{p.reactions[k] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="voice-actions small">
          <button type="button" className="btn link" onClick={() => { navigator.clipboard?.writeText(url); setMsg(v.copied); }}>{v.share}</button>
          {p.mine ? <button type="button" className="btn link" onClick={remove}>{v.delete}</button>
            : <button type="button" className="btn link" onClick={() => setReporting(!reporting)}>{v.report}</button>}
        </div>
      </footer>
      {reporting && (
        <div className="voice-report">
          <strong className="small">{v.reportTitle}</strong>
          <textarea rows={3} maxLength={500} placeholder={v.reportReason} value={reason} onChange={(e) => setReason(e.target.value)} />
          {!trusted && <input type="email" placeholder={v.reportContact} value={contact} onChange={(e) => setContact(e.target.value)} />}
          <div><button type="button" className="btn" disabled={busy || reason.trim().length < 5} onClick={report}>{v.reportSend}</button> <button type="button" className="btn link" onClick={() => setReporting(false)}>{v.cancel}</button></div>
        </div>
      )}
      {msg && <p className="small ok-msg" role="status">{msg}</p>}
    </article>
  );
}

async function signedIn() {
  try { const { getCurrentUser } = await import('aws-amplify/auth'); await getCurrentUser(); return true; } catch { return false; }
}

function Composer({ v, lang, charterDone, onPosted }: { v: VoiceTexts; lang: Lang; charterDone: boolean; onPosted: (p: Post) => void }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [audience, setAudience] = useState<'aai' | 'public'>('aai');
  const [anonymous, setAnonymous] = useState(false);
  const [wlang, setWlang] = useState<string>(lang);
  const [charter, setCharter] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const r = await client.mutations.voiceCreate({ input: JSON.stringify({ title, body, tags, audience, anonymous, lang: wlang, charter }) });
      if (r.errors?.length) throw new Error(r.errors[0].message);
      const d = parseJson(r.data);
      if (!d.ok) { setError(v.errors[d.reason] ?? d.reason); return; }
      setTitle(''); setBody(''); setTags([]); onPosted(d.post);
    } catch (e2) { setError(errText(e2)); } finally { setBusy(false); }
  }

  return (
    <form className="card voice-composer form" onSubmit={submit}>
      <h2 className="subtitle">{v.composer}</h2>
      <label>{v.langLabel}
        <select value={wlang} onChange={(e) => setWlang(e.target.value)}>
          {VOICE_LANGS.map((l) => <option key={l} value={l}>{langName(l, lang)}</option>)}
        </select>
      </label>
      {wlang !== 'en' && <p className="small muted">{v.langHelp}</p>}
      <label>{v.title}<input maxLength={VOICE_LIMITS.title} value={title} onChange={(e) => setTitle(e.target.value)} required /></label>
      <label>{v.body}<textarea rows={7} maxLength={VOICE_LIMITS.body} value={body} onChange={(e) => setBody(e.target.value)} required /></label>
      <p className="small muted voice-count">{body.length} / {VOICE_LIMITS.body}</p>
      <fieldset className="multi">
        <legend>{v.tagsLabel}</legend>
        <div className="multi-grid">
          {VOICE_TAGS.map((t) => (
            <label key={t} className={`multi-opt ${tags.includes(t) ? 'on' : ''}`}>
              <input type="checkbox" checked={tags.includes(t)} disabled={!tags.includes(t) && tags.length >= 3} onChange={(e) => setTags(e.target.checked ? [...tags, t] : tags.filter((x) => x !== t))} />
              {v.tags[t]}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="voice-choice">
        <legend>{v.audienceLabel}</legend>
        {(['aai', 'public'] as const).map((a) => (
          <label key={a} className={`mode-opt ${audience === a ? 'on' : ''}`}>
            <input type="radio" name="aud" checked={audience === a} onChange={() => setAudience(a)} />
            <span><strong>{v.audience[a]}</strong><span className="small muted">{v.audienceText[a]}</span></span>
          </label>
        ))}
      </fieldset>
      <fieldset className="voice-choice">
        <legend>{v.authorLabel}</legend>
        <label className={`mode-opt ${!anonymous ? 'on' : ''}`}>
          <input type="radio" name="auth" checked={!anonymous} onChange={() => setAnonymous(false)} />
          <span><strong>{v.authorNamed}</strong><span className="small muted">{v.authorNamedText}</span></span>
        </label>
        <label className={`mode-opt ${anonymous ? 'on' : ''}`}>
          <input type="radio" name="auth" checked={anonymous} onChange={() => setAnonymous(true)} />
          <span><strong>{v.authorAnon}</strong><span className="small muted">{v.authorAnonText}</span></span>
        </label>
      </fieldset>
      {anonymous && <p className="small warn-msg">⚠ {v.anonWarning}</p>}
      {!charterDone && (
        <label className="check"><input type="checkbox" checked={charter} onChange={(e) => setCharter(e.target.checked)} /> <span>{v.charterAccept} <a href="#/voice/charter" target="_blank" rel="noopener">{v.charterLink}</a></span></label>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" type="submit" disabled={busy || (!charterDone && !charter)}>{busy ? v.publishing : v.publish}</button>
    </form>
  );
}

export function VoiceCharter({ lang }: { lang: Lang }) {
  const v = voiceTexts[lang];
  return (
    <main className="page narrow">
      <p className="small"><a href="#/voice">{v.back}</a></p>
      <h1 className="title">{v.charterTitle}</h1>
      <ol className="voice-charter">{v.charter.map((c, i) => <li key={i}>{c}</li>)}</ol>
    </main>
  );
}

// Fil de Voice of AAI, ou un post seul (#/voice/<id>)
export default function VoicePage({ lang, session, postId }: { lang: Lang; session: Session; postId?: string }) {
  const v = voiceTexts[lang];
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [solo, setSolo] = useState<Post | null | 'aai' | undefined>(undefined);
  const [trusted, setTrusted] = useState(false);
  const [charterDone, setCharterDone] = useState(true);
  const [writing, setWriting] = useState(false);
  const [tag, setTag] = useState('');
  const [read, setRead] = useState<ReadMode>(readPref);
  const [error, setError] = useState('');

  useEffect(() => { try { localStorage.setItem(READ_KEY, read); } catch { /* préférence non conservée */ } }, [read]);

  useEffect(() => {
    setError('');
    (async () => {
      if (postId) {
        const r = session ? await client.queries.voicePost({ id: postId }) : await publicClient.queries.publicVoicePost({ id: postId });
        if (r.errors?.length) throw new Error(r.errors[0].message);
        const d = parseJson(r.data);
        setSolo(d?.aaiOnly ? 'aai' : d ?? null);
        return;
      }
      const r = session ? await client.queries.voiceFeed() : await publicClient.queries.publicVoiceFeed();
      if (r.errors?.length) throw new Error(r.errors[0].message);
      const d = parseJson(r.data);
      setTrusted(!!d.trusted);
      setPosts(d.posts ?? []);
      if (d.trusted) {
        const m = await client.queries.getMyListing();
        setCharterDone(!!parseJson(m.data)?.listing?.voiceCharterAt);
      }
    })().catch((e) => setError(errText(e)));
  }, [postId, !!session]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => (posts ?? []).filter((p) => !tag || p.tags.includes(tag)), [posts, tag]);
  const replace = (id: string, p: Post | null) => setPosts((list) => (list ?? []).flatMap((x) => (x.id === id ? (p ? [p] : []) : [x])));
  const readSwitch = (
    <div className="voice-read small">
      <span>{v.readIn}</span>
      <div className="lang-switch view-switch" role="group">
        <button className={read === 'original' ? 'on' : ''} onClick={() => setRead('original')}>{v.readOriginal}</button>
        <button className={read === 'fr' ? 'on' : ''} onClick={() => setRead('fr')}>{v.readFrench}</button>
        <button className={read === 'en' ? 'on' : ''} onClick={() => setRead('en')}>{v.readEnglish}</button>
        <button className={read === 'pt' ? 'on' : ''} onClick={() => setRead('pt')}>{v.readPortuguese}</button>
        <button className={read === 'es' ? 'on' : ''} onClick={() => setRead('es')}>{v.readSpanish}</button>
        <button className={read === 'it' ? 'on' : ''} onClick={() => setRead('it')}>{v.readItalian}</button>
      </div>
    </div>
  );

  if (postId) {
    return (
      <main className="page narrow voice">
        <p className="small"><a href="#/voice">{v.back}</a></p>
        {readSwitch}
        {error && <p className="error">{error}</p>}
        {solo === undefined && !error && <p className="muted">…</p>}
        {solo === null && <p className="muted">{v.notFound}</p>}
        {solo === 'aai' && <div className="card"><p>{v.aaiOnlyPost}</p>{!session && <a className="btn" href="#/login">{v.signIn}</a>}</div>}
        {solo && solo !== 'aai' && <PostCard p={solo} v={v} lang={lang} trusted={!!session} read={read} solo onChange={(p) => setSolo(p)} />}
      </main>
    );
  }

  return (
    <main className="page narrow voice">
      <section className="home-hero voice-hero">
        <span className="home-eyebrow">{v.name}</span>
        <h1 className="title">{v.tagline}</h1>
        <p className="home-lead">{v.lead} <a href="#/voice/charter">{v.charterLink}</a></p>
        {trusted && !writing && <button className="btn" onClick={() => setWriting(true)}>{v.write}</button>}
        {session && !trusted && <p className="small muted">{v.needAai} <a href="#/me">{v.createListing}</a></p>}
      </section>
      {!session && <p className="ro-notice">{v.aaiOnlyNotice} <a href="#/login">{v.signIn}</a></p>}
      {writing && <Composer v={v} lang={lang} charterDone={charterDone} onPosted={(p) => { setPosts((l) => [p, ...(l ?? [])]); setWriting(false); setCharterDone(true); }} />}
      <div className="voice-tools">
        <select aria-label={v.feedAll} value={tag} onChange={(e) => setTag(e.target.value)}>
          <option value="">{v.feedAll}</option>
          {VOICE_TAGS.map((t) => <option key={t} value={t}>{v.tags[t]}</option>)}
        </select>
        {readSwitch}
      </div>
      {error && <p className="error">{error}</p>}
      {!posts && !error && <p className="muted">…</p>}
      {posts && shown.length === 0 && <p className="muted">{v.empty}</p>}
      <div className="voice-feed">
        {shown.map((p) => <PostCard key={p.id} p={p} v={v} lang={lang} trusted={trusted} read={read} onChange={(n) => replace(p.id, n)} />)}
      </div>
    </main>
  );
}
