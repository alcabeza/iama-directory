import { L, type Lang } from './i18n';
// Carte « Votre formateur », affichée aux participants (et en aperçu dans le profil)
export type PublicTrainer = {
  displayName: string;
  title?: string | null;
  organization?: string | null;
  linkedin?: string | null;
  bio?: string | null;
  certifications?: (string | null)[] | null;
  photo?: string | null;
};

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

export function Avatar({ name, photo, size = 52 }: { name: string; photo?: string | null; size?: number }) {
  return photo ? (
    <img className="avatar" src={photo} alt="" width={size} height={size} style={{ width: size, height: size }} />
  ) : (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.34 }} aria-hidden="true">
      {initials(name || '?')}
    </span>
  );
}

export function TrainerCard({ trainer, lang }: { trainer: PublicTrainer; lang: Lang }) {
  const certs = (trainer.certifications ?? []).filter(Boolean) as string[];
  const role = [trainer.title, trainer.organization].filter(Boolean).join(' · ');
  return (
    <div className="trainer-card">
      <Avatar name={trainer.displayName} photo={trainer.photo} size={60} />
      <div className="trainer-card-body">
        <span className="eyebrow">{L(lang, { fr: 'Votre formateur', en: 'Your trainer', pt: 'Seu instrutor', es: 'Tu instructor', it: 'Il tuo istruttore' })}</span>
        <strong className="trainer-name">
          {trainer.linkedin ? (
            <a href={trainer.linkedin} target="_blank" rel="noopener noreferrer">
              {trainer.displayName}
            </a>
          ) : (
            trainer.displayName
          )}
        </strong>
        {role && <span className="muted small">{role}</span>}
        {certs.length > 0 && (
          <div className="chips">
            {certs.map((c) => (
              <span key={c} className="chip">
                {c}
              </span>
            ))}
          </div>
        )}
        {trainer.bio && <p className="small trainer-bio">{trainer.bio}</p>}
      </div>
    </div>
  );
}
