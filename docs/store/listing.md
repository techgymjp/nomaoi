# Google Play ストア掲載情報

techgymjp/play-publisher の「Upload store listing」で登録します（置き場所はその README のとおり）。

| もの | 場所 |
| --- | --- |
| 掲載文（アプリ名 30 字・簡単な説明 80 字・詳しい説明 4000 字） | `docs/store/listings/listings.json`（読みやすい版は `docs/store/listings/<言語コード>.txt`） |
| スクリーンショット（縦 1080×1920、言語ごとに 6 枚） | `docs/store/play/<言語コード>/screenshots/` |
| フィーチャーグラフィック（1024×500） | `docs/store/play/<言語コード>/feature-graphic.png` |
| アイコン（512×512） | `docs/store/play/icon-512.png` |
| リリースノート | `docs/store/release-notes.json` |

## ASO の考え方

- アプリ名は、検索されやすい語（samurai・horse など）を先頭に、固有名「Nomaoi（相馬野馬追）」を後ろに置く。日本語は「相馬野馬追」で検索されるので先頭に置く
- 簡単な説明にも samurai・horse・sacred flags などの語を自然に入れる
- 順位・価格・「無料」「No.1」・絵文字・宣伝の言葉は入れない
- 説明文のボタン名（鞭・疾駆・見上）と本陣は、各言語のゲーム内の言葉と同じにしている（スクリプトで照合済み）
- ホーム画面のアイコン名：日本語「野馬追」、その他の言語「Nomaoi」

## アプリ名と簡単な説明

| コード | アプリ名 | 字数 | 簡単な説明 | 字数 |
| --- | --- | --- | --- | --- |
| `ja-JP` | 相馬野馬追 騎馬武者の神旗争奪戦 | 16 | 花火で打ち上がる御神旗を、甲冑の騎馬武者たちと奪い合う！相馬野馬追を3Dで体験する騎馬アクション | 48 |
| `en-US` | Samurai Horse Festival: Nomaoi | 30 | Ride with armored samurai horsemen and catch sacred flags fired into the sky! | 77 |
| `es-ES` | Samuráis a caballo: Nomaoi | 26 | ¡Cabalga con samuráis con armadura y atrapa banderas sagradas lanzadas al cielo! | 80 |
| `pt-BR` | Samurais a cavalo: Nomaoi | 25 | Cavalgue com samurais de armadura e pegue as bandeiras sagradas lançadas ao céu! | 80 |
| `de-DE` | Samurai Pferdefest: Nomaoi | 26 | Reite mit Samurai in Rüstung und fange heilige Fahnen, die vom Himmel schweben! | 79 |
| `fr-FR` | Samouraïs à cheval : Nomaoi | 27 | Chevauchez avec des samouraïs en armure et attrapez les bannières sacrées ! | 75 |
| `it-IT` | Samurai a cavallo: Nomaoi | 25 | Cavalca con i samurai in armatura e afferra le bandiere sacre lanciate in cielo! | 80 |
| `ko-KR` | 사무라이 말 축제: 소마 노마오이 | 18 | 갑옷 입은 사무라이 기마 무사들과 함께 불꽃으로 쏘아 올린 신기를 쟁탈하는 3D 승마 액션! | 51 |
| `zh-TW` | 武士騎馬祭：相馬野馬追 3D | 14 | 與身披鎧甲的武士騎兵一同策馬奔馳，搶奪煙火射向天空的神旗！3D 騎馬動作遊戲 | 38 |
| `id` | Samurai Berkuda: Soma Nomaoi | 28 | Berkuda bersama samurai berzirah dan rebut bendera suci yang turun dari langit! | 79 |
| `ru-RU` | Самураи на конях: Номаой | 24 | Скачите вместе с самураями в доспехах и ловите священные знамёна в небе! | 72 |
| `vi` | Samurai cưỡi ngựa: Nomaoi | 25 | Phi ngựa cùng các samurai mặc giáp và giành lấy cờ thần được bắn lên trời! | 74 |
| `tr-TR` | Atlı Samuray Festivali: Nomaoi | 30 | Zırhlı samuraylarla at sür, gökyüzüne fırlatılan kutsal sancakları kap! | 71 |
| `th` | ซามูไรขี่ม้า: โนมาโออิ | 22 | ควบม้ากับซามูไรชุดเกราะ แย่งธงศักดิ์สิทธิ์ที่ลอยลงจากฟ้า! เกมขี่ม้า 3D | 70 |
| `ar` | فرسان الساموراي: نوماوي | 23 | اركب مع فرسان الساموراي المدرعين والتقط الرايات المقدسة المطلقة نحو السماء! | 75 |
| `hi-IN` | समुराई घुड़सवारी: नोमाओई | 24 | कवचधारी समुराई घुड़सवारों संग दौड़ें, आसमान से उतरते पवित्र ध्वज पकड़ें! | 72 |
| `bn-BD` | সামুরাই ঘোড়সওয়ার: নোমাওই | 26 | বর্মধারী সামুরাই ঘোড়সওয়ারদের সাথে ছুটুন, আকাশে ছোড়া পবিত্র পতাকা ধরুন! | 73 |
| `ur` | سامورائی گھڑ سواری: نوماوئی | 27 | زرہ پوش سامورائی گھڑ سواروں کے ساتھ دوڑیں، آسمان سے اترتے مقدس پرچم پکڑیں! | 74 |
| `sw` | Samurai na Farasi: Nomaoi | 25 | Panda farasi pamoja na samurai wenye silaha na unyakue bendera takatifu angani! | 79 |
| `ta-IN` | சாமுராய் குதிரை: நோமாவோய் | 25 | சாமுராய் வீரர்களுடன் குதிரையில் பாய்ந்து புனிதக் கொடிகளைப் பிடியுங்கள்! | 71 |
