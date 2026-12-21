// 多言語対応：言語ごとの文言は lang/<code>.js にあり、選ばれた言語だけを読み込む。
export const LANGS = [
  ['ja', '日本語'], ['en', 'English'], ['es', 'Español'], ['pt', 'Português'], ['de', 'Deutsch'],
  ['fr', 'Français'], ['it', 'Italiano'], ['ko', '한국어'], ['zh-TW', '繁體中文'], ['id', 'Bahasa Indonesia'],
  ['ru', 'Русский'], ['vi', 'Tiếng Việt'], ['tr', 'Türkçe'], ['th', 'ไทย'], ['ar', 'العربية'],
  ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['ur', 'اردو'], ['sw', 'Kiswahili'], ['ta', 'தமிழ்'],
];
const CODES = LANGS.map(l => l[0]);
const RTL = new Set(['ar', 'ur']);
const KEY = 'nomaoi.lang';

function detect() {
  const q = new URLSearchParams(location.search).get('lang');
  if (q && CODES.includes(q)) return q;
  try { const s = localStorage.getItem(KEY); if (CODES.includes(s)) return s; } catch (e) { /* 使えない環境 */ }
  for (const l of navigator.languages || [navigator.language || '']) {
    const L = String(l).toLowerCase();
    if (L.startsWith('zh')) return 'zh-TW';
    const p = L.split('-')[0];
    if (CODES.includes(p)) return p;
  }
  return 'en';
}

const fallback = (await import('./lang/en.js')).default;
let dict = fallback, cur = 'en';

export async function setLang(code, save = false) {
  if (!CODES.includes(code)) code = 'en';
  dict = code === 'en' ? fallback : (await import(`./lang/${code}.js`)).default;
  cur = code;
  if (save) try { localStorage.setItem(KEY, code); } catch (e) { /* 使えない環境 */ }
  const h = document.documentElement;
  h.lang = code;
  h.dir = RTL.has(code) ? 'rtl' : 'ltr';
}
await setLang(detect());

export const lang = () => cur;

// t('key', {n: 3}) → 文言の {n} を置き換える。配列の文言はそのまま返す。
export function t(key, vars) {
  let s = dict[key] ?? fallback[key] ?? key;
  if (vars && typeof s === 'string') s = s.replace(/\{(\w+)\}/g, (m, n) => (n in vars ? vars[n] : m));
  return s;
}

// 言語選択の <select> を作る。変更すると onChange() が呼ばれる。
export function langSelect(el, onChange) {
  el.innerHTML = LANGS.map(([c, n]) => `<option value="${c}">${n}</option>`).join('');
  el.value = cur;
  el.onchange = async () => { await setLang(el.value, true); onChange(); };
}
