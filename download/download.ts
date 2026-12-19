import '@fontsource/rubik/700.css';
import '@fontsource/rubik/900.css';
import './download.css';

declare const __APP_VERSION__: string;
const REPO = 'israelb014/mivtza-beitza';
const names = (v: string): Record<string, string> => ({ apk: `mivtza-beitza-${v}.apk`, exe: `mivtza-beitza-${v}-setup.exe`, appimage: `mivtza-beitza-${v}.AppImage` });

function setLinks(v: string, urls?: Record<string, string>) {
  document.getElementById('ver')!.textContent = v;
  const n = names(v);
  for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-kind]')) {
    const k = a.dataset.kind!;
    a.href = urls?.[k] ?? `https://github.com/${REPO}/releases/download/v${v}/${n[k]}`;
  }
}
setLinks(__APP_VERSION__);
// the newest release may be newer than this page: ask GitHub, keep the baked links if offline
fetch(`https://api.github.com/repos/${REPO}/releases/latest`).then((r) => (r.ok ? r.json() : null)).then((rel) => {
  if (!rel?.tag_name) return;
  const urls: Record<string, string> = {};
  for (const a of rel.assets as { name: string; browser_download_url: string }[]) {
    if (a.name.endsWith('.apk')) urls.apk = a.browser_download_url;
    else if (a.name.endsWith('-setup.exe')) urls.exe = a.browser_download_url;
    else if (a.name.endsWith('.AppImage')) urls.appimage = a.browser_download_url;
  }
  setLinks(rel.tag_name.replace(/^v/, ''), urls);
}).catch(() => {});
