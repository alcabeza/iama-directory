// Préférences d'interface du formateur : langue et thème (mémorisés dans le navigateur et dans le profil)
import type { Lang } from './i18n';

export type Theme = 'light' | 'dark' | 'system';

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* stockage indisponible : préférence non mémorisée */
  }
};

export const storedLang = (): Lang => {
  const v = read('pa-ui-lang');
  return v === 'en' || v === 'pt' || v === 'es' || v === 'it' ? v : 'fr';
};
export const storedTheme = (): Theme => {
  const v = read('pa-theme');
  return v === 'dark' || v === 'system' ? v : 'light';
};
export const saveLang = (l: Lang) => write('pa-ui-lang', l);
export const saveTheme = (t: Theme) => write('pa-theme', t);

export const resolveTheme = (t: Theme): 'light' | 'dark' =>
  t === 'system' ? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t;

export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = resolveTheme(t);
}
