import { useEffect, useState } from 'react';
import { client, errText, parseJson, publicClient } from '../client';
import { L, type Lang } from '../i18n';
import type { Session } from '../App';

// Espace lecteur (#/readers) : référentiel des lecteurs certifiés AWS, pour les livres d'IAMA.
// Séparé de l'annuaire : pas de fiche, rien n'est affiché aux autres. La vérification Credly se fait côté serveur.
type Reader = {
  displayName: string; credlyUrl: string; status: string; statusNote?: string; certifications: string[]; certExpires?: string | null;
  verifiedAt?: string | null; checkedAt?: string | null; newsConsent: boolean; newsConsentAt?: string | null;
  source?: string; invitedBy?: string | null; allowedItems?: string[] | null;
};

const fmt = (iso: string | null | undefined, lang: Lang) =>
  iso ? new Date(iso).toLocaleDateString({ fr: 'fr-FR', en: 'en-GB', pt: 'pt-BR', es: 'es-419', it: 'it-IT' }[lang], { day: 'numeric', month: 'long', year: 'numeric' }) : '';

function texts(lang: Lang) {
  return {
    eyebrow: L(lang, { fr: 'Livres d’IAMA', en: 'IAMA books', pt: 'Livros da IAMA', es: 'Libros de IAMA', it: 'Libri di IAMA' }),
    title: L(lang, { fr: 'Espace lecteur', en: 'Reader area', pt: 'Espaço do leitor', es: 'Espacio de lector', it: 'Spazio lettore' }),
    lead: L(lang, {
      fr: 'Les volumes 1 et 2 de « Simulations d’avant-ventes gagnantes » et leur complément sont offerts aux personnes titulaires d’au moins une certification AWS active. Inscrivez-vous avec votre profil Credly : la vérification est automatique.',
      en: 'Volumes 1 and 2 of “Winning Pre-Sales Simulations” and their companion are offered to anyone holding at least one active AWS certification. Register with your Credly profile: the check is automatic.',
      pt: 'Os volumes 1 e 2 de “Simulações de pré-venda vencedoras” e o seu complemento são oferecidos a quem tem pelo menos uma certificação AWS ativa. Inscreva-se com o seu perfil Credly: a verificação é automática.',
      es: 'Los volúmenes 1 y 2 de «Simulaciones de preventa ganadoras» y su complemento se ofrecen a quienes tienen al menos una certificación AWS activa. Inscríbase con su perfil de Credly: la verificación es automática.',
      it: 'I volumi 1 e 2 di «Simulazioni di prevendita vincenti» e il loro complemento sono offerti a chi ha almeno una certificazione AWS attiva. Si iscriva con il suo profilo Credly: la verifica è automatica.',
    }),
    when: L(lang, {
      fr: 'Les livres seront téléchargeables ici à partir de 2027, chacun à votre nom. Vous pouvez vous inscrire dès maintenant.',
      en: 'The books will be available for download here from 2027, each in your name. You can register now.',
      pt: 'Os livros poderão ser baixados aqui a partir de 2027, cada um em seu nome. Você já pode se inscrever.',
      es: 'Los libros podrán descargarse aquí a partir de 2027, cada uno a su nombre. Ya puede inscribirse.',
      it: 'I libri saranno scaricabili qui dal 2027, ciascuno a suo nome. Può iscriversi già da ora.',
    }),
    haveAccount: L(lang, { fr: 'Vous avez déjà un compte iama.fr (annuaire, outils formateurs) ?', en: 'Already have an iama.fr account (directory, trainer tools)?', pt: 'Já tem uma conta iama.fr (diretório, ferramentas para instrutores)?', es: '¿Ya tiene una cuenta de iama.fr (directorio, herramientas para instructores)?', it: 'Ha già un account iama.fr (directory, strumenti per istruttori)?' }),
    signIn: L(lang, { fr: 'Se connecter', en: 'Sign in', pt: 'Entrar', es: 'Iniciar sesión', it: 'Accedi' }),
    name: L(lang, { fr: 'Nom complet (comme sur Credly)', en: 'Full name (as on Credly)', pt: 'Nome completo (como no Credly)', es: 'Nombre completo (como en Credly)', it: 'Nome completo (come su Credly)' }),
    email: L(lang, { fr: 'Adresse e-mail', en: 'Email address', pt: 'E-mail', es: 'Correo electrónico', it: 'Indirizzo e-mail' }),
    credly: L(lang, { fr: 'Adresse de votre profil Credly public', en: 'Address of your public Credly profile', pt: 'Endereço do seu perfil público no Credly', es: 'Dirección de su perfil público de Credly', it: 'Indirizzo del suo profilo Credly pubblico' }),
    credlyHelp: L(lang, {
      fr: 'Par exemple https://www.credly.com/users/votre-nom. L’adresse d’un badge « AWS Certified » fonctionne aussi. Le profil doit être public.',
      en: 'For example https://www.credly.com/users/your-name. The address of an “AWS Certified” badge works too. The profile must be public.',
      pt: 'Por exemplo https://www.credly.com/users/seu-nome. O endereço de um badge “AWS Certified” também funciona. O perfil precisa ser público.',
      es: 'Por ejemplo https://www.credly.com/users/su-nombre. También sirve la dirección de un badge «AWS Certified». El perfil debe ser público.',
      it: 'Per esempio https://www.credly.com/users/il-suo-nome. Va bene anche l’indirizzo di un badge «AWS Certified». Il profilo deve essere pubblico.',
    }),
    terms: L(lang, {
      fr: 'J’accepte qu’IAMA conserve mon nom, mon e-mail et mes certifications AWS publiques pour gérer mon accès aux livres. Ces informations ne sont ni affichées ni transmises, et je peux me désinscrire à tout moment.',
      en: 'I agree that IAMA keeps my name, email and public AWS certifications to manage my access to the books. This information is never shown or shared, and I can unregister at any time.',
      pt: 'Aceito que a IAMA guarde o meu nome, e-mail e certificações AWS públicas para gerir o meu acesso aos livros. Essas informações não são exibidas nem compartilhadas, e posso cancelar a inscrição a qualquer momento.',
      es: 'Acepto que IAMA conserve mi nombre, mi correo y mis certificaciones AWS públicas para gestionar mi acceso a los libros. Esta información no se muestra ni se comparte, y puedo darme de baja en cualquier momento.',
      it: 'Accetto che IAMA conservi il mio nome, la mia e-mail e le mie certificazioni AWS pubbliche per gestire il mio accesso ai libri. Queste informazioni non sono mostrate né condivise, e posso cancellarmi in qualsiasi momento.',
    }),
    news: L(lang, {
      fr: 'Je souhaite recevoir par e-mail les nouvelles d’IAMA : programmes de formation, nouveaux livres, relais de Voice of AAI. (Facultatif, modifiable à tout moment.)',
      en: 'I would like to receive IAMA news by email: training programs, new books, Voice of AAI highlights. (Optional, can be changed at any time.)',
      pt: 'Quero receber por e-mail as novidades da IAMA: programas de treinamento, novos livros, destaques do Voice of AAI. (Opcional, pode ser alterado a qualquer momento.)',
      es: 'Quiero recibir por correo las novedades de IAMA: programas de formación, nuevos libros, destacados de Voice of AAI. (Opcional, se puede cambiar en cualquier momento.)',
      it: 'Desidero ricevere via e-mail le novità di IAMA: programmi di formazione, nuovi libri, segnalazioni da Voice of AAI. (Facoltativo, modificabile in qualsiasi momento.)',
    }),
    submit: L(lang, { fr: 'Vérifier et m’inscrire', en: 'Check and register', pt: 'Verificar e me inscrever', es: 'Verificar e inscribirme', it: 'Verifica e iscriviti' }),
    join: L(lang, { fr: 'Rejoindre les lecteurs', en: 'Join the readers', pt: 'Entrar para os leitores', es: 'Unirme a los lectores', it: 'Unisciti ai lettori' }),
    joinLead: L(lang, { fr: 'Votre compte iama.fr est reconnu. Indiquez votre profil Credly pour rejoindre les lecteurs.', en: 'Your iama.fr account is recognized. Enter your Credly profile to join the readers.', pt: 'A sua conta iama.fr foi reconhecida. Informe o seu perfil Credly para entrar para os leitores.', es: 'Su cuenta de iama.fr está reconocida. Indique su perfil de Credly para unirse a los lectores.', it: 'Il suo account iama.fr è riconosciuto. Indichi il suo profilo Credly per unirsi ai lettori.' }),
    checking: L(lang, { fr: 'Vérification sur Credly…', en: 'Checking Credly…', pt: 'Verificando no Credly…', es: 'Verificando en Credly…', it: 'Verifica su Credly…' }),
    loading: L(lang, { fr: 'Chargement…', en: 'Loading…', pt: 'Carregando…', es: 'Cargando…', it: 'Caricamento…' }),
    doneVerified: L(lang, { fr: 'C’est fait : votre certification AWS est vérifiée. Un e-mail vous donne votre mot de passe temporaire pour vous connecter.', en: 'Done: your AWS certification is verified. An email gives you a temporary password to sign in.', pt: 'Pronto: a sua certificação AWS foi verificada. Um e-mail traz a sua senha temporária para entrar.', es: 'Listo: su certificación AWS está verificada. Un correo le da su contraseña temporal para iniciar sesión.', it: 'Fatto: la sua certificazione AWS è verificata. Un’e-mail le fornisce la password temporanea per accedere.' }),
    doneReview: L(lang, { fr: 'Inscription reçue. Le nom de votre profil Credly diffère de celui saisi : il sera vérifié à la main sous quelques jours. Un e-mail vous donne déjà vos identifiants.', en: 'Registration received. The name on your Credly profile differs from the one entered: it will be checked by hand within a few days. An email already gives you your sign-in details.', pt: 'Inscrição recebida. O nome do seu perfil Credly é diferente do informado: será verificado manualmente em alguns dias. Um e-mail já traz os seus dados de acesso.', es: 'Inscripción recibida. El nombre de su perfil de Credly no coincide con el indicado: se verificará a mano en unos días. Un correo ya le da sus datos de acceso.', it: 'Iscrizione ricevuta. Il nome del suo profilo Credly è diverso da quello inserito: sarà verificato a mano entro pochi giorni. Un’e-mail le fornisce già i dati di accesso.' }),
    exists: L(lang, { fr: 'Cette adresse a déjà un compte iama.fr. Connectez-vous, puis indiquez votre profil Credly pour rejoindre les lecteurs.', en: 'This address already has an iama.fr account. Sign in, then enter your Credly profile to join the readers.', pt: 'Este endereço já tem uma conta iama.fr. Entre e depois informe o seu perfil Credly para entrar para os leitores.', es: 'Esta dirección ya tiene una cuenta de iama.fr. Inicie sesión y luego indique su perfil de Credly para unirse a los lectores.', it: 'Questo indirizzo ha già un account iama.fr. Acceda, poi indichi il suo profilo Credly per unirsi ai lettori.' }),
    status: {
      verified: L(lang, { fr: 'Certification vérifiée', en: 'Certification verified', pt: 'Certificação verificada', es: 'Certificación verificada', it: 'Certificazione verificata' }),
      review: L(lang, { fr: 'Vérification manuelle en cours', en: 'Manual check in progress', pt: 'Verificação manual em andamento', es: 'Verificación manual en curso', it: 'Verifica manuale in corso' }),
      expired: L(lang, { fr: 'Aucune certification active', en: 'No active certification', pt: 'Nenhuma certificação ativa', es: 'Ninguna certificación activa', it: 'Nessuna certificazione attiva' }),
      failed: L(lang, { fr: 'Non vérifié', en: 'Not verified', pt: 'Não verificado', es: 'No verificado', it: 'Non verificato' }),
    } as Record<string, string>,
    reasons: {
      noCert: L(lang, { fr: 'Aucune certification « AWS Certified » sur ce profil Credly.', en: 'No “AWS Certified” certification on this Credly profile.', pt: 'Nenhuma certificação “AWS Certified” neste perfil Credly.', es: 'Ninguna certificación «AWS Certified» en este perfil de Credly.', it: 'Nessuna certificazione «AWS Certified» su questo profilo Credly.' }),
      expired: L(lang, { fr: 'Vos certifications AWS sur Credly sont toutes expirées.', en: 'All your AWS certifications on Credly have expired.', pt: 'Todas as suas certificações AWS no Credly expiraram.', es: 'Todas sus certificaciones AWS en Credly están vencidas.', it: 'Tutte le sue certificazioni AWS su Credly sono scadute.' }),
      revoked: L(lang, { fr: 'Ce badge a été révoqué.', en: 'This badge was revoked.', pt: 'Este badge foi revogado.', es: 'Este badge fue revocado.', it: 'Questo badge è stato revocato.' }),
      unreadable: L(lang, { fr: 'Credly n’a pas répondu ou le profil n’est pas public. Réessayez dans quelques minutes.', en: 'Credly did not respond or the profile is not public. Try again in a few minutes.', pt: 'O Credly não respondeu ou o perfil não é público. Tente de novo em alguns minutos.', es: 'Credly no respondió o el perfil no es público. Vuelva a intentarlo en unos minutos.', it: 'Credly non ha risposto o il profilo non è pubblico. Riprovi tra qualche minuto.' }),
      badUrl: L(lang, { fr: 'Adresse Credly non reconnue : collez l’adresse de votre profil (credly.com/users/…) ou d’un badge.', en: 'Credly address not recognized: paste your profile address (credly.com/users/…) or a badge address.', pt: 'Endereço Credly não reconhecido: cole o endereço do seu perfil (credly.com/users/…) ou de um badge.', es: 'Dirección de Credly no reconocida: pegue la dirección de su perfil (credly.com/users/…) o de un badge.', it: 'Indirizzo Credly non riconosciuto: incolli l’indirizzo del suo profilo (credly.com/users/…) o di un badge.' }),
      taken: L(lang, { fr: 'Ce profil Credly est déjà inscrit. Connectez-vous avec le compte correspondant.', en: 'This Credly profile is already registered. Sign in with the matching account.', pt: 'Este perfil Credly já está inscrito. Entre com a conta correspondente.', es: 'Este perfil de Credly ya está inscrito. Inicie sesión con la cuenta correspondiente.', it: 'Questo profilo Credly è già iscritto. Acceda con l’account corrispondente.' }),
      missing: L(lang, { fr: 'Remplissez tous les champs.', en: 'Fill in all fields.', pt: 'Preencha todos os campos.', es: 'Complete todos los campos.', it: 'Compili tutti i campi.' }),
      consent: L(lang, { fr: 'Cochez la case d’acceptation pour continuer.', en: 'Tick the agreement box to continue.', pt: 'Marque a caixa de aceite para continuar.', es: 'Marque la casilla de aceptación para continuar.', it: 'Spunti la casella di accettazione per continuare.' }),
      nameMismatch: '', ok: '', admin: '',
    } as Record<string, string>,
    invited: (i: string) => L(lang, { fr: `Invité par un instructeur : ${i}`, en: `Invited by an instructor: ${i}`, pt: `Convidado por um instrutor: ${i}`, es: `Invitado por un instructor: ${i}`, it: `Invitato da un istruttore: ${i}` }),
    books: L(lang, { fr: 'Livres offerts', en: 'Books offered', pt: 'Livros oferecidos', es: 'Libros ofrecidos', it: 'Libri offerti' }),
    bookName: { vol1: 'Volume 1', vol2: 'Volume 2', annex: L(lang, { fr: 'Créer ses propres simulations', en: 'Create Your Own Simulations', pt: 'Crie suas próprias simulações', es: 'Cree sus propias simulaciones', it: 'Crea le tue simulazioni' }) } as Record<string, string>,
    certs: L(lang, { fr: 'Certifications AWS actives', en: 'Active AWS certifications', pt: 'Certificações AWS ativas', es: 'Certificaciones AWS activas', it: 'Certificazioni AWS attive' }),
    nextExpiry: (d: string) => L(lang, { fr: `Prochaine échéance : ${d}`, en: `Next expiry: ${d}`, pt: `Próximo vencimento: ${d}`, es: `Próximo vencimiento: ${d}`, it: `Prossima scadenza: ${d}` }),
    checked: (d: string) => L(lang, { fr: `Dernière vérification : ${d}. Elle est refaite chaque mois.`, en: `Last checked: ${d}. It is done again every month.`, pt: `Última verificação: ${d}. Ela é refeita todo mês.`, es: `Última verificación: ${d}. Se repite cada mes.`, it: `Ultima verifica: ${d}. Viene ripetuta ogni mese.` }),
    recheck: L(lang, { fr: 'Revérifier', en: 'Check again', pt: 'Verificar de novo', es: 'Verificar de nuevo', it: 'Verifica di nuovo' }),
    change: L(lang, { fr: 'Changer d’adresse Credly', en: 'Change Credly address', pt: 'Alterar endereço Credly', es: 'Cambiar dirección de Credly', it: 'Cambia indirizzo Credly' }),
    save: L(lang, { fr: 'Enregistrer', en: 'Save', pt: 'Salvar', es: 'Guardar', it: 'Salva' }),
    newsTitle: L(lang, { fr: 'Nouvelles d’IAMA', en: 'IAMA news', pt: 'Novidades da IAMA', es: 'Novedades de IAMA', it: 'Novità di IAMA' }),
    newsSince: (d: string) => L(lang, { fr: `Choix enregistré le ${d}.`, en: `Choice saved on ${d}.`, pt: `Escolha registrada em ${d}.`, es: `Elección guardada el ${d}.`, it: `Scelta registrata il ${d}.` }),
    leave: L(lang, { fr: 'Me désinscrire', en: 'Unregister', pt: 'Cancelar inscrição', es: 'Darme de baja', it: 'Cancellami' }),
    leaveConfirm: L(lang, { fr: 'Vous désinscrire des lecteurs ? Vos informations de lecteur seront effacées.', en: 'Unregister from the readers? Your reader information will be erased.', pt: 'Cancelar a inscrição de leitor? As suas informações de leitor serão apagadas.', es: '¿Darse de baja de los lectores? Su información de lector se borrará.', it: 'Cancellarsi dai lettori? Le sue informazioni di lettore saranno cancellate.' }),
    left: L(lang, { fr: 'Vous êtes désinscrit. Vos informations de lecteur sont effacées.', en: 'You are unregistered. Your reader information is erased.', pt: 'A sua inscrição foi cancelada. As suas informações de leitor foram apagadas.', es: 'Se ha dado de baja. Su información de lector está borrada.', it: 'La sua iscrizione è cancellata. Le sue informazioni di lettore sono state eliminate.' }),
    independent: L(lang, {
      fr: 'IAMA est un projet personnel, indépendant d’AWS. Ces livres ne sont pas des supports officiels et ne font la promotion d’aucun produit. Credly sert seulement à vérifier une certification publique.',
      en: 'IAMA is a personal project, independent of AWS. These books are not official material and promote no product. Credly is used only to check a public certification.',
      pt: 'A IAMA é um projeto pessoal, independente da AWS. Estes livros não são material oficial e não promovem nenhum produto. O Credly serve apenas para verificar uma certificação pública.',
      es: 'IAMA es un proyecto personal, independiente de AWS. Estos libros no son material oficial y no promocionan ningún producto. Credly solo sirve para verificar una certificación pública.',
      it: 'IAMA è un progetto personale, indipendente da AWS. Questi libri non sono materiale ufficiale e non promuovono alcun prodotto. Credly serve solo a verificare una certificazione pubblica.',
    }),
    error: L(lang, { fr: 'Une erreur est survenue. Réessayez.', en: 'Something went wrong. Please try again.', pt: 'Ocorreu um erro. Tente de novo.', es: 'Se produjo un error. Vuelva a intentarlo.', it: 'Si è verificato un errore. Riprovi.' }),
  };
}

function CredlyFields({ T, name, setName, url, setUrl, terms, setTerms, news, setNews }: {
  T: ReturnType<typeof texts>; name: string; setName: (v: string) => void; url: string; setUrl: (v: string) => void;
  terms: boolean; setTerms: (v: boolean) => void; news: boolean; setNews: (v: boolean) => void;
}) {
  return (
    <>
      <label>{T.name} *<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={80} /></label>
      <label>{T.credly} *
        <input type="url" inputMode="url" placeholder="https://www.credly.com/users/…" value={url} onChange={(e) => setUrl(e.target.value)} required />
        <span className="small">{T.credlyHelp}</span>
      </label>
      <label className="check"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} /> <span>{T.terms} *</span></label>
      <label className="check"><input type="checkbox" checked={news} onChange={(e) => setNews(e.target.checked)} /> <span>{T.news}</span></label>
    </>
  );
}

export default function ReaderPage({ lang, session, onGroups }: { lang: Lang; session: Session | null; onGroups: () => void }) {
  const T = texts(lang);
  const [reader, setReader] = useState<Reader | null | undefined>(session ? undefined : null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [url, setUrl] = useState('');
  const [company, setCompany] = useState(''); // champ piège
  const [terms, setTerms] = useState(false);
  const [news, setNews] = useState(false); // jamais coché par défaut
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [editUrl, setEditUrl] = useState(false);

  useEffect(() => {
    if (!session) { setReader(null); return; }
    (async () => {
      const r = await client.queries.getMyReader();
      if (r.errors?.length) throw new Error(r.errors[0].message);
      setReader(parseJson(r.data) ?? null);
    })().catch((e) => { setError(errText(e) || T.error); setReader(null); });
  }, [session?.email]); // eslint-disable-line react-hooks/exhaustive-deps

  const reason = (k?: string) => T.reasons[k ?? ''] || T.error;

  async function register(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!terms) return setError(T.reasons.consent);
    setBusy(true);
    try {
      const r = await publicClient.mutations.readerRegister({ input: JSON.stringify({ displayName: name, email, credlyUrl: url, company, lang, terms: true, news }) });
      if (r.errors?.length) throw new Error(r.errors[0].message);
      const out = parseJson(r.data) as { ok: boolean; reason?: string; existing?: boolean; status?: string };
      if (!out.ok) setError(reason(out.reason));
      else if (out.existing) setDone(T.exists);
      else setDone(out.status === 'verified' ? T.doneVerified : T.doneReview);
    } catch (err) { setError(errText(err) || T.error); }
    setBusy(false);
  }

  async function join(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!terms) return setError(T.reasons.consent);
    setBusy(true);
    try {
      const r = await client.mutations.readerJoin({ input: JSON.stringify({ displayName: name, credlyUrl: url, lang, terms: true, news }) });
      if (r.errors?.length) throw new Error(r.errors[0].message);
      const out = parseJson(r.data) as { ok: boolean; reason?: string; reader?: Reader };
      if (!out.ok) setError(reason(out.reason));
      else { setReader(out.reader ?? null); onGroups(); }
    } catch (err) { setError(errText(err) || T.error); }
    setBusy(false);
  }

  async function save(patch: Record<string, unknown>) {
    setError('');
    setBusy(true);
    try {
      const r = await client.mutations.saveMyReader({ input: JSON.stringify({ lang, ...patch }) });
      if (r.errors?.length) throw new Error(r.errors[0].message);
      const out = parseJson(r.data) as { ok: boolean; reason?: string; reader?: Reader };
      if (out.reader) setReader(out.reader);
      if (!out.ok) setError(reason(out.reason));
      else if (out.reader?.statusNote && !['ok', 'admin', 'nameMismatch'].includes(out.reader.statusNote)) setError(reason(out.reader.statusNote));
      else setEditUrl(false);
      onGroups();
    } catch (err) { setError(errText(err) || T.error); }
    setBusy(false);
  }

  async function leave() {
    if (!window.confirm(T.leaveConfirm)) return;
    setBusy(true);
    try {
      const r = await client.mutations.deleteMyReader();
      if (r.errors?.length) throw new Error(r.errors[0].message);
      setReader(null);
      setDone(T.left);
      onGroups();
    } catch (err) { setError(errText(err) || T.error); }
    setBusy(false);
  }

  return (
    <main className="page narrow">
      <p className="eyebrow">{T.eyebrow}</p>
      <h1>{T.title}</h1>
      {!reader && <p className="muted">{T.lead}</p>}
      <p className="small">{T.when}</p>

      {done ? (
        <div className="card" role="status"><p>{done}</p>{!session && <a className="btn" href="#/readers/login">{T.signIn}</a>}</div>
      ) : reader === undefined ? (
        <p className="muted">{T.loading}</p>
      ) : reader ? (
        <>
          <div className="card">
            <h2 className="card-title">{reader.displayName}</h2>
            {reader.source === 'instructor' ? (
              <>
                <p><span className="badge live">{T.invited(reader.invitedBy ?? '')}</span></p>
                {!!reader.allowedItems?.length && <p className="small"><strong>{T.books}</strong> : {reader.allowedItems.map((i) => T.bookName[i] ?? i).join(' · ')}</p>}
              </>
            ) : (
              <p><span className={`badge ${reader.status === 'verified' ? 'live' : 'closed'}`}>{T.status[reader.status] ?? reader.status}</span></p>
            )}
            {reader.certifications.length > 0 && (
              <>
                <p className="small"><strong>{T.certs}</strong></p>
                <ul className="small">{reader.certifications.map((c) => <li key={c}>{c}</li>)}</ul>
              </>
            )}
            {reader.certExpires && <p className="small muted">{T.nextExpiry(fmt(reader.certExpires, lang))}</p>}
            {reader.checkedAt && reader.source !== 'instructor' && <p className="small muted">{T.checked(fmt(reader.checkedAt, lang))}</p>}
            {reader.source === 'instructor' ? null : editUrl ? (
              <form className="form" onSubmit={(e) => { e.preventDefault(); save({ credlyUrl: url }); }}>
                <label>{T.credly}<input type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} required /></label>
                <button className="btn" type="submit" disabled={busy}>{busy ? T.checking : T.save}</button>
              </form>
            ) : (
              <p style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn secondary" disabled={busy} onClick={() => save({ recheck: true })}>{busy ? T.checking : T.recheck}</button>
                <button className="btn link" disabled={busy} onClick={() => { setUrl(reader.credlyUrl); setEditUrl(true); }}>{T.change}</button>
              </p>
            )}
          </div>
          <div className="card">
            <h2 className="card-title">{T.newsTitle}</h2>
            <label className="check"><input type="checkbox" checked={reader.newsConsent} disabled={busy} onChange={(e) => save({ news: e.target.checked })} /> <span>{T.news}</span></label>
            {reader.newsConsentAt && <p className="small muted">{T.newsSince(fmt(reader.newsConsentAt, lang))}</p>}
          </div>
          <p><button className="btn link" disabled={busy} onClick={leave}>{T.leave}</button></p>
        </>
      ) : session ? (
        <form className="form card" onSubmit={join}>
          <p>{T.joinLead}</p>
          <CredlyFields T={T} name={name} setName={setName} url={url} setUrl={setUrl} terms={terms} setTerms={setTerms} news={news} setNews={setNews} />
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn" type="submit" disabled={busy}>{busy ? T.checking : T.join}</button>
        </form>
      ) : (
        <>
          <p className="small">{T.haveAccount} <a href="#/readers/login">{T.signIn}</a></p>
          <form className="form card" onSubmit={register}>
            <label>{T.email} *<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
            <CredlyFields T={T} name={name} setName={setName} url={url} setUrl={setUrl} terms={terms} setTerms={setTerms} news={news} setNews={setNews} />
            <label className="hp" aria-hidden="true">Company<input tabIndex={-1} autoComplete="off" value={company} onChange={(e) => setCompany(e.target.value)} /></label>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn" type="submit" disabled={busy}>{busy ? T.checking : T.submit}</button>
          </form>
        </>
      )}
      {reader && error && <p className="error" role="alert">{error}</p>}
      <p className="small muted">{T.independent}</p>
    </main>
  );
}
