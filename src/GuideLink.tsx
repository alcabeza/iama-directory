// Lien vers le guide utilisateur (PDF), dans la langue de l'interface.
// Les guides sont dans le bucket S3 de documentation iama.fr, diffusé par CloudFront.
export function GuideLink({ href, label }: { href: string; label: string }) {
  return (
    <a className="icon-btn guide-btn" href={href} target="_blank" rel="noopener" title={label} aria-label={label}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        <path d="M9 7h7M9 11h5" />
      </svg>
    </a>
  );
}
