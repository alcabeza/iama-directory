import { useEffect, useState } from 'react';
import { client, errText, parseJson } from '../client';
import { L, type Lang } from '../i18n';

// Espace instructeur (dans la bibliothèque) : offrir les livres aux stagiaires d'une session, par des liens personnels à usage unique.
type Link = { n: number; url: string; used: boolean; usedAt: string | null };
type Session = { id: string; label: string; items: string[]; createdAt: string; expiresAt: string; revoked: boolean; links: Link[] };
type Data = { month: { used: number; limit: number }; perSession: number; sessions: Session[] };
const BOOKS = ['vol1', 'vol2', 'annex'] as const;

export default function InstructorSpace({ lang, available }: { lang: Lang; available: string[] }) {
  // Seuls les livres déjà ouverts peuvent être offerts aux stagiaires.
  const offered = BOOKS.filter((b) => available.includes(b));
  const [data, setData] = useState<Data | null>(null);
  const [label, setLabel] = useState('');
  const [items, setItems] = useState<string[]>(offered);
  const [count, setCount] = useState(8);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState('');
  const [copied, setCopied] = useState('');

  const T = {
    title: L(lang, { fr: 'Offrir les livres à mes stagiaires', en: 'Offer the books to my trainees', pt: 'Oferecer os livros aos meus alunos', es: 'Ofrecer los libros a mis participantes', it: 'Offrire i libri ai miei corsisti' }),
    lead: L(lang, {
      fr: 'Pour chaque session, choisissez les livres et le nombre de stagiaires : vous recevez un lien personnel par stagiaire, à usage unique, valable 30 jours. Chaque stagiaire reçoit ses livres à son nom.',
      en: 'For each session, choose the books and the number of trainees: you get one personal link per trainee, single-use, valid for 30 days. Each trainee gets the books in their own name.',
      pt: 'Para cada turma, escolha os livros e o número de alunos: você recebe um link pessoal por aluno, de uso único, válido por 30 dias. Cada aluno recebe os livros em seu próprio nome.',
      es: 'Para cada sesión, elija los libros y el número de participantes: recibe un enlace personal por participante, de un solo uso, válido 30 días. Cada participante recibe los libros a su nombre.',
      it: 'Per ogni sessione, scelga i libri e il numero di corsisti: riceve un link personale per corsista, monouso, valido 30 giorni. Ogni corsista riceve i libri a suo nome.',
    }),
    label: L(lang, { fr: 'Nom de la session (pour vous)', en: 'Session name (for you)', pt: 'Nome da turma (para você)', es: 'Nombre de la sesión (para usted)', it: 'Nome della sessione (per lei)' }),
    labelPh: L(lang, { fr: 'Ex. Architecting on AWS · 12-14 janvier', en: 'E.g. Architecting on AWS · 12-14 January', pt: 'Ex.: Architecting on AWS · 12-14 de janeiro', es: 'Ej.: Architecting on AWS · 12-14 de enero', it: 'Es. Architecting on AWS · 12-14 gennaio' }),
    books: L(lang, { fr: 'Livres offerts', en: 'Books offered', pt: 'Livros oferecidos', es: 'Libros ofrecidos', it: 'Libri offerti' }),
    book: { vol1: 'Volume 1', vol2: 'Volume 2', annex: L(lang, { fr: 'Créer ses propres simulations', en: 'Create Your Own Simulations', pt: 'Crie suas próprias simulações', es: 'Cree sus propias simulaciones', it: 'Crea le tue simulazioni' }) } as Record<string, string>,
    count: (max: number) => L(lang, { fr: `Nombre de stagiaires (1 à ${max})`, en: `Number of trainees (1 to ${max})`, pt: `Número de alunos (1 a ${max})`, es: `Número de participantes (1 a ${max})`, it: `Numero di corsisti (da 1 a ${max})` }),
    quota: (u: number, l: number) => L(lang, { fr: `${u} lien(s) créé(s) ce mois-ci sur ${l}.`, en: `${u} link(s) created this month out of ${l}.`, pt: `${u} link(s) criado(s) este mês de ${l}.`, es: `${u} enlace(s) creado(s) este mes de ${l}.`, it: `${u} link creati questo mese su ${l}.` }),
    create: L(lang, { fr: 'Créer les liens', en: 'Create the links', pt: 'Criar os links', es: 'Crear los enlaces', it: 'Crea i link' }),
    sessions: L(lang, { fr: 'Mes sessions', en: 'My sessions', pt: 'Minhas turmas', es: 'Mis sesiones', it: 'Le mie sessioni' }),
    usedOf: (u: number, n: number) => L(lang, { fr: `${u} / ${n} utilisés`, en: `${u} / ${n} used`, pt: `${u} / ${n} usados`, es: `${u} / ${n} usados`, it: `${u} / ${n} usati` }),
    until: (d: string) => L(lang, { fr: `liens valables jusqu’au ${d}`, en: `links valid until ${d}`, pt: `links válidos até ${d}`, es: `enlaces válidos hasta el ${d}`, it: `link validi fino al ${d}` }),
    show: L(lang, { fr: 'Voir les liens', en: 'Show links', pt: 'Ver os links', es: 'Ver los enlaces', it: 'Vedi i link' }),
    hide: L(lang, { fr: 'Masquer', en: 'Hide', pt: 'Ocultar', es: 'Ocultar', it: 'Nascondi' }),
    copyAll: L(lang, { fr: 'Copier les liens libres', en: 'Copy unused links', pt: 'Copiar os links livres', es: 'Copiar los enlaces libres', it: 'Copia i link liberi' }),
    copiedTxt: L(lang, { fr: 'Copié', en: 'Copied', pt: 'Copiado', es: 'Copiado', it: 'Copiato' }),
    used: L(lang, { fr: 'utilisé', en: 'used', pt: 'usado', es: 'usado', it: 'usato' }),
    revoke: L(lang, { fr: 'Désactiver les liens restants', en: 'Disable remaining links', pt: 'Desativar os links restantes', es: 'Desactivar los enlaces restantes', it: 'Disattiva i link rimanenti' }),
    revokeConfirm: L(lang, { fr: 'Désactiver les liens non utilisés de cette session ? Les stagiaires déjà inscrits gardent leurs livres.', en: 'Disable the unused links of this session? Trainees already registered keep their books.', pt: 'Desativar os links não usados desta turma? Os alunos já inscritos mantêm os seus livros.', es: '¿Desactivar los enlaces no usados de esta sesión? Los participantes ya inscritos conservan sus libros.', it: 'Disattivare i link non usati di questa sessione? I corsisti già iscritti conservano i loro libri.' }),
    revoked: L(lang, { fr: 'liens désactivés', en: 'links disabled', pt: 'links desativados', es: 'enlaces desactivados', it: 'link disattivati' }),
    how: L(lang, {
      fr: 'Envoyez un lien différent à chaque stagiaire (par e-mail ou dans le chat de la session). Un lien ne sert qu’une fois.',
      en: 'Send a different link to each trainee (by email or in the session chat). A link works only once.',
      pt: 'Envie um link diferente para cada aluno (por e-mail ou no chat da turma). Um link funciona uma única vez.',
      es: 'Envíe un enlace distinto a cada participante (por correo o en el chat de la sesión). Un enlace solo sirve una vez.',
      it: 'Invii un link diverso a ogni corsista (via e-mail o nella chat della sessione). Un link vale una sola volta.',
    }),
    reasons: {
      quota: L(lang, { fr: 'Ce nombre dépasse votre limite mensuelle de liens.', en: 'This number exceeds your monthly link limit.', pt: 'Este número ultrapassa o seu limite mensal de links.', es: 'Este número supera su límite mensual de enlaces.', it: 'Questo numero supera il suo limite mensile di link.' }),
      missing: L(lang, { fr: 'Indiquez un nom de session, au moins un livre et un nombre de stagiaires.', en: 'Enter a session name, at least one book and a number of trainees.', pt: 'Informe um nome de turma, pelo menos um livro e um número de alunos.', es: 'Indique un nombre de sesión, al menos un libro y un número de participantes.', it: 'Indichi un nome di sessione, almeno un libro e un numero di corsisti.' }),
    } as Record<string, string>,
  };
  const fmt = (iso: string) => new Date(iso).toLocaleDateString({ fr: 'fr-FR', en: 'en-GB', pt: 'pt-BR', es: 'es-419', it: 'it-IT' }[lang], { day: 'numeric', month: 'long' });

  const load = async () => {
    const r = await client.queries.mySessions();
    if (r.errors?.length) throw new Error(r.errors[0].message);
    setData(parseJson(r.data) as Data);
  };
  useEffect(() => { load().catch((e) => setError(errText(e))); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const r = await client.mutations.createSession({ input: JSON.stringify({ label, items, count, lang }) });
      if (r.errors?.length) throw new Error(r.errors[0].message);
      const out = parseJson(r.data) as { ok: boolean; reason?: string; id?: string };
      if (!out.ok) setError(T.reasons[out.reason ?? ''] ?? 'Error');
      else { setLabel(''); await load(); setOpen(out.id ?? ''); }
    } catch (err) { setError(errText(err)); }
    setBusy(false);
  }
  async function revoke(id: string) {
    if (!window.confirm(T.revokeConfirm)) return;
    setBusy(true);
    try { await client.mutations.revokeSession({ id }); await load(); } catch (err) { setError(errText(err)); }
    setBusy(false);
  }
  const copy = async (s: Session) => {
    const text = s.links.filter((l) => !l.used).map((l) => l.url).join('\n');
    try { await navigator.clipboard.writeText(text); setCopied(s.id); setTimeout(() => setCopied(''), 2000); } catch { /* presse-papiers refusé */ }
  };

  if (!data) return error ? <p className="error">{error}</p> : null;
  const left = Math.max(0, data.month.limit - data.month.used);
  return (
    <>
      <div className="card">
        <h2 className="card-title">{T.title}</h2>
        <p className="small">{T.lead}</p>
        <form className="form" onSubmit={create}>
          <label>{T.label} *<input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={T.labelPh} maxLength={120} required /></label>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="small"><strong>{T.books}</strong></legend>
            {offered.map((b) => (
              <label key={b} className="check"><input type="checkbox" checked={items.includes(b)} onChange={(e) => setItems(e.target.checked ? [...items, b] : items.filter((x) => x !== b))} /> <span>{T.book[b]}</span></label>
            ))}
          </fieldset>
          <label>{T.count(Math.min(data.perSession, left))}<input type="number" min={1} max={Math.min(data.perSession, left)} value={count} onChange={(e) => setCount(Number(e.target.value))} required /></label>
          <p className="small muted">{T.quota(data.month.used, data.month.limit)}</p>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn" type="submit" disabled={busy || left === 0}>{T.create}</button>
        </form>
      </div>
      {data.sessions.length > 0 && (
        <div className="card">
          <h2 className="card-title">{T.sessions}</h2>
          {data.sessions.map((s) => {
            const used = s.links.filter((l) => l.used).length;
            return (
              <div key={s.id} style={{ borderTop: '1px solid var(--field-line)', padding: '10px 0' }}>
                <strong>{s.label}</strong>
                <div className="small muted">
                  {s.items.map((i) => T.book[i]).join(' · ')} · {T.usedOf(used, s.links.length)} · {s.revoked ? T.revoked : T.until(fmt(s.expiresAt))}
                </div>
                <p style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '8px 0 0' }}>
                  <button type="button" className="btn small secondary" onClick={() => setOpen(open === s.id ? '' : s.id)}>{open === s.id ? T.hide : T.show}</button>
                  {!s.revoked && <button type="button" className="btn small secondary" onClick={() => copy(s)}>{copied === s.id ? T.copiedTxt : T.copyAll}</button>}
                  {!s.revoked && used < s.links.length && <button type="button" className="btn small link" disabled={busy} onClick={() => revoke(s.id)}>{T.revoke}</button>}
                </p>
                {open === s.id && (
                  <>
                    <p className="small muted">{T.how}</p>
                    <ol className="small" style={{ wordBreak: 'break-all' }}>
                      {s.links.map((l) => <li key={l.n} style={{ opacity: l.used || s.revoked ? 0.5 : 1 }}>{l.used ? `${T.used} · ` : ''}<code>{l.url}</code></li>)}
                    </ol>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
