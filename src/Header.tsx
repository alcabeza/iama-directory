import type { ReactNode } from 'react';

// Bandeau commun, même charte que l'espace auteur IAMA
export function Header({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <header className="appbar">
      <div className="brand">
        <strong className="logo">IA<span>MA</span>.</strong> {title}
      </div>
      <div className="appbar-right">{right}</div>
    </header>
  );
}
