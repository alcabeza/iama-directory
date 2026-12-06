// Favori « iama ← LinkedIn » : l'AAI le lance sur son propre profil LinkedIn, dans son navigateur.
// Il lit le titre et la section « Infos » affichés, puis ouvre « Ma fiche » avec ces textes dans l'adresse
// (après le #, donc jamais envoyés à un serveur). Rien n'est enregistré sans clic sur « Enregistrer ».
// LinkedIn change souvent ses pages : la lecture s'appuie sur la structure (premier titre, section « Infos »),
// pas sur des classes CSS. Si elle échoue, le copier-coller reste possible.

const SOURCE = String.raw`(async()=>{
const D='https://directory.iama.fr/#/me?li=';
if(!/(^|\.)linkedin\.com$/.test(location.hostname)||!/^\/in\//.test(location.pathname)){alert('iama Directory : ouvrez votre profil LinkedIn (linkedin.com/in/…) puis cliquez de nouveau sur ce favori.\nOpen your LinkedIn profile (linkedin.com/in/…), then click this bookmark again.');return}
const m=document.querySelector('main');if(!m){alert('iama Directory : page LinkedIn non reconnue. / LinkedIn page not recognized.');return}
const h=[...m.querySelectorAll('h2')];const n=h[0];let t='';
if(n){const p=[...m.querySelectorAll('p')].find(e=>(n.compareDocumentPosition(e)&4)&&e.innerText.trim().length>10);t=p?p.innerText.trim():''}
const a=h.find(x=>/^(infos?|about|à propos|acerca de|informazioni|sobre|over)$/i.test(x.innerText.trim()));let b='';
if(a){const s=a.closest('section')||a.parentElement;const w=x=>new Promise(r=>setTimeout(r,x));
const clean=v=>v.replace(/\n?…\s*(plus|voir plus|more|see more|show more)\s*$/i,'').trim();
const read=()=>clean([...s.querySelectorAll('p,span,div')].filter(e=>!e.contains(a)).map(e=>e.innerText.trim()).filter(Boolean).sort((x,y)=>y.length-x.length)[0]||'');
s.scrollIntoView({block:'center'});for(let i=0;i<20&&read().length<2;i++)await w(200);
const b0=read();const mo=[...s.querySelectorAll('button')].find(x=>/^…?\s*(plus|voir plus|more|see more|show more|mehr|más|altro|mais|meer)$/i.test(x.innerText.trim()));
if(mo){mo.click();await w(800)}b=read();if(b.length<b0.length)b=b0;window.scrollTo(0,0)}
const u=location.origin+location.pathname.split('/').slice(0,3).join('/')+'/';
const d=JSON.stringify({t:t.slice(0,200),b:b.slice(0,1500),u});
location.href=D+encodeURIComponent(btoa(unescape(encodeURIComponent(d))))})()`;

export const BOOKMARKLET = 'javascript:' + encodeURIComponent(SOURCE.replace(/\n/g, ''));

export type LinkedInImport = { title: string; bio: string; linkedin: string };

/** Lit et retire de l'adresse les données déposées par le favori (#/me?li=…). */
export function takeLinkedInImport(): LinkedInImport | null {
  const m = /[?&]li=([^&]+)/.exec(window.location.hash);
  if (!m) return null;
  window.history.replaceState(null, '', window.location.pathname + window.location.search + '#/me');
  try {
    const d = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1])))));
    const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
    const url = clip(d.u, 300);
    return { title: clip(d.t, 200), bio: clip(d.b, 1500), linkedin: /^https:\/\/([a-z]+\.)?linkedin\.com\/in\//i.test(url) ? url : '' };
  } catch {
    return null;
  }
}
