import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type { Texts } from '../texts';

// Adresse publique de la fiche, à copier, avec son QR code téléchargeable (signature, slide de fin de formation…)
export function MyLink({ slug, mode, t }: { slug: string; mode: 'peers' | 'public'; t: Texts }) {
  const url = `https://directory.iama.fr/#/aai/${slug}`;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (canvas.current) QRCode.toCanvas(canvas.current, url, { width: 132, margin: 1, color: { dark: '#0b1120', light: '#ffffff' } }).catch(() => {});
  }, [url]);
  const download = async () => {
    const data = await QRCode.toDataURL(url, { width: 600, margin: 2 });
    const a = document.createElement('a');
    a.href = data;
    a.download = `iama-directory-${slug}.png`;
    a.click();
  };
  return (
    <div className="card mylink">
      <canvas ref={canvas} width={132} height={132} aria-label={t.qrLabel} />
      <div className="mylink-text">
        <strong>{t.myLinkTitle}</strong>
        <code className="mylink-url">{url}</code>
        <div className="mylink-actions">
          <button type="button" className="btn secondary" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* presse-papiers indisponible */ } }}>{copied ? t.copied : t.copyLink}</button>
          <button type="button" className="btn link" onClick={download}>{t.downloadQr}</button>
          <a className="btn link" href={`#/aai/${slug}`}>{t.openListing}</a>
        </div>
        <span className="small muted">{mode === 'public' ? t.myLinkPublic : t.myLinkPeers}</span>
      </div>
    </div>
  );
}
