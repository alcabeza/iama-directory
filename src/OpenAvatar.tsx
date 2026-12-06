import { Avatar } from './TrainerCard';
import type { Availability } from './catalog';

// Avatar entouré d'un liseré de couleur selon la disponibilité de l'AAI :
// vert = ouvert aux demandes, orange = pas en recherche mais joignable, rouge = ne souhaite pas être contacté.
// Sans information (champ masqué pour ce lecteur), liseré neutre.
export function OpenAvatar({ name, photo, size = 56, availability, label }: { name: string; photo?: string | null; size?: number; availability?: Availability | null; label?: string }) {
  return (
    <span className={`av-ring av-${availability ?? 'none'}`} title={label}>
      <Avatar name={name} photo={photo} size={size} />
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}
