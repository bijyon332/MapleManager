# BijyonTools

リポジトリ名は MapleManager。サイト上の表示名は BijyonTools（2026-10-09 改名）。

MapleStory (GMS) の身内向け管理ツール。週ボスのPT編成、コミュニティ名簿、育成計画をひとつの画面にまとめたもの。

Cloudflare Worker + 静的アセットとして配信している。ビルド工程は無く、`public/` に置いた素の HTML / JS / CSS がそのまま配られる。Tailwind 4（ブラウザ内でコンパイルする `@tailwindcss/browser`）・daisyUI 5・Chart.js・lucide は CDN から読む。daisyUI のテーマ `maple` は `public/style.css` の先頭にある。

## 画面の構成

`public/index.html` が全体のシェルで、左のサイドバーでアプリを切り替える。
サイドバーは下の Collapse ボタンで「アイコン + 名前」と「アイコンだけ」を切り替えられ、状態は端末ごとに localStorage に残る。
サイドバー下の Backup ボタンは `public/backup.js` の小窓で、このサイトの localStorage を全部1つの JSON に書き出し・読み込み（ファイルの中身に置き換えてページを読み直す）する。新しいアプリのキーも自動で入る（表のアプリ名は `backup.js` の `APP_OF` で振り分け、知らないキーは「その他」）。D1 の控え（`boss-scheduler-v4`・`gms-community-roster`）と利用集計の `mm-usage-id` は入れない（`SKIP`）。
開いているアプリは URL のハッシュに出る（`/#hexa`、`/#scheduler` など。Character Manager だけはハッシュ無し）。
ハッシュ名は下の APPS のキーそのままなので、表示名を変えても既存の共有リンクを壊さないようキーは変えないこと。

| グループ | アプリ | キー | 実体 |
| --- | --- | --- | --- |
| Information | Journal（旧 News） | `updates` | `public/gms_updates.js`（GMS・KMSのアップデート告知の和訳と、Bijyon のコラム。上部バーの GMS／KMS と、少し離した Column で切り替え、その一覧（新しい順）が出る。コラムは `region: 'COLUMN'`、id は `col-` で始める。選んだ回は目次＋全訳の1ページで、目次から各節へ飛び、各節の「↑ 目次へ」で戻る。和訳の書き方は `.claude/skills/news-translation/SKILL.md`。各回の本文と画像は `public/updates/<id>/`。新しい回は `python3 -I tools/import_gms_update.py <和訳.html> <id>` で取り込み、`public/updates/list.json` の先頭に1件足す。過去の回は消さない。各回は `/#updates/<id>` で開け、回のページの「リンクをコピー」で渡す `/journal/<id>` は `worker.js` が Discord などのプレビュー（タイトル・概要・カバー画像）を返してから `/#updates/<id>` へ送る。一覧は `/#updates/gms`・`kms`・`column`） |
| Information | Guide | `guide` | `public/guide.js`（使い方ガイド。アプリ一覧・基本の操作・アプリごとの説明とスクショ・よくある質問。スクショは `public/assets/guide/`。アプリを足したり画面を大きく変えたりしたら、文とスクショも直す） |
| Event | Quanah Tools（旧 Libae's Gear） | `quanah`（旧 `libae` の URL も開ける） | `public/libae_gear.js`（Event World: Quanah の装備「Libae's Supercharged」6部位の [Hologram] スキルラインとジュエルを登録し、スキルの合計 Lv（装備は1スキル Lv.3 まで、ジュエル込みで Master Level 8）、ジュエルのステータス合計、Lv.5 までのジュエル強化の残り素材と Dust 換算を出す。上部バーの Gear／Pieces／Jewels／Enhance／Take Home／Battle Sim／Maps／6th Job／Reference で切り替え。Enhance（強化コスト）は `public/quanah_enhance.js`（Libae's Supercharged 8部位（Lv160・30★、畳むと集計から外す）・持ち帰る装備（スライムリング・漆黒一式・Eternal 一式・補助武器（★なし、Lv は選ぶ）を最初から並べる、22★、行の削除・追加・その他）・Inspector's Mapae（欠片・22★）の今の★と目標の★、潜在のゴールと済んだか（行を押すと開く入力欄で入れる）から、残りの Quanah Crystal の期待値と進み（ゴールまでの全体＝★は0★から・潜在はレアから、のうち済んだ割合）、手持ちとの差、狩りの時間（時給は数字で入れる、20,000 まで）を出す。★の値段は masonym.dev の式（★ごとに上書き可）×強化モードの倍率、確率は通常のスターフォース（スターキャッチ込み）で、15〜21★のモード（標準・M2・M3・防止）は★ごとに、共通と装備ごと（入力欄で上書き）で選べ、「最安」で期待値最小の組み合わせにする。潜在はブライトキューブ（KMS のブラックキューブ）と同じ確率で、レアからゴール（メイン2L・ユニ／メイン2L・レジェ／3L（オール含み）／33%以上。行の顔ぶれは Upgrade Priority と同じで、武器・補助は攻撃%・ボス（ボスは3行そろわない）、エンブレムは攻撃%だけ）までの平均回数×1回20を、届くまで満額で数える（bi 指定）。確率は `public/quanah_pot_rates.js`（`tools/quanah_pot_rates.py` で brendonmay の cubeRates.js から作る）。アイコンは Upgrade Priority と同じ maplestory.io のアイテム画像。炎は割高なので数えない（bi 指定）。保存はブラウザの `mm-quanah-enhance`）。Take Home（持って帰るリスト）は `public/quanah_takehome.js`（中は まとめ（終わっていないもの全部、行を押すとその区分へ）／装備（Eternal・漆黒・黎明・武器・補助武器・その他・Mapae で切り替え、Genesis Badge は★・潜在なしで入手チェックだけ、Inspector's Mapae のアイコンは `public/assets/quanah/items/inspectors_mapae.png`）／ラダー用（着けている装備と同じ★・潜在の予備。23★以上で壊れたとき用。★・潜在を付けるのは1個で残りは素体、素体の数と手に入れた数。右に 22★から 23・24・25★までに要る素体の期待値と90%の線）、Mapae は潜在も（心臓の表、1回の欠片は入力・既定2は推測）／ドロ装備／6次・ファミリア。持って帰る予定の装備（漆黒・黎明・Eternal・武器・補助武器・その他、同じ物を何個でも）の★の目標・破壊防止と潜在のゴール（部位ごと。fake3以上＝有効3ライン・33%・36%、帽子 CT・手袋クリダメ・エンブレム/武器は AMA の合計%（Lv160 以上は 13/10 で 20・33・36・39%、未満は 12/9 で 18・30・33・36%）・ダブルプライム・AMA＋ボス。初期値は 22★・33%以上／AMA 33%以上（Lv160 未満 30%））を選び、★と潜在それぞれ「済」のチェックだけで進みを数える。QC は済んだ分 / 必要な全体（期待値）と進捗%、残りが90%の確率で足りる数（モンテカルロ2000回、固定の種）、World Leap（2027-03-09）までの日数。★は Enhance の `quanahEnhance.sf`（値段・確率・上書き共通）、潜在は `public/cube_rates.js` のブラック＝ブライト。Inspector's Mapae は Mapae Fragment を別に数える。6次進捗（キャラを選ぶ、`quanahHexa.progress` で今の HEXA%）・ファミリア（オプションと済だけ、費用なし）・ドロップ装備（持っているアクセのメル確・ドロの合計と目標）も同じタブ。保存はブラウザの `mm-quanah-takehome`）。6th Job（6次進捗）は `public/quanah_hexa.js`（ヘッダーで選んだダッシュボードのキャラの6次スキル Lv を日付ごとに記録し、記録のペース（開始日までの直近7日間の平均、記録のない日は前後の記録から直線で補完。開始日が最初の記録より前なら開始日を欠片0とみなす）から開始日〜終了日の欠片・HEXA%・最終ダメージと、強化順マップと同じ順で振ったときの振り順を予測。記録は HEXA Tracker のキャラのデータ `char:<id>` の `history`・`histOpt` に入れ、一番新しい記録の Lv を HEXA Tracker の Lv にも書く。HEXA のデータと Chart.js はタブを開いたときに読む）。バトルシムは `public/libae_battlesim.js`（ダンジョン Battlesim のプログラム46種の図鑑。上にフュージョン、組み合わせ（Buffer Overflow・Inspector's Stamp を持っているときだけ Dependency Injection を取ってもいい）、Return Protocol の枠。分類は bi の判断、カードのガイド欄は Shapaz さんのガイド、アイコンと効果は masonym.dev の抽出データ、アイコンは `public/assets/libae/battlesim/`）。Maps（狩場）は `public/quanah_maps.js`（Proving Fields 全9マップを原寸の縮尺で出し、パーティー最大3職のスキル範囲・キャラ・Sol Janus・Erda Fountain・蝉（はしごで拾う人）を1つずつクリックで置く。足場・はしごは画像の赤線から合わせる。マップ画像は maplemaps.net の原寸画像（足場・当たり判定入り）を `public/assets/quanah/maps/<マップID>.webp` に、スキル範囲とアイコンは `public/quanah_maps_skills.js`・`public/assets/quanah/skills/`（`tools/quanah_maps_skills.py` で作る。GMS v.270 の lt/rb、Lethe・Evan は maplebuild.kr の値）。範囲に重なったモンスターの当たり判定を赤くする。当たり判定は `public/quanah_maps_mobs.js`（`tools/quanah_maps_mobs.py` でマップ画像のミント色の四角から拾う）。保存はブラウザの `quanah-maps-v2`）。目標ライン（18ラインの配分、初期値は isophi の 3L Set Solver の最適配分）に対して装備ラインを 寄与／超過／対象外 で判定し（「クリダメ・ボスダメはどちらでもよい」チェックで2つの目標を1行にまとめて数える）、所有ピースからは各部位1つずつ選んで目標に合う組み合わせを、自前のみ（ピースの「自前」チェック）と全部の2通りで探す（基準はジョブ攻撃5種を各1以上→目標の埋まり最大→超過最少の順、採用／候補）。数値はクライアントデータ、スキル効果は PTS 時点の情報で、定数はファイル先頭。保存はブラウザの `libae-gear-public-v1`・`libae-jewel-settings-public-v1`・`libae-skill-target-public-v1`・`libae-owned-pieces-public-v1`（単体版と同じキー）、JSON の書き出し・読み込みも単体版と同じ形（本家アプリの書き出しも読める）。Event グループは期間限定のイベント用のアプリを置く） |
| Event | Ultima EXP Plan | `ultima` | `public/exp_ultima.js`（ミッション・ウルティマ GMS 2026-11-11〜2027-02-09 専用のアカウント計画。計算と画面は `public/exp_plan.js` の `expPlan` を引き継いだもので、保存は別（`mm-exp-ultima::<Planner の「自分」>`、初回だけアカウント計画の中身を写す）。ウルティマのバフ（エテリオン・レリック・特殊訓練）と Sunny Sunday のモンパを内蔵し、イベントバフ一覧の分を足すかはスイッチ。チャレンジャーパス・モメンタムパス・モメンタムパス PLUS の購入と受け取るキャラ、補給報告・Specter Blast（無料、Specter Blast は週1回で交換券 3,000 枚分）の受け取るキャラを選ぶと、報酬（上級EXP交換券・農場チケット・秘薬・サウナ券）がその日から入る。開始日より前に届いた分は使い終わった扱いで、未使用の数を品目ごとに入れると開始日に足す（`state.pass[id].left`）。中身と日付は GMS v.272 のパッチノートによるもの（モメンタムの2つは v.272 にないので KMS 実績からの見込み）で、ファイル先頭の `PASSES`・`BUFFS`・`ULTIMA_SUPPLY` に持つ。上級EXP交換券の量は `public/exp_data.js` の `expCouponExp`。イベントが終わったら APPS とサイドバーの行を外す） |
| Tools | Character Manager | `planner` | `public/script.js` |
| Tools | HEXA Tracker | `hexa` | `public/hexa_tracker.js`、`public/hexa_reader.js`（進捗入力の「ゲーム画面から読み取り」。HEXA Matrix の画面をスクショ・ライブ共有から読む。タイトルの位置だけ Tesseract.js で探し、ノードは固定の位置、Lvの小さな数字は形の照合で読む） |
| Tools | Upgrade Priority | `gear` | `public/gear_priority.js`（サイドバーは仮の入力。キャラごとの入力は Character Manager のカードの UPGRADE から開く）、`public/gear_reader.js`（ゲーム画面のスクショ・ライブ共有から装備のツールチップを読む。Tesseract.js を jsDelivr から読み込む） |
| Tools | Scouter | `scouter` | `public/scouter.js`（MapleScouter の換算主ステをキャラごとに保存。2026-10-25 から計算は kinokohub（JMS 向けの MapleScouter 互換）で、Worker の `/kinoko` が中継。入力の変換と GMS・Heroic の補正（ダメージ+18%、Heroic は攻撃力・魔力+5と最終ダメージ+45%）は `public/scouter_kinoko.js`。サイドバーの Scouter はキャラに紐付けない仮入力の画面、キャラごとの入力は Character Manager のカードの SCOUTER から開く。HEXA は手入力で、HEXA Tracker から取り込める。バフ・リンク・シードのアイコンは `public/assets/scouter/`）、`public/scouter_bosscut.js`（ボスカット。MapleScouter の結果ページと同じ表と式。EXスウのソロ実測タイムからの補正倍率は `scouter.js` 側でキャラごとに保存して全ボスに掛ける）、`public/scouter_reader.js`（ステータス画面とSTRなどのツールチップ、ハイパーステータス画面をスクショ・ライブ共有から読む。Tesseract.js を jsDelivr から読み込む）、`public/scouter_hyper.js`（ハイパー最適化タブ。入力のステータスから今のハイパー分を引き、ボス相手のダメージが一番伸びる振り方を探す。伸びは結果のスペック効率から出す（無ければ手元の式）。クリティカル率は条件で決めた Lv に固定。項目ごとの効果とポイントの表もここ）、`public/scouter_hexastat.js`（HEXAステ最適化タブ。Lv は今のまま、各枠の種類を選び直したときに一番伸びる置き方を全通り試して出す。伸びは結果のスペック効率から出す。各 Lv の値とルールは gms-upgrade-tracker の表） |
| Tools | Party Scouter | `ptscouter` | `public/party_scouter.js`（3人PTで倒したボス1体の討伐時間から、ほかのボスの推定討伐時間を出す。討伐時間→PT の率→1人あたりの火力を逆算し、Scouter のボスカット表（`public/scouter_bosscut.js`、換算の曲線は `public/scouter_kinoko.js`）を3人分にして時間に戻す。Lv・フォースは PT で1組、3人とも同じ火力、職業ごとの時間補正とシンボルは入れない。制限時間は GMS v.272（2026-11-11）から20分、それまで30分。入力はブラウザの `mm-party-scouter`） |
| Tools | EXP Simulator | `exp` | `public/exp_sim.js`、`public/exp_plan.js`（アカウント計画・イベントバフ。アカウント計画の結果の下に「狩りの時間で変わる到達日」（`reachStudy`、Ultima ではパスの組み合わせも足す）） |
| Tools | Symbol Planner | `symbol` | `public/symbol_planner.js`（アーケイン・オーセンティックシンボルが最大になる日の予測。サイドバーはキャラに紐付けない仮入力、キャラごとは Character Manager のカードの SYMBOL から開く。上部バーの 進捗／早見表／イベント（早見表は Lv が上がる日ごとに、上がるシンボルとその時点のフォース合計・シンボル Lv 合計）。今の Lv・経験値から、デイリー・週課（アーケインのみ、月曜リセット）・イベントの分を UTC の日付で1日ずつ足す。必要数・メル・獲得量の初期値は whackybeanz の Symbols（GMS、2026-02-17 更新）で、ファイル先頭の `SYMBOLS`。イベントは全キャラ共通で、対象に「1日ごと」か開始日に「1回」N個を足す。保存はブラウザの `mm-symbol-planner`（キャラごと、カードのバー用の `pct` も）と `mm-symbol-events`） |
| Tools | Familiar Badges | `familiar` | `public/familiar_badges.js`（ファミリアバッジの収集チェックリスト。左のバッジ一覧で集めたいバッジを選ぶと、右に要るファミリアがモンスターの Lv 順に並び、押すとチェックが付いて消える（「取ったものも表示」で戻せる。「全取り消し」で全部のチェックを外せ、直後なら「取り消す」で戻る）。チェックはファミリアごとなので、同じファミリアが要る別のバッジにも付く。「完了 n / 10」はファミリアの3枠目が開く10個までの数。データは `public/familiar_data.js`、絵は `public/assets/familiar/`（バッジ `badge/<id>.webp`・未完了 `_off`、ファミリア `mob/<MobID>.webp`）で、どちらも `python3 -I tools/familiar_badges.py fetch <作業dir>` → `build <作業dir> public` で GMS v.270 のクライアントデータ（maplestory.io）から作る。保存はブラウザの `mm-familiar-badges`（1つだけ、キャラごとに分けない）） |
| Tools | Cheat Sheet | `cheatsheet` | `public/cheatsheet.js` |
| Tools | KMS Videos | `kmsvideos` | `public/kms_videos.js` |
| Monitoring | EXP Tracker | `ranks` | `public/ranks.js` |
| Community | Party Builder | `scheduler` | `public/boss_scheduler.html`（同一オリジンの iframe） |
| Community | Community Members | `community` | `public/community.js`, `public/community_import.js` |
| DEV（開発中） | Gear Cost Calculator | `cost` | `public/cost_calc.js` |
| DEV（開発中） | Weapon Liberation | `liberation` | `public/liberation_calc.js` ほか |
| DEV（開発中） | Job Art Position | `jobart` | `public/job_art_tool.js`（値は `public/job_art.js`） |
| 管理用（`?admin=1` のときだけ表示） | Usage | `usage` | `public/usage_stats.js` |

### アプリの読み込み

全アプリの定義は `public/script.js` の `APPS` テーブルにある（HTML断片・JS・CDN・初期化処理）。
起動時に読むのは `boss_master.js` / `config.js` / `community_store.js` / `class_data.js` / `script.js` だけで、
各アプリのHTML断片（`exp_sim.html`、`ranks.html`）とJSは、そのアプリを初めて開いたときに読む。
HEXA だけは Character Manager の進捗バッジに要るので、起動直後に裏で先読みする。

新しいアプリを足すときは `APPS` に1エントリ足す。HTMLは断片ファイルにして `html:`、JSは `scripts:` に書き、
`index.html` にはナビのボタンと空の `#view-*` だけを置く。

ボスの定義（名前の日英韓表記・結晶価格・最大人数・画像・入場Lv・必要フォース）は `public/boss_master.js` の1か所にある。
Character Manager・Party Builder・Cheat Sheet はここから必要な列だけを読むので、新ボスや価格の変更はこのファイルだけ直せばよい。
各難易度の `id` と Party Builder 用の `party.id` は保存データのキーなので変えないこと。

コミュニティ名簿（Discord名 → キャラの対応）は `public/community_store.js` が一手に持っていて、
Community Members / Party Builder / Character Manager / EXP Tracker の4つが同じものを見る。
保存先はローカル (localStorage) と共有DB (D1) の二段で、APIが無い環境でもローカルだけで動く。

## Worker のルート

`worker.js` が次を処理し、それ以外は `public/` の静的アセットにフォールバックする。

| ルート | 内容 |
| --- | --- |
| `GET /maplehub?name=&region=na\|eu` | MapleBot / MapleHub の経験値履歴の中継。2026-10 時点で先方の Bot 対策により取得できないため未使用 |
| `POST /kinoko` | kinokohub（kinokohub.net/api/mainStatsConverter）の換算計算の中継。本文は `{basicStats, buffStats}`。先方は他オリジンからの呼び出しを許していないので中継する。非公開APIなので先方の都合で動かなくなることがある |
| `POST /scouter` | MapleScouter（api.maplescouter.com/api/calc/dmg）の換算計算の中継。本文は `{userStat}`。2026-10-25 時点で先方の Bot 対策により 403 になるため未使用（`public/scouter.js` の `ENGINE` を戻せば使える） |
| `GET /api?name=&region=na\|eu` | Nexon GMS ランキングAPI中継（現在レベルとEXPのスナップショット）。EXP Tracker はこれを1日1回呼んで各ブラウザに日次記録を貯める |
| `GET/PUT /api/community` | コミュニティ名簿の共有スナップショット |
| `GET/PUT /api/scheduler` | 週ボスの希望とPT編成 |
| `POST /api/hit` | アプリを開いた回数を数える。本文は `{app, vid}`（vid はブラウザごとのランダムID）。プレビューとローカルは数えない |
| `GET /api/usage?days=` | その集計（日別・アプリ別の回数と利用ブラウザ数） |
| `GET /journal/<id>` | Journal の回を人に渡す用の URL。`public/updates/list.json` からその回のタイトル・概要・カバー画像を Discord などのプレビュー用タグにして返し、ブラウザは `/#updates/<id>` へ送る。知らない id はそのまま送り先へ（画面側で一覧に戻る） |

`functions/` には Cloudflare Pages Functions 時代の同等コードが残っているが、
今の Worker + 静的アセット構成では **読まれていない**（`worker.js` 冒頭のコメント参照）。

## セットアップ

Node.js 20 以上。

```sh
npm ci
```

`wrangler` はバージョンを固定して `devDependencies` に入れてある。グローバルに入れる必要はない。

## ローカルで動かす

```sh
npm run dev
```

`wrangler dev` はローカルの D1 を使う。実体は `.wrangler/` の下（gitignore 済み）。
最初に一度スキーマを流しておく。

```sh
npm run db:local
```

編集キーをローカルで試したいときは `.dev.vars` に書く（コミットしないこと）。

```
SCHEDULER_EDIT_KEY=適当な文字列
```

## 配信する

```sh
npm run deploy
```

配信するのは `public/` の中だけ（`wrangler.jsonc` の `assets.directory`）。
ルートを丸ごと配ると `worker.js` や `.wrangler/` まで公開されてしまうので変えないこと。

設定だけ確かめたいときは `npx wrangler deploy --dry-run` で、デプロイせずにバインディングを確認できる。

## 共有データ (D1)

D1 データベース `maplemanager-scheduler` に、共有するものを2つ持っている。
どちらも「JSONスナップショット1行 + version」という形で、version による楽観ロックで上書き事故を防ぐ。
テーブル定義と設計意図は `schema.sql` に書いてある。

- `community_state` … コミュニティ名簿
- `scheduler_state` … 週ボスの希望とPT編成

ほかに利用状況の集計（`usage_daily` / `usage_visitors`）がある。こちらは回数とブラウザIDのハッシュだけで、
名前・キャラ・IP は持たない。テーブルは Worker が最初の記録のときに作る。

**本番の D1 には実データ（PT編成とメンバー情報）が入っている。** `--remote` を付けるコマンドは
そのデータベースを直接触るので注意すること。

```sh
npm run db:remote   # 本番に schema.sql を流す
```

`schema.sql` は `CREATE TABLE IF NOT EXISTS` と `INSERT OR IGNORE` だけなので、
既にデータが入った状態でそのまま流してよい。

書き込みに鍵をかけるには secret を設定する。設定しなければ誰でも保存できる（身内にだけURLを配る前提）。
名簿と編成で鍵は共通。

```sh
npx wrangler secret put SCHEDULER_EDIT_KEY
```

## HEXA のデータ

HEXA ノードのテーブルとアイコンは外部サイトから生成している。手で書き換えない。

```sh
npm run hexa:gen     # public/hexa_data.js を再生成
npm run hexa:icons   # データ + 32x32 アイコン一式を取り直す
```

GMS版（`hexa_data.js`）と KMS版（`hexa_kms.js`、MapleScouter の振り順、取り直しは `/mnt/project-files/hexa-orders-kms/README.md` の手順）は別々に管理し、混ぜない。
GMS版は元データ（gms-upgrade-tracker）だけから作る。3rd Skill Core（GMS v.273）とレテも元データに入っている（2026-12-19〜）。
`public/hexa_third.js` は 3rd Skill Core の必要フラグメント・エルダの表と、元データに3枠目が無い職だけの予備ノード（最終ダメージなし）を足す。

## チェック

```sh
npm run check
```

`tools/check_hexa.js` が、全ノードにアイコンがあるか、コストテーブルが公表値と合うか、
優先度プランナーが参考実装と同じ並びを出すかを検証する。HEXA 周りを触ったら通しておくこと。

## 覚えておくこと

- Character Manager の編集画面のボスの並びは `public/boss_master.js` の `BOSS_REGISTER_ORDER`。難易度で最大人数が変わるボスは、その難易度に `max` を書く（スウ Extreme は2人）。
- Erel Light には GMS の HEXA ノードテーブルがまだ無い（Erda Link 側のため）。ランキングや曲線の対象外になっている。
