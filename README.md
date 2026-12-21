# 相馬野馬追 ― 神旗争奪戦

福島県相馬地方に伝わる国指定重要無形民俗文化財「相馬野馬追」の神旗争奪戦を、ブラウザで遊べる3Dゲームにしたものです。

**プレイ:** https://techgymjp.github.io/nomaoi/

## あらまし
- 舞台は雲雀ヶ原祭場地。法螺貝の合図で争奪戦が始まります。
- 打ち上げ花火（昼花火）が炸裂するたび、二本の御神旗が風に流されながら舞い降ります。
- 甲冑に旗指物を背負った騎馬武者たち（宇多郷・北郷・中ノ郷・小高郷・標葉郷）が一斉に駆け寄り、鞭で旗を絡め取ります。何人もが同時に鞭を振ると、旗が弾かれて舞い上がることもあります。
- 旗を得た武者は本陣山の「羊腸の坂」を駆け上がり、頂の本陣で総大将に奉納します。

## 操作
| 入力 | 動作 |
| --- | --- |
| ↑ / W | 前進 |
| ↓ / S | 減速 |
| ← → / A D | 向きを変える |
| Shift | 疾駆（押している間、全速力） |
| Space | 鞭を振る（旗が手の届く高さのときに獲得） |
| F | 御神旗を見上げる視点に切り替え |
| マウスホイール | カメラを寄せる・引く |
| M | 音のオン・オフ |
| Esc / P | ポーズ |

詳しい遊び方は [howto.html](howto.html) にまとめています。

スマートフォンでは画面上のスティックとボタンで操作します。

## 技術
- [three.js](https://threejs.org/) r188（`vendor/` に同梱、MIT License）
- ビルド不要の静的サイト。`index.html` を GitHub Pages（main ブランチ / ルート）で配信します。
- 法螺貝・歓声・蹄・花火などの効果音は Web Audio API で合成し、ゲーム開始前にすべて読み込みます（`sound.js`）。
- 木々（クロマツ・スギ・広葉樹）、地面の質感、山並みは手続き的に生成しています（`nature.js`）。
- 馬（毛色・馬具・歩様）と騎馬武者（甲冑・兜・旗指物）も手続き的に生成しています（`rider.js`）。
- 20言語に対応しています（`i18n.js` と `lang/*.js`）。タイトル画面・遊び方ページで切り替えでき、`?lang=en` のように URL でも指定できます。
- スマホでは騎馬・木・観客の数、影、解像度を抑えた軽量表示になります（解像度はフレーム時間に応じて自動調整。`?low` / `?high` で強制）。

ローカルで試すには:
```bash
python3 -m http.server 8000
```
ブラウザで http://localhost:8000/ を開きます。

## Android アプリ

Web 版と同じファイルを [Capacitor](https://capacitorjs.com/) でアプリに同梱しています（オフラインで遊べます）。パッケージ名は `jp.techgym.nomaoi`、画面は縦向きです。
構成は techgymjp/jet-fighter の `docs/ANDROID_PORTING.md` に合わせています。

- 動作確認用 APK（デバッグ署名・テスト広告）: https://github.com/techgymjp/nomaoi/releases/tag/android-latest
- APK を直接ダウンロード: https://github.com/techgymjp/nomaoi/releases/latest/download/nomaoi.apk

![APK のダウンロード（QR コード）](docs/apk-qr.png)

| ファイル | 内容 |
| --- | --- |
| `capacitor.config.json` / `android/` | Capacitor の設定と Android プロジェクト |
| `scripts/build-web.js` | `www/` にゲームのファイルをまとめ、広告の設定（`ads-config.js`）とバージョン（`build-info.js`）を生成する。`--app` では `@web-only` の行（動作確認用）を取り除く |
| `ads.js` | AdMob（バナー・インタースティシャル・リワード）。Web 版では何もしない |
| `.github/workflows/android.yml` | push のたびに APK を作り、既定ブランチなら Release `android-latest` に載せる。Secrets があれば本番広告の署名付き AAB も作る |
| `assets/` | アイコンと起動画面の元画像（`npx @capacitor/assets generate --android` で生成） |

広告の出し方:
- バナー: タイトル・遊び方・ポーズ・結果の画面だけ（画面の下中央）。プレイ中は出しません
- 全画面広告: 出陣するとき、タイトルへ戻るとき、ポーズから再開するとき、結果画面から再び出陣するとき
- リワード広告: 目の前で他の武者に御神旗を奪われたとき、2.5 秒後に案内を出し（5 秒で消える）、最後まで見るとその旗が手元で再び舞い上がる（1 ゲーム 3 回まで。結果画面とシェア文に「やり直し N 回」と出る）

ローカルでアプリ用のファイルを作るには:
```bash
npm ci
npm run android:sync
```

## ライセンス

著作権はテックジム株式会社に帰属します（All rights reserved）。許可なく複製・改変・再配布すること、Web サイトやアプリとして公開・販売することを禁止します。テックジムの受講生が学習目的で複製・改変することは許可しますが、アプリストアでの公開・広告の掲載・販売などの商用利用はできません。詳しくは [LICENSE](LICENSE) をご覧ください。
同梱している three.js は MIT License です（`vendor/THREE_LICENSE`）。
