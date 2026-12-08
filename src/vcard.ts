import { signalLink, telegramLink, whatsappLink } from './catalog';
import { errText, parseJson, publicClient, type Card } from './client';

// Titre limité à 120 caractères, coupé proprement au dernier séparateur (•, ·, |, -, virgule) qui tient
function shortTitle(t: string, max = 120) {
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const i = Math.max(...[' • ', ' · ', ' | ', ' - ', ' – ', ', '].map((sep) => cut.lastIndexOf(sep)));
  return (i > 20 ? cut.slice(0, i) : cut.slice(0, cut.lastIndexOf(' ') > 20 ? cut.lastIndexOf(' ') : max)).trim();
}

// Carte de visite vCard 3.0 : reconnue par iOS, Android, Outlook et Gmail
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');

export function hasContactCard(c: Card) {
  return !!(c.contactEmail || c.phone || c.signal || c.whatsapp || c.telegram || c.booking || c.linkedin);
}

export function vcard(c: Card): string {
  const parts = c.displayName.trim().split(/\s+/);
  const last = parts.length > 1 ? parts.slice(1).join(' ') : '';
  const first = parts[0] ?? '';
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${esc(c.displayName)}`, `N:${esc(last)};${esc(first)};;;`];
  if (c.title) lines.push(`TITLE:${esc(shortTitle(c.title))}`);
  if (c.region || c.country) {
    let country = c.country ?? '';
    try { country = new Intl.DisplayNames([navigator.language || 'en'], { type: 'region' }).of(country) ?? country; } catch { /* code pays brut */ }
    lines.push(`ADR;TYPE=WORK:;;;${esc(c.region ?? '')};;;${esc(country)}`);
  }
  if (c.contactEmail) lines.push(`EMAIL;TYPE=INTERNET:${esc(c.contactEmail)}`);
  if (c.phone) lines.push(`TEL;TYPE=CELL:${esc(c.phone)}`);
  if (c.whatsapp && c.whatsapp.replace(/\D/g, '') !== (c.phone ?? '').replace(/\D/g, '')) lines.push(`TEL;TYPE=CELL:${esc(c.whatsapp)}`);
  const urls: [string, string | null | undefined][] = [
    ['LinkedIn', c.linkedin], ['Signal', c.signal && signalLink(c.signal)], ['WhatsApp', c.whatsapp && whatsappLink(c.whatsapp)],
    ['Telegram', c.telegram && telegramLink(c.telegram)], ['Rendez-vous / Booking', c.booking], ['Web', c.website],
  ];
  let i = 1;
  for (const [label, u] of urls) if (u) { lines.push(`item${i}.URL:${esc(u)}`, `item${i}.X-ABLabel:${esc(label)}`); i++; }
  lines.push(`NOTE:${esc('AWS Authorized Instructor · iama Directory')}`, 'END:VCARD');
  return lines.join('\r\n') + '\r\n';
}

export function downloadVcard(c: Card) {
  const blob = new Blob([vcard(c)], { type: 'text/vcard;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${c.slug || c.displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.vcf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Carte de visite publique : seulement ce que l'AAI a choisi d'y mettre, renvoyé par le serveur. */
export async function downloadPublicCard(slug: string): Promise<string | null> {
  try {
    const r = await publicClient.queries.publicCard({ slug });
    if (r.errors?.length) throw new Error(r.errors[0].message);
    const d = parseJson(r.data) as Card | null;
    if (!d) return 'none';
    downloadVcard(d);
    return null;
  } catch (e) { return errText(e) || 'error'; }
}
