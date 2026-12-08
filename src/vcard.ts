import { signalLink, telegramLink, whatsappLink } from './catalog';
import type { Card } from './client';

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
  if (c.title) lines.push(`TITLE:${esc(c.title.slice(0, 120))}`);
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
