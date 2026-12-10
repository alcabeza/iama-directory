import { useEffect, useState, type ReactNode } from 'react';
import {
  confirmResetPassword,
  confirmSignIn,
  fetchUserAttributes,
  getCurrentUser,
  resetPassword,
  signIn,
  signOut,
  type SignInOutput,
} from 'aws-amplify/auth';
import QRCode from 'qrcode';
import { Header } from './Header';
import { saveLang, storedLang } from './prefs';
import type { Lang } from './i18n';

type Step =
  | 'loading'
  | 'signIn'
  | 'newPassword'
  | 'mfaSetupChoice' // première connexion : choix de la méthode de double authentification
  | 'totpSetup' // association de l'application d'authentification (QR code)
  | 'mfaChoice' // connexion : choix entre les méthodes déjà configurées
  | 'code' // saisie du code (e-mail ou application)
  | 'forgot'
  | 'reset'
  | 'done';


// Textes de la connexion, en français et en anglais (suivent la langue choisie sur l'accueil)
const A = {
  fr: {
    space: 'annuaire des AAI', home: '← Annuaire', preAssess: 'iama.fr', loading: 'Chargement…',
    signInTitle: 'Connexion', email: 'E-mail', password: 'Mot de passe', signingIn: 'Connexion…', signIn: 'Se connecter',
    forgot: 'Mot de passe oublié ?', forgotInfo: "Pour des raisons de sécurité, la réinitialisation se fait par l'administrateur : écrivez à arnaud.alcabez@globalknowledge.com.",
    newPwTitle: 'Choisissez votre mot de passe', newPwHelp: 'Première connexion : remplacez le mot de passe temporaire reçu par e-mail. 8 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial.',
    newPw: 'Nouveau mot de passe', saving: 'Enregistrement…', continue: 'Continuer',
    secureTitle: 'Sécurisez votre compte', twoStepTitle: 'Vérification en deux étapes',
    secureHelp: 'La double authentification est obligatoire. Choisissez comment recevoir vos codes de connexion :', twoStepHelp: 'Choisissez la méthode à utiliser pour cette connexion :',
    emailMethod: 'Code par e-mail', emailMethodText: 'Un code à 6 chiffres est envoyé à votre adresse à chaque connexion.',
    appMethod: 'Application d’authentification', appMethodText: 'Google Authenticator, Microsoft Authenticator, 1Password… sur votre téléphone.',
    back: 'Retour', pairTitle: 'Associez votre téléphone', pair1: 'Ouvrez votre application d’authentification et ajoutez un compte.', pair2: 'Scannez ce QR code (ou saisissez la clé ci-dessous).', pair3: 'Entrez le code à 6 chiffres affiché par l’application.',
    qrAlt: 'QR code d’association de l’application d’authentification', code6: 'Code à 6 chiffres', checking: 'Vérification…', validate: 'Valider',
    codeTitle: 'Code de connexion', codeEmail: (e: string) => `Saisissez le code envoyé à ${e}.`, codeApp: 'Saisissez le code affiché par votre application d’authentification.', code: 'Code',
    forgotTitle: 'Mot de passe oublié', sending: 'Envoi…', getCode: 'Recevoir un code', resetTitle: 'Nouveau mot de passe', codeByEmail: 'Code reçu par e-mail',
    sentLogin: 'Un code de connexion vient de vous être envoyé par e-mail.', sentVerify: 'Un code de vérification vient de vous être envoyé par e-mail.', pwChanged: 'Mot de passe modifié : vous pouvez vous connecter.',
    unsupported: (s: string) => `Étape de connexion non prise en charge (${s}).`,
    eBad: 'E-mail ou mot de passe incorrect.', eCode: 'Code incorrect.', eExpired: 'Code expiré : demandez-en un nouveau.', eTotp: 'Code incorrect : vérifiez l’heure de votre téléphone et réessayez.',
    eLimit: 'Trop de tentatives : réessayez dans quelques minutes.', eWeak: 'Mot de passe trop faible : 8 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial.', eEmpty: 'Renseignez l’e-mail et le mot de passe.', eOther: 'Une erreur est survenue.',
    langLabel: "Langue de l'interface",
  },
  en: {
    space: 'AAI directory', home: '← Directory', preAssess: 'iama.fr', loading: 'Loading…',
    signInTitle: 'Sign in', email: 'Email', password: 'Password', signingIn: 'Signing in…', signIn: 'Sign in',
    forgot: 'Forgot your password?', forgotInfo: 'For security reasons, passwords are reset by the administrator: write to arnaud.alcabez@globalknowledge.com.',
    newPwTitle: 'Choose your password', newPwHelp: 'First sign-in: replace the temporary password you received by email. At least 8 characters, with an uppercase letter, a lowercase letter, a digit and a special character.',
    newPw: 'New password', saving: 'Saving…', continue: 'Continue',
    secureTitle: 'Secure your account', twoStepTitle: 'Two-step verification',
    secureHelp: 'Two-factor authentication is required. Choose how to receive your sign-in codes:', twoStepHelp: 'Choose the method to use for this sign-in:',
    emailMethod: 'Code by email', emailMethodText: 'A 6-digit code is sent to your address at each sign-in.',
    appMethod: 'Authenticator app', appMethodText: 'Google Authenticator, Microsoft Authenticator, 1Password… on your phone.',
    back: 'Back', pairTitle: 'Pair your phone', pair1: 'Open your authenticator app and add an account.', pair2: 'Scan this QR code (or enter the key below).', pair3: 'Enter the 6-digit code shown by the app.',
    qrAlt: 'QR code to pair your authenticator app', code6: '6-digit code', checking: 'Checking…', validate: 'Confirm',
    codeTitle: 'Sign-in code', codeEmail: (e: string) => `Enter the code sent to ${e}.`, codeApp: 'Enter the code shown by your authenticator app.', code: 'Code',
    forgotTitle: 'Forgot your password', sending: 'Sending…', getCode: 'Get a code', resetTitle: 'New password', codeByEmail: 'Code received by email',
    sentLogin: 'A sign-in code has just been sent to you by email.', sentVerify: 'A verification code has just been sent to you by email.', pwChanged: 'Password changed: you can now sign in.',
    unsupported: (s: string) => `Unsupported sign-in step (${s}).`,
    eBad: 'Incorrect email or password.', eCode: 'Incorrect code.', eExpired: 'Code expired: request a new one.', eTotp: 'Incorrect code: check your phone’s time and try again.',
    eLimit: 'Too many attempts: try again in a few minutes.', eWeak: 'Password too weak: at least 8 characters, with an uppercase letter, a lowercase letter, a digit and a special character.', eEmpty: 'Enter your email and password.', eOther: 'An error occurred.',
    langLabel: 'Interface language',
  },
  pt: {
    space: 'diretório de AAIs', home: '← Diretório', preAssess: 'iama.fr', loading: 'Carregando…',
    signInTitle: 'Entrar', email: 'E-mail', password: 'Senha', signingIn: 'Entrando…', signIn: 'Entrar',
    forgot: 'Esqueceu a senha?', forgotInfo: 'Por motivos de segurança, a redefinição é feita pelo administrador: escreva para arnaud.alcabez@globalknowledge.com.',
    newPwTitle: 'Escolha a sua senha', newPwHelp: 'Primeiro acesso: substitua a senha temporária recebida por e-mail. No mínimo 8 caracteres, com letra maiúscula, letra minúscula, número e caractere especial.',
    newPw: 'Nova senha', saving: 'Salvando…', continue: 'Continuar',
    secureTitle: 'Proteja a sua conta', twoStepTitle: 'Verificação em duas etapas',
    secureHelp: 'A autenticação em dois fatores é obrigatória. Escolha como receber os seus códigos de acesso:', twoStepHelp: 'Escolha o método a usar neste acesso:',
    emailMethod: 'Código por e-mail', emailMethodText: 'Um código de 6 dígitos é enviado ao seu endereço a cada acesso.',
    appMethod: 'Aplicativo autenticador', appMethodText: 'Google Authenticator, Microsoft Authenticator, 1Password… no seu celular.',
    back: 'Voltar', pairTitle: 'Associe o seu celular', pair1: 'Abra o seu aplicativo autenticador e adicione uma conta.', pair2: 'Escaneie este QR code (ou digite a chave abaixo).', pair3: 'Digite o código de 6 dígitos exibido pelo aplicativo.',
    qrAlt: 'QR code para associar o aplicativo autenticador', code6: 'Código de 6 dígitos', checking: 'Verificando…', validate: 'Confirmar',
    codeTitle: 'Código de acesso', codeEmail: (e: string) => `Digite o código enviado para ${e}.`, codeApp: 'Digite o código exibido pelo seu aplicativo autenticador.', code: 'Código',
    forgotTitle: 'Esqueceu a senha', sending: 'Enviando…', getCode: 'Receber um código', resetTitle: 'Nova senha', codeByEmail: 'Código recebido por e-mail',
    sentLogin: 'Um código de acesso acabou de ser enviado para o seu e-mail.', sentVerify: 'Um código de verificação acabou de ser enviado para o seu e-mail.', pwChanged: 'Senha alterada: você já pode entrar.',
    unsupported: (s: string) => `Etapa de acesso não suportada (${s}).`,
    eBad: 'E-mail ou senha incorretos.', eCode: 'Código incorreto.', eExpired: 'Código expirado: peça um novo.', eTotp: 'Código incorreto: verifique o horário do seu celular e tente novamente.',
    eLimit: 'Tentativas demais: tente novamente em alguns minutos.', eWeak: 'Senha fraca demais: no mínimo 8 caracteres, com letra maiúscula, letra minúscula, número e caractere especial.', eEmpty: 'Informe o e-mail e a senha.', eOther: 'Ocorreu um erro.',
    langLabel: 'Idioma da interface',
  },
};
type AT = (typeof A)['fr'];

// Messages Cognito traduits
const authError = (e: unknown, t: AT) => {
  const name = (e as { name?: string })?.name ?? '';
  const msg = (e as Error)?.message ?? '';
  if (name === 'NotAuthorizedException' || name === 'UserNotFoundException') return t.eBad;
  if (name === 'CodeMismatchException' || /code mismatch|invalid code/i.test(msg)) return t.eCode;
  if (name === 'ExpiredCodeException') return t.eExpired;
  if (name === 'EnableSoftwareTokenMFAException') return t.eTotp;
  if (name === 'LimitExceededException' || name === 'TooManyRequestsException') return t.eLimit;
  if (name === 'InvalidPasswordException' || /password/i.test(msg)) return t.eWeak;
  if (name === 'EmptySignInUsername' || name === 'EmptySignInPassword') return t.eEmpty;
  return msg || t.eOther;
};

export function AuthGate({ children }: { children: (email: string, signOut: () => void) => ReactNode }) {
  const [step, setStep] = useState<Step>('loading');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [code, setCode] = useState('');
  const [codeChannel, setCodeChannel] = useState<'EMAIL' | 'TOTP'>('EMAIL');
  const [mfaOptions, setMfaOptions] = useState<string[]>([]);
  const [totpUri, setTotpUri] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [qr, setQr] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [lang, setLang] = useState<Lang>(storedLang);
  const t = A[lang];
  useEffect(() => { saveLang(lang); document.documentElement.lang = lang === 'pt' ? 'pt-BR' : lang; }, [lang]);

  async function loadUser() {
    try {
      await getCurrentUser();
      const attrs = await fetchUserAttributes();
      setEmail(attrs.email ?? '');
      setStep('done');
    } catch {
      setStep('signIn');
    }
  }

  useEffect(() => {
    loadUser();
  }, []);

  useEffect(() => {
    if (!totpUri) return;
    QRCode.toDataURL(totpUri, { width: 220, margin: 1 })
      .then(setQr)
      .catch(() => setQr(''));
  }, [totpUri]);

  // Aiguillage selon l'étape demandée par Cognito
  async function handle(r: SignInOutput) {
    setCode('');
    const s = r.nextStep.signInStep;
    if (r.isSignedIn || s === 'DONE') return loadUser();
    switch (s) {
      case 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED':
        setPassword('');
        return setStep('newPassword');
      case 'CONTINUE_SIGN_IN_WITH_MFA_SETUP_SELECTION':
        setMfaOptions(r.nextStep.allowedMFATypes ?? ['EMAIL', 'TOTP']);
        return setStep('mfaSetupChoice');
      case 'CONTINUE_SIGN_IN_WITH_TOTP_SETUP': {
        const d = r.nextStep.totpSetupDetails;
        setTotpSecret(d.sharedSecret);
        setTotpUri(d.getSetupUri('IAMA', email.trim()).toString());
        setCodeChannel('TOTP');
        return setStep('totpSetup');
      }
      case 'CONTINUE_SIGN_IN_WITH_EMAIL_SETUP':
        // L'adresse de connexion, déjà vérifiée, reçoit les codes
        return handle(await confirmSignIn({ challengeResponse: email.trim() }));
      case 'CONTINUE_SIGN_IN_WITH_MFA_SELECTION':
        setMfaOptions(r.nextStep.allowedMFATypes ?? ['EMAIL', 'TOTP']);
        return setStep('mfaChoice');
      case 'CONFIRM_SIGN_IN_WITH_EMAIL_CODE':
        setCodeChannel('EMAIL');
        setInfo(t.sentLogin);
        return setStep('code');
      case 'CONFIRM_SIGN_IN_WITH_TOTP_CODE':
        setCodeChannel('TOTP');
        return setStep('code');
      case 'RESET_PASSWORD':
        await resetPassword({ username: email.trim() });
        return setStep('reset');
      default:
        throw new Error(t.unsupported(s));
    }
  }

  const run = (fn: () => Promise<void>) => async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setError(authError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const onSignIn = run(async () => handle(await signIn({ username: email.trim(), password })));
  const onNewPassword = run(async () => handle(await confirmSignIn({ challengeResponse: newPassword })));
  const chooseMfa = (type: string) => run(async () => handle(await confirmSignIn({ challengeResponse: type })))();
  const onCode = run(async () => handle(await confirmSignIn({ challengeResponse: code.trim() })));

  const onForgot = run(async () => {
    await resetPassword({ username: email.trim() });
    setInfo(t.sentVerify);
    setStep('reset');
  });

  const onReset = run(async () => {
    await confirmResetPassword({ username: email.trim(), confirmationCode: code.trim(), newPassword });
    setInfo(t.pwChanged);
    setPassword('');
    setNewPassword('');
    setCode('');
    setStep('signIn');
  });

  const doSignOut = async () => {
    await signOut();
    setPassword('');
    setStep('signIn');
  };

  if (step === 'done') return <>{children(email, doSignOut)}</>;

  const back = (
    <button type="button" className="btn link" onClick={() => (setError(''), setInfo(''), setStep('signIn'))}>
      {t.back}
    </button>
  );
  const codeField = (label: string) => (
    <label>
      {label}
      <input
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={8}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
        required
        autoFocus
      />
    </label>
  );
  const methodLabel = (m: string) =>
    m === 'EMAIL'
      ? { title: t.emailMethod, text: t.emailMethodText }
      : { title: t.appMethod, text: t.appMethodText };

  return (
    <>
      <Header title={t.space} right={<>
        <div className="lang-switch" role="group" aria-label={t.langLabel}>
          {(['fr', 'en', 'pt'] as Lang[]).map((l) => (
            <button key={l} className={lang === l ? 'on' : ''} aria-pressed={lang === l} onClick={() => setLang(l)}>{l.toUpperCase()}</button>
          ))}
        </div>
        <a href="#/">{t.home}</a><a href="https://iama.fr/">{t.preAssess}</a></>} />
      <main className="auth-wrap">
        {step === 'loading' ? (
          <p className="muted">{t.loading}</p>
        ) : (
          <div className={`auth-card ${step === 'totpSetup' || step === 'mfaSetupChoice' || step === 'mfaChoice' ? 'wide' : ''}`}>
            {step === 'signIn' && (
              <form onSubmit={onSignIn}>
                <h1>{t.signInTitle}</h1>
                <label>
                  {t.email}
                  <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </label>
                <label>
                  {t.password}
                  <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </label>
                {info && <p className="ok-msg">{info}</p>}
                {error && <p className="error">{error}</p>}
                <div className="auth-actions">
                  <button className="btn" disabled={busy}>
                    {busy ? t.signingIn : t.signIn}
                  </button>
                  <button type="button" className="btn link" onClick={() => (setError(''), setInfo(t.forgotInfo))}>
                    {t.forgot}
                  </button>
                </div>
              </form>
            )}

            {step === 'newPassword' && (
              <form onSubmit={onNewPassword}>
                <h1>{t.newPwTitle}</h1>
                <p className="muted small">
                  {t.newPwHelp}
                </p>
                <label>
                  {t.newPw}
                  <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
                </label>
                {error && <p className="error">{error}</p>}
                <div className="auth-actions">
                  <button className="btn" disabled={busy}>
                    {busy ? t.saving : t.continue}
                  </button>
                </div>
              </form>
            )}

            {(step === 'mfaSetupChoice' || step === 'mfaChoice') && (
              <div className="mfa">
                <h1>{step === 'mfaSetupChoice' ? t.secureTitle : t.twoStepTitle}</h1>
                <p className="muted small">
                  {step === 'mfaSetupChoice'
                    ? t.secureHelp
                    : t.twoStepHelp}
                </p>
                <div className="mfa-options">
                  {mfaOptions.map((t) => (
                    <button key={t} type="button" className="mfa-option" disabled={busy} onClick={() => chooseMfa(t)}>
                      <strong>{methodLabel(t).title}</strong>
                      <span>{methodLabel(t).text}</span>
                    </button>
                  ))}
                </div>
                {error && <p className="error">{error}</p>}
                <div className="auth-actions">{back}</div>
              </div>
            )}

            {step === 'totpSetup' && (
              <form onSubmit={onCode}>
                <h1>{t.pairTitle}</h1>
                <ol className="steps">
                  <li>{t.pair1}</li>
                  <li>{t.pair2}</li>
                  <li>{t.pair3}</li>
                </ol>
                <div className="qr">{qr ? <img src={qr} width={220} height={220} alt={t.qrAlt} /> : null}</div>
                <code className="secret">{totpSecret}</code>
                {codeField(t.code6)}
                {error && <p className="error">{error}</p>}
                <div className="auth-actions">
                  <button className="btn" disabled={busy || code.length < 6}>
                    {busy ? t.checking : t.validate}
                  </button>
                  {back}
                </div>
              </form>
            )}

            {step === 'code' && (
              <form onSubmit={onCode}>
                <h1>{t.codeTitle}</h1>
                <p className="muted small">
                  {codeChannel === 'EMAIL'
                    ? t.codeEmail(email.trim())
                    : t.codeApp}
                </p>
                {info && <p className="ok-msg">{info}</p>}
                {codeField(t.code)}
                {error && <p className="error">{error}</p>}
                <div className="auth-actions">
                  <button className="btn" disabled={busy || code.length < 6}>
                    {busy ? t.checking : t.signIn}
                  </button>
                  {back}
                </div>
              </form>
            )}

            {step === 'forgot' && (
              <form onSubmit={onForgot}>
                <h1>{t.forgotTitle}</h1>
                <label>
                  {t.email}
                  <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </label>
                {error && <p className="error">{error}</p>}
                <div className="auth-actions">
                  <button className="btn" disabled={busy}>
                    {busy ? t.sending : t.getCode}
                  </button>
                  {back}
                </div>
              </form>
            )}

            {step === 'reset' && (
              <form onSubmit={onReset}>
                <h1>{t.resetTitle}</h1>
                {info && <p className="ok-msg">{info}</p>}
                {codeField(t.codeByEmail)}
                <label>
                  {t.newPw}
                  <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
                </label>
                {error && <p className="error">{error}</p>}
                <div className="auth-actions">
                  <button className="btn" disabled={busy}>
                    {busy ? t.saving : t.validate}
                  </button>
                  {back}
                </div>
              </form>
            )}
          </div>
        )}
      </main>
    </>
  );
}
