// In-app update notice (Android + desktop): compare with the latest GitHub release and show a Hebrew banner.
import { isAndroid, isDesktop, openUrl, platformName } from './platform';
import { newer } from './update-compare';

declare const __APP_VERSION__: string;
export const VERSION = __APP_VERSION__;
const REPO = 'israelb014/mivtza-beitza';


export async function checkForUpdate(force = false) {
  const q = new URLSearchParams(location.search);
  if (q.has('noupdate')) return;
  if (!force && !isAndroid && !isDesktop && !q.has('updatetest')) return;
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) return;
    const rel = await r.json() as { tag_name: string; html_url: string; assets: { name: string; browser_download_url: string }[] };
    const latest = rel.tag_name;
    if (!q.has('updatetest') && !newer(latest, VERSION)) return;
    const p = platformName();
    const want = p === 'android' ? /\.apk$/ : p === 'windows' ? /setup\.exe$/ : p === 'linux' ? /\.AppImage$/ : null;
    const asset = want ? rel.assets.find((a) => want.test(a.name)) : null;
    showBanner(latest.replace(/^v/, ''), asset?.browser_download_url ?? rel.html_url);
  } catch { /* offline: nothing to show */ }
}

function showBanner(v: string, url: string) {
  const el = document.createElement('div');
  el.id = 'update';
  const msg = document.createElement('span');
  msg.textContent = `גרסה חדשה זמינה (${v})`;
  const dl = document.createElement('button');
  dl.textContent = 'הורדה';
  dl.onclick = () => openUrl(url);
  const x = document.createElement('button');
  x.className = 'close';
  x.textContent = '✕';
  x.setAttribute('aria-label', 'סגירה');
  x.onclick = () => el.classList.remove('show');
  el.append(msg, dl, x);
  document.body.append(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('show')));
}
