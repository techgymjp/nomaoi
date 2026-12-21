// 遊び方：選ばれた言語で本文を組み立てる。
// howto.html（Web 版の単独ページ）と、ゲーム画面の中の「遊び方」画面の両方で使う
import { t, langSelect } from './i18n.js';

const li = (arr) => arr.map(x => `<li>${x}</li>`).join('');
const K = (...k) => k.map(x => `<kbd>${x}</kbd>`).join('');

// el に本文を描く。onLang は言語を切り替えたあとに呼ぶ処理
export function renderHowto(el, { onLang } = {}) {
  const start = t('start');
  const pc = t('hPc');
  const keys = [`${K('↑')} / ${K('W')}`, `${K('↓')} / ${K('S')}`, `${K('←', '→')} / ${K('A', 'D')}`, K('Shift'), K('Space'), K('F'), t('hWheel'), K('M')];
  el.innerHTML = `
  <div class="langRow"><select class="langSel" aria-label="${t('lblLang')}"></select></div>
  <h1>${t('hTitle')}</h1>
  <div class="subtitle">${t('title')} ― ${t('subtitle')} ―</div>
  <section><h2>${t('hAboutT')}</h2><p>${t('hAbout')}</p></section>
  <section><h2>${t('hFlowT')}</h2><ol>${li(t('hFlow').map(x => x.replace('{start}', start)))}</ol></section>
  <section class="pc-only"><h2>${t('hCtrlT')}</h2><table>
    ${keys.map((k, i) => `<tr><th>${k}</th><td>${pc[i]}</td></tr>`).join('')}
  </table></section>
  <section class="touch-only"><h2>${t('hCtrlT')}</h2><table>
    <tr><th>${t('hStick')}</th><td>${t('hStickD')}</td></tr>
    <tr><th>${t('hBtn', { b: t('whip') })}</th><td>${pc[4]}</td></tr>
    <tr><th>${t('hBtn', { b: t('dash') })}</th><td>${pc[3]}</td></tr>
    <tr><th>${t('hBtn', { b: t('look') })}</th><td>${pc[5]}</td></tr>
  </table></section>
  <section><h2>${t('hScreenT')}</h2><ul>${li(t('hScreen'))}</ul></section>
  <section><h2>${t('hTipsT')}</h2><ul>${li(t('hTips'))}</ul></section>
  <section><h2>${t('hSoundT')}</h2><p>${t('hSound', { start })}</p><p class="note">${t('hNote')}</p></section>`;
  langSelect(el.querySelector('.langSel'), () => { renderHowto(el, { onLang }); if (onLang) onLang(); });
}

// 単独ページ（howto.html）
const doc = document.getElementById('doc');
if (doc) {
  const draw = () => {
    document.title = `${t('hTitle')} ― ${t('title')} ${t('subtitle')}`;
    document.getElementById('docBack').textContent = t('start');
  };
  renderHowto(doc, { onLang: draw });
  draw();
}
