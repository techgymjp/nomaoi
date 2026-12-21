// Web 版とアプリ（Android）に使うファイルを www/ にまとめる。アプリ用は --app を付ける
// 参考：techgymjp/jet-fighter の scripts/build-web.js
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
const items = ['index.html', 'howto.html', 'style.css', 'main.js', 'sound.js', 'nature.js', 'rider.js', 'i18n.js', 'howto.js', 'ads.js', 'lang', 'vendor'];
for (const item of items) {
  const src = path.join(root, item);
  if (!fs.existsSync(src)) throw new Error(`${item} がありません`);
  fs.cpSync(src, path.join(out, item), { recursive: true });
}
// Google Play 用のビルドでは本番の広告を使う
const mode = process.env.ADMOB_MODE === 'production' ? 'production' : 'test';
fs.writeFileSync(path.join(out, 'ads-config.js'), `// ビルド時に生成\nwindow.AD_MODE = '${mode}';\n`);
// タイトル画面に出すバージョン（CI では VERSION_NAME / VERSION_CODE を使う）
const version = process.env.VERSION_CODE
  ? `v${process.env.VERSION_NAME || require('../package.json').version} (build ${process.env.VERSION_CODE})`
  : 'dev';
fs.writeFileSync(path.join(out, 'build-info.js'), `// ビルド時に生成\nwindow.APP_VERSION = '${version}';\n`);
// アプリに入れるときは、Web 版だけの要素（動作確認用の window.__nomaoi など。行末に @web-only）を取り除く。
// 非表示にするだけだと「審査で見えない機能」が入ったままになるため
const app = process.argv.includes('--app');
if (app) {
  const strip = (file, marker) => {
    const f = path.join(out, file);
    const lines = fs.readFileSync(f, 'utf8').split('\n');
    const kept = lines.filter(l => !l.includes(marker));
    if (kept.length === lines.length) throw new Error(`${marker} not found in ${file}`);
    fs.writeFileSync(f, kept.join('\n'));
  };
  strip('main.js', '@web-only');
  // Google Play へのリンク（Web 版だけ）。アプリには別のストアへのリンクを入れない
  strip('index.html', '@web-only');
  strip('style.css', '@web-only');
  for (const f of fs.readdirSync(path.join(out, 'lang'))) strip(path.join('lang', f), '@web-only');
}
console.log(`built web assets into www/ (${app ? 'app' : 'web'}, ads: ${mode}, version: ${version})`);
