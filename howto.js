// 遊び方ページ：選ばれた言語で本文を組み立てる
import { t, langSelect } from './i18n.js';

const li = (arr) => arr.map(x => `<li>${x}</li>`).join('');
const K = (...k) => k.map(x => `<kbd>${x}</kbd>`).join('');

function render() {
  const start = t('start');
  const pc = t('hPc');
  const keys = [`${K('↑')} / ${K('W')}`, `${K('↓')} / ${K('S')}`, `${K('←', '→')} / ${K('A', 'D')}`, K('Shift'), K('Space'), K('F'), t('hWheel'), K('M')];
  document.title = `${t('hTitle')} ― ${t('title')} ${t('subtitle')}`;
  document.getElementById('doc').innerHTML = `
  <div class="langRow"><select id="langSel" class="langSel" aria-label="${t('lblLang')}"></select></div>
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
  <section><h2>${t('hSoundT')}</h2><p>${t('hSound', { start })}</p><p class="note">${t('hNote')}</p></section>
  <div class="back"><a href="./">${start}</a></div>`;
  langSelect(document.getElementById('langSel'), render);
}
render();
