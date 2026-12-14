import { useEffect, useState } from 'react';
import { client, errText, parseJson, publicClient } from '../client';
import { L, type Lang } from '../i18n';
import type { Session } from '../App';

// Lien d'invitation d'un instructeur (#/invite/<jeton>) : le stagiaire reçoit les livres choisis pour sa session, à son nom.
type Info = { ok: boolean; reason?: string; instructor?: string; label?: string; items?: string[] };

export default function InvitePage({ token, lang, session, onGroups }: { token: string; lang: Lang; session: Session | null; onGroups: () => void }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [terms, setTerms] = useState(false);
  const [news, setNews] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const T = {
    eyebrow: L(lang, { fr: 'Livres d’IAMA', en: 'IAMA books', pt: 'Livros da IAMA', es: 'Libros de IAMA', it: 'Libri di IAMA' }),
    title: (i: string) => L(lang, { fr: `${i} vous offre des livres`, en: `${i} is offering you books`, pt: `${i} oferece livros a você`, es: `${i} le ofrece libros`, it: `${i} le offre dei libri` }),
    session: L(lang, { fr: 'Session', en: 'Session', pt: 'Turma', es: 'Sesión', it: 'Sessione' }),
    book: { vol1: `${L(lang, { fr: 'Simulations d’avant-ventes gagnantes', en: 'Winning Pre-Sales Simulations', pt: 'Simulações de pré-venda vencedoras', es: 'Simulaciones de preventa ganadoras', it: 'Simulazioni di prevendita vincenti' })} · Volume 1`, vol2: `${L(lang, { fr: 'Simulations d’avant-ventes gagnantes', en: 'Winning Pre-Sales Simulations', pt: 'Simulações de pré-venda vencedoras', es: 'Simulaciones de preventa ganadoras', it: 'Simulazioni di prevendita vincenti' })} · Volume 2`, annex: L(lang, { fr: 'Créer ses propres simulations', en: 'Create Your Own Simulations', pt: 'Crie suas próprias simulações', es: 'Cree sus propias simulaciones', it: 'Crea le tue simulazioni' }) } as Record<string, string>,
    lead: L(lang, {
      fr: 'Des rendez-vous d’avant-vente cloud racontés en entier, avec l’architecture AWS proposée pour chacun. Vos livres seront à votre nom, pour votre usage personnel, et téléchargeables dès leur parution au printemps 2027.',
      en: 'Cloud pre-sales meetings told in full, each with its proposed AWS architecture. Your books will be in your name, for your personal use, and available for download when they come out in spring 2027.',
      pt: 'Reuniões de pré-venda em nuvem contadas na íntegra, cada uma com a arquitetura AWS proposta. Os seus livros estarão em seu nome, para uso pessoal, e poderão ser baixados no lançamento, no segundo trimestre de 2027.',
      es: 'Reuniones de preventa en la nube contadas íntegramente, cada una con la arquitectura AWS propuesta. Sus libros estarán a su nombre, para uso personal, y podrán descargarse cuando salgan, en el segundo trimestre de 2027.',
      it: 'Incontri di prevendita cloud raccontati integralmente, ciascuno con l’architettura AWS proposta. I suoi libri saranno a suo nome, per uso personale, e scaricabili all’uscita, nella primavera 2027.',
    }),
    name: L(lang, { fr: 'Nom complet', en: 'Full name', pt: 'Nome completo', es: 'Nombre completo', it: 'Nome completo' }),
    email: L(lang, { fr: 'Adresse e-mail', en: 'Email address', pt: 'E-mail', es: 'Correo electrónico', it: 'Indirizzo e-mail' }),
    terms: L(lang, {
      fr: 'J’accepte qu’IAMA conserve mon nom et mon e-mail pour gérer mon accès aux livres, avec la mention « invité par un instructeur ». Ces informations ne sont ni affichées ni transmises, et je peux me désinscrire à tout moment.',
      en: 'I agree that IAMA keeps my name and email to manage my access to the books, marked “invited by an instructor”. This information is never shown or shared, and I can unregister at any time.',
      pt: 'Aceito que a IAMA guarde o meu nome e e-mail para gerir o meu acesso aos livros, com a menção “convidado por um instrutor”. Essas informações não são exibidas nem compartilhadas, e posso cancelar a inscrição a qualquer momento.',
      es: 'Acepto que IAMA conserve mi nombre y mi correo para gestionar mi acceso a los libros, con la mención «invitado por un instructor». Esta información no se muestra ni se comparte, y puedo darme de baja en cualquier momento.',
      it: 'Accetto che IAMA conservi il mio nome e la mia e-mail per gestire il mio accesso ai libri, con la menzione «invitato da un istruttore». Queste informazioni non sono mostrate né condivise, e posso cancellarmi in qualsiasi momento.',
    }),
    news: L(lang, {
      fr: 'Je souhaite recevoir par e-mail les nouvelles d’IAMA : programmes de formation, nouveaux livres, relais de Voice of AAI. (Facultatif, modifiable à tout moment.)',
      en: 'I would like to receive IAMA news by email: training programs, new books, Voice of AAI highlights. (Optional, can be changed at any time.)',
      pt: 'Quero receber por e-mail as novidades da IAMA: programas de treinamento, novos livros, destaques do Voice of AAI. (Opcional, pode ser alterado a qualquer momento.)',
      es: 'Quiero recibir por correo las novedades de IAMA: programas de formación, nuevos libros, destacados de Voice of AAI. (Opcional, se puede cambiar en cualquier momento.)',
      it: 'Desidero ricevere via e-mail le novità di IAMA: programmi di formazione, nuovi libri, segnalazioni da Voice of AAI. (Facoltativo, modificabile in qualsiasi momento.)',
    }),
    accept: L(lang, { fr: 'Recevoir mes livres', en: 'Get my books', pt: 'Receber meus livros', es: 'Recibir mis libros', it: 'Ricevi i miei libri' }),
    signedIn: (e: string) => L(lang, { fr: `Vous êtes connecté avec ${e} : les livres seront ajoutés à ce compte.`, en: `You are signed in as ${e}: the books will be added to this account.`, pt: `Você está conectado como ${e}: os livros serão adicionados a esta conta.`, es: `Ha iniciado sesión como ${e}: los libros se añadirán a esta cuenta.`, it: `Ha effettuato l’accesso come ${e}: i libri saranno aggiunti a questo account.` }),
    haveAccount: L(lang, { fr: 'Vous avez déjà un compte iama.fr ?', en: 'Already have an iama.fr account?', pt: 'Já tem uma conta iama.fr?', es: '¿Ya tiene una cuenta de iama.fr?', it: 'Ha già un account iama.fr?' }),
    signIn: L(lang, { fr: 'Se connecter', en: 'Sign in', pt: 'Entrar', es: 'Iniciar sesión', it: 'Accedi' }),
    doneNew: L(lang, { fr: 'C’est fait. Un e-mail vous donne votre mot de passe temporaire : connectez-vous pour retrouver vos livres dans votre espace lecteur.', en: 'Done. An email gives you a temporary password: sign in to find your books in your reader area.', pt: 'Pronto. Um e-mail traz a sua senha temporária: entre para encontrar os seus livros no seu espaço de leitor.', es: 'Listo. Un correo le da su contraseña temporal: inicie sesión para encontrar sus libros en su espacio de lector.', it: 'Fatto. Un’e-mail le fornisce la password temporanea: acceda per trovare i suoi libri nel suo spazio lettore.' }),
    doneJoin: L(lang, { fr: 'C’est fait : les livres sont ajoutés à votre compte.', en: 'Done: the books are added to your account.', pt: 'Pronto: os livros foram adicionados à sua conta.', es: 'Listo: los libros se añadieron a su cuenta.', it: 'Fatto: i libri sono stati aggiunti al suo account.' }),
    exists: L(lang, { fr: 'Cette adresse a déjà un compte iama.fr. Connectez-vous, puis rouvrez ce lien pour ajouter les livres à votre compte.', en: 'This address already has an iama.fr account. Sign in, then open this link again to add the books to your account.', pt: 'Este endereço já tem uma conta iama.fr. Entre e depois abra este link de novo para adicionar os livros à sua conta.', es: 'Esta dirección ya tiene una cuenta de iama.fr. Inicie sesión y vuelva a abrir este enlace para añadir los libros a su cuenta.', it: 'Questo indirizzo ha già un account iama.fr. Acceda, poi riapra questo link per aggiungere i libri al suo account.' }),
    myArea: L(lang, { fr: 'Mon espace lecteur', en: 'My reader area', pt: 'Meu espaço de leitor', es: 'Mi espacio de lector', it: 'Il mio spazio lettore' }),
    reasons: {
      invalid: L(lang, { fr: 'Ce lien d’invitation n’existe pas. Vérifiez qu’il est complet.', en: 'This invitation link does not exist. Check that it is complete.', pt: 'Este link de convite não existe. Verifique se está completo.', es: 'Este enlace de invitación no existe. Compruebe que esté completo.', it: 'Questo link di invito non esiste. Verifichi che sia completo.' }),
      used: L(lang, { fr: 'Ce lien a déjà été utilisé. Chaque lien est personnel : demandez-en un à votre instructeur.', en: 'This link has already been used. Each link is personal: ask your instructor for one.', pt: 'Este link já foi usado. Cada link é pessoal: peça um ao seu instrutor.', es: 'Este enlace ya se usó. Cada enlace es personal: pida uno a su instructor.', it: 'Questo link è già stato usato. Ogni link è personale: ne chieda uno al suo istruttore.' }),
      expired: L(lang, { fr: 'Ce lien a expiré. Demandez-en un nouveau à votre instructeur.', en: 'This link has expired. Ask your instructor for a new one.', pt: 'Este link expirou. Peça um novo ao seu instrutor.', es: 'Este enlace caducó. Pida uno nuevo a su instructor.', it: 'Questo link è scaduto. Ne chieda uno nuovo al suo istruttore.' }),
      revoked: L(lang, { fr: 'Ce lien a été désactivé par votre instructeur.', en: 'This link was disabled by your instructor.', pt: 'Este link foi desativado pelo seu instrutor.', es: 'Su instructor desactivó este enlace.', it: 'Questo link è stato disattivato dal suo istruttore.' }),
      consent: L(lang, { fr: 'Cochez la case d’acceptation pour continuer.', en: 'Tick the agreement box to continue.', pt: 'Marque a caixa de aceite para continuar.', es: 'Marque la casilla de aceptación para continuar.', it: 'Spunti la casella di accettazione per continuare.' }),
      missing: L(lang, { fr: 'Remplissez tous les champs.', en: 'Fill in all fields.', pt: 'Preencha todos os campos.', es: 'Complete todos los campos.', it: 'Compili tutti i campi.' }),
    } as Record<string, string>,
    independent: L(lang, {
      fr: 'IAMA est un projet personnel, indépendant d’AWS et de votre organisme de formation. Ces livres ne sont pas des supports de cours officiels.',
      en: 'IAMA is a personal project, independent of AWS and of your training provider. These books are not official course material.',
      pt: 'A IAMA é um projeto pessoal, independente da AWS e do seu centro de treinamento. Estes livros não são material oficial de curso.',
      es: 'IAMA es un proyecto personal, independiente de AWS y de su centro de formación. Estos libros no son material oficial de curso.',
      it: 'IAMA è un progetto personale, indipendente da AWS e dal suo ente di formazione. Questi libri non sono materiale ufficiale dei corsi.',
    }),
    loading: L(lang, { fr: 'Chargement…', en: 'Loading…', pt: 'Carregando…', es: 'Cargando…', it: 'Caricamento…' }),
    error: L(lang, { fr: 'Une erreur est survenue. Réessayez.', en: 'Something went wrong. Please try again.', pt: 'Ocorreu um erro. Tente de novo.', es: 'Se produjo un error. Vuelva a intentarlo.', it: 'Si è verificato un errore. Riprovi.' }),
  };

  useEffect(() => {
    (async () => {
      const c = session ? client : publicClient;
      const r = await c.queries.inviteInfo({ token });
      if (r.errors?.length) throw new Error(r.errors[0].message);
      setInfo(parseJson(r.data) as Info);
    })().catch(() => setInfo({ ok: false, reason: 'invalid' }));
  }, [token, !!session]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!terms) return setError(T.reasons.consent);
    setBusy(true);
    try {
      if (session) {
        const r = await client.mutations.redeemInviteJoin({ input: JSON.stringify({ token, displayName: name, lang, terms: true, news }) });
        if (r.errors?.length) throw new Error(r.errors[0].message);
        const out = parseJson(r.data) as { ok: boolean; reason?: string };
        if (!out.ok) setError(T.reasons[out.reason ?? ''] ?? T.error); else { setDone(T.doneJoin); onGroups(); }
      } else {
        const r = await publicClient.mutations.redeemInvite({ input: JSON.stringify({ token, displayName: name, email, company, lang, terms: true, news }) });
        if (r.errors?.length) throw new Error(r.errors[0].message);
        const out = parseJson(r.data) as { ok: boolean; reason?: string; existing?: boolean };
        if (!out.ok) setError(T.reasons[out.reason ?? ''] ?? T.error); else setDone(out.existing ? T.exists : T.doneNew);
      }
    } catch (err) { setError(errText(err) || T.error); }
    setBusy(false);
  }

  return (
    <main className="page narrow">
      <p className="eyebrow">{T.eyebrow}</p>
      {!info ? <p className="muted">{T.loading}</p> : !info.ok ? (
        <div className="card"><p>{T.reasons[info.reason ?? 'invalid'] ?? T.reasons.invalid}</p></div>
      ) : done ? (
        <>
          <h1>{T.title(info.instructor ?? '')}</h1>
          <div className="card" role="status"><p>{done}</p><a className="btn" href={session ? '#/readers' : '#/readers/login'}>{session ? T.myArea : T.signIn}</a></div>
        </>
      ) : (
        <>
          <h1>{T.title(info.instructor ?? '')}</h1>
          <p className="small muted">{T.session} : {info.label}</p>
          <ul>{(info.items ?? []).map((i) => <li key={i}>{T.book[i] ?? i}</li>)}</ul>
          <p className="muted">{T.lead}</p>
          {session ? <p className="small">{T.signedIn(session.email)}</p> : <p className="small">{T.haveAccount} <a href="#/readers/login">{T.signIn}</a></p>}
          <form className="form card" onSubmit={submit}>
            {!session && <label>{T.email} *<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>}
            <label>{T.name} *<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={80} /></label>
            <label className="check"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} /> <span>{T.terms} *</span></label>
            <label className="check"><input type="checkbox" checked={news} onChange={(e) => setNews(e.target.checked)} /> <span>{T.news}</span></label>
            {!session && <label className="hp" aria-hidden="true">Company<input tabIndex={-1} autoComplete="off" value={company} onChange={(e) => setCompany(e.target.value)} /></label>}
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn" type="submit" disabled={busy}>{T.accept}</button>
          </form>
        </>
      )}
      <p className="small muted">{T.independent}</p>
    </main>
  );
}
