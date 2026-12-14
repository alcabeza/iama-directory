import { PDFDocument, PDFFont, StandardFonts, rgb } from 'pdf-lib';

// Exemplaire nominatif d'un livre d'IAMA :
// - pied de page discret sur chaque page (nom du lecteur, code de traçabilité), sous la pagination ;
// - sceau sur la page 2 (verso de couverture, blanche dans toutes les éditions) ;
// - code et e-mail invisibles sur chaque page, et dans les métadonnées du PDF.

export type CopyInfo = { code: string; name: string; email: string; lang: string; date: string; title: string };

const ORANGE = rgb(0.949, 0.549, 0.157);
const INK = rgb(0.043, 0.067, 0.125);
const GREY = rgb(0.45, 0.48, 0.52);

const T: Record<string, {
  foot: (n: string, c: string) => string; seal: string; given: (n: string) => string; on: (d: string) => string; ask: string; site: string; locale: string;
}> = {
  fr: {
    foot: (n, c) => `Exemplaire nominatif de ${n} · ${c} · usage personnel, ne pas diffuser`,
    seal: 'EXEMPLAIRE NOMINATIF', given: (n) => `Remis à ${n}`, on: (d) => `le ${d}`,
    ask: 'Ce livre vous est offert à titre personnel. Merci de ne pas le partager : invitez plutôt vos collègues certifiés AWS à s’inscrire, gratuitement, sur',
    site: 'directory.iama.fr/#/readers', locale: 'fr-FR',
  },
  en: {
    foot: (n, c) => `Personal copy of ${n} · ${c} · for personal use only, do not distribute`,
    seal: 'PERSONAL COPY', given: (n) => `Issued to ${n}`, on: (d) => `on ${d}`,
    ask: 'This book is offered to you for your personal use. Please do not share it: invite your AWS-certified colleagues to register, free of charge, at',
    site: 'directory.iama.fr/#/readers', locale: 'en-GB',
  },
  pt: {
    foot: (n, c) => `Exemplar nominal de ${n} · ${c} · uso pessoal, não distribuir`,
    seal: 'EXEMPLAR NOMINAL', given: (n) => `Entregue a ${n}`, on: (d) => `em ${d}`,
    ask: 'Este livro é oferecido a você para uso pessoal. Por favor, não o compartilhe: convide seus colegas certificados AWS a se inscreverem, gratuitamente, em',
    site: 'directory.iama.fr/#/readers', locale: 'pt-BR',
  },
  es: {
    foot: (n, c) => `Ejemplar nominativo de ${n} · ${c} · uso personal, no distribuir`,
    seal: 'EJEMPLAR NOMINATIVO', given: (n) => `Entregado a ${n}`, on: (d) => `el ${d}`,
    ask: 'Este libro se le ofrece para uso personal. Por favor, no lo comparta: invite a sus colegas certificados AWS a inscribirse, gratis, en',
    site: 'directory.iama.fr/#/readers', locale: 'es-419',
  },
  it: {
    foot: (n, c) => `Copia nominativa di ${n} · ${c} · uso personale, non diffondere`,
    seal: 'COPIA NOMINATIVA', given: (n) => `Consegnata a ${n}`, on: (d) => `il ${d}`,
    ask: 'Questo libro le è offerto per uso personale. La preghiamo di non condividerlo: inviti i suoi colleghi certificati AWS a iscriversi, gratuitamente, su',
    site: 'directory.iama.fr/#/readers', locale: 'it-IT',
  },
};

/** Caractères hors WinAnsi (police standard) remplacés, pour ne jamais faire échouer la génération. */
function safe(font: PDFFont, s: string) {
  return Array.from(String(s).replace(/[  ]/g, ' ').replace(/[’]/g, "'")).map((ch) => {
    try { font.encodeText(ch); return ch; } catch { return '?'; }
  }).join('');
}
function wrap(font: PDFFont, text: string, size: number, width: number) {
  const lines: string[] = [];
  let line = '';
  for (const w of text.split(/\s+/)) {
    const next = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) > width && line) { lines.push(line); line = w; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
const centered = (page: ReturnType<PDFDocument['getPage']>, font: PDFFont, text: string, size: number, y: number, color = INK) => {
  const { width } = page.getSize();
  page.drawText(text, { x: (width - font.widthOfTextAtSize(text, size)) / 2, y, size, font, color });
};

export async function stampPdf(master: Uint8Array, info: CopyInfo): Promise<Uint8Array> {
  const t = T[info.lang] ?? T.en;
  const doc = await PDFDocument.load(master, { updateMetadata: false });
  const f = await doc.embedFont(StandardFonts.Helvetica);
  const fb = await doc.embedFont(StandardFonts.HelveticaBold);
  const name = safe(f, info.name).slice(0, 80);
  const date = new Date(info.date).toLocaleDateString(t.locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });

  // Pied de page, sous le numéro de page (pas sur la couverture ni la quatrième)
  const foot = safe(f, t.foot(name, info.code));
  const hidden = safe(f, `${info.code} ${info.email} ${info.date}`);
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const { width } = p.getSize();
    p.drawText(hidden, { x: 2, y: 2, size: 1, font: f, color: rgb(1, 1, 1), opacity: 0 });
    if (i === 0 || i === pages.length - 1) return;
    let size = 6;
    while (f.widthOfTextAtSize(foot, size) > width - 60 && size > 4) size -= 0.2;
    p.drawText(foot, { x: (width - f.widthOfTextAtSize(foot, size)) / 2, y: 13, size, font: f, color: GREY, opacity: 0.9 });
  });

  // Sceau sur la page 2
  const p2 = pages[1] ?? pages[0];
  const { width, height } = p2.getSize();
  const cx = width / 2, cy = height * 0.6, r = 78;
  p2.drawCircle({ x: cx, y: cy, size: r, borderColor: ORANGE, borderWidth: 2.2 });
  p2.drawCircle({ x: cx, y: cy, size: r - 7, borderColor: ORANGE, borderWidth: 0.7 });
  const mid = (txt: string, font: PDFFont, size: number, y: number, color = INK) =>
    p2.drawText(txt, { x: cx - font.widthOfTextAtSize(txt, size) / 2, y, size, font, color });
  mid('IAMA', fb, 26, cy + 14, INK);
  mid(safe(fb, t.seal), fb, Math.min(8.5, (2 * (r - 16)) / Math.max(1, fb.widthOfTextAtSize(safe(fb, t.seal), 1))), cy - 4, ORANGE);
  mid(info.code, fb, 10, cy - 22, INK);
  mid(safe(f, info.date.slice(0, 10)), f, 7, cy - 36, GREY);

  let y = cy - r - 34;
  for (const line of wrap(fb, safe(fb, t.given(name)), 12, width - 100)) { centered(p2, fb, line, 12, y); y -= 16; }
  centered(p2, f, safe(f, t.on(date)), 9.5, y, GREY); y -= 30;
  for (const line of wrap(f, safe(f, t.ask), 8.5, width - 120)) { centered(p2, f, line, 8.5, y, GREY); y -= 12; }
  centered(p2, fb, t.site, 8.5, y, ORANGE);

  doc.setSubject(safe(f, `${t.foot(name, info.code)}`));
  doc.setKeywords([info.code, info.email, name]);
  doc.setProducer(`IAMA ${info.code}`);
  doc.setModificationDate(new Date(info.date));
  return doc.save();
}
